"""Hexa como agente: ferramentas somente leitura, escopo da sessão e volta segura ao caminho simples."""

from __future__ import annotations

import json
from collections.abc import Callable, Mapping, Sequence
from typing import Any

import pytest

from src.agent import AgentTools, tools_for
from src.ana import AnaService, AnaSession, InMemoryConversationStore, InMemoryToolCallAuditor
from src.core_client import CoreClient
from src.providers import LLMProviderError, OpenAICompatibleProvider
from src.reader import InMemoryAnalysisStore


class FakeCore(CoreClient):
    def __init__(self, responses: dict[str, Any]) -> None:
        super().__init__(base_url="http://core.test")
        self.responses = responses
        self.calls: list[tuple[str, dict[str, str] | None, str]] = []

    def context(self, token: str, user_id: str, acting_as: str | None) -> dict[str, Any] | None:
        return {"nome": "Ana", "resumo": ["2 prazos nesta semana."], "destaques": []}

    def get(self, token: str, acting_as: str | None, path: str, params: dict[str, str] | None = None) -> Any:
        self.calls.append((path, params, token))
        return self.responses.get(path)


class ToolProvider:
    """Imita o modelo: pede as ferramentas da lista e depois responde com o que leu."""

    name = "tools"
    model = "tools"

    def __init__(self, plan: list[tuple[str, dict[str, Any]]], fail: bool = False) -> None:
        self.plan = plan
        self.fail = fail
        self.outputs: list[str] = []
        self.tool_names: list[str] = []
        self.system = ""

    def complete_with_tools(
        self,
        *,
        system: str,
        messages: Sequence[Mapping[str, str]],
        tools: Sequence[Mapping[str, Any]],
        execute: Callable[[str, str], str],
        max_steps: int = 5,
    ) -> str:
        if self.fail:
            raise LLMProviderError("llm_provider_unavailable")
        self.system = system
        self.tool_names = [tool["function"]["name"] for tool in tools]
        for name, args in self.plan:
            self.outputs.append(execute(name, json.dumps(args)))
        return "Resposta do agente."

    def complete_chat(self, *, system: str, messages: Sequence[Mapping[str, str]]) -> str:
        return "Resposta simples."


AGENDA = {
    "prazos": [{"titulo": "Sessão pública", "vence_em": "2027-01-14T12:00:00Z", "status": "aberto"}],
    "tarefas": [],
}
DOCS = {"data": [{"nome": "CND FGTS", "valido_ate": "2027-01-10", "situacao": "vencendo", "link_url": "x"}]}


def service(core: CoreClient, provider: object) -> tuple[AnaService, InMemoryToolCallAuditor]:
    auditor = InMemoryToolCallAuditor()
    return AnaService(InMemoryAnalysisStore(), InMemoryConversationStore(), auditor, provider, core), auditor


def test_agent_reads_account_with_user_token_and_links_screens() -> None:
    core = FakeCore({"/agenda": AGENDA, "/empresa/documentos": DOCS})
    provider = ToolProvider([("agenda_de_prazos", {"dias": 10}), ("documentos_da_empresa", {})])
    ana, auditor = service(core, provider)
    response = ana.chat(
        "t1", "u1", None, "Algum documento vence antes da disputa?", AnaSession(role="admin", token="tok")
    )
    assert response.texto == "Resposta do agente."
    assert response.ferramentas == ["agenda_de_prazos", "documentos_da_empresa"]
    assert {link.href for link in response.links} == {"/agenda", "/documentos"}
    assert response.somente_leitura is True
    assert core.calls == [("/agenda", {"dias": "10"}, "tok"), ("/empresa/documentos", None, "tok")]
    assert "CND FGTS" in provider.outputs[1] and "link_url" not in provider.outputs[1]
    assert [call[2] for call in auditor.calls] == ["agenda_de_prazos", "documentos_da_empresa"]
    assert "ferramentas" in provider.system


def test_agent_only_offers_company_tools_to_company_areas() -> None:
    assert "agenda_de_prazos" in {tool["function"]["name"] for tool in tools_for("empresa")}
    assert "agenda_de_prazos" not in {tool["function"]["name"] for tool in tools_for("aluno")}
    core = FakeCore({"/agenda": AGENDA})
    tools = AgentTools(
        core, InMemoryAnalysisStore(), tenant_id="t1", token="tok", acting_as=None, area="aluno", context=lambda: None
    )
    assert json.loads(tools.execute("agenda_de_prazos", "{}")) == {"erro": "ferramenta_indisponivel"}
    assert core.calls == []


def test_agent_validates_arguments() -> None:
    core = FakeCore({"/editais": {"data": [{"id": "e1", "titulo": "Papel A4"}], "total": 1}, "/agenda": AGENDA})
    tools = AgentTools(
        core, InMemoryAnalysisStore(), tenant_id="t1", token="tok", acting_as=None, area="empresa", context=lambda: None
    )
    tools.execute("buscar_licitacoes", json.dumps({"palavras": "papel a4", "uf": "São Paulo; DROP"}))
    path, params, _ = core.calls[0]
    assert path == "/editais" and params is not None and "uf" not in params
    assert json.loads(tools.execute("ler_analise_edital", json.dumps({"edital_id": "../x"}))) == {
        "erro": "edital_id_invalido"
    }
    assert json.loads(tools.execute("agenda_de_prazos", "não é json"))["dias"] == 30


def test_agent_failure_falls_back_to_simple_path() -> None:
    core = FakeCore({})
    ana, _ = service(core, ToolProvider([], fail=True))
    response = ana.chat("t1", "u1", None, "oi", AnaSession(role="admin", token="tok"))
    assert response.texto == "Resposta simples."


def test_agent_not_used_without_token() -> None:
    provider = ToolProvider([("agenda_de_prazos", {})])
    ana, _ = service(FakeCore({"/agenda": AGENDA}), provider)
    response = ana.chat("t1", "u1", None, "oi")
    assert response.texto == "Resposta simples."
    assert provider.outputs == []


def test_openai_compatible_tool_loop_sends_calls_back(monkeypatch: pytest.MonkeyPatch) -> None:
    sent: list[dict[str, Any]] = []
    replies = [
        {
            "choices": [
                {
                    "message": {
                        "role": "assistant",
                        "content": None,
                        "tool_calls": [
                            {
                                "id": "c1",
                                "type": "function",
                                "function": {"name": "agenda_de_prazos", "arguments": '{"dias": 7}'},
                                "extra_content": {"google": {"thought_signature": "sig"}},
                            }
                        ],
                    }
                }
            ]
        },
        {"choices": [{"message": {"role": "assistant", "content": "Você tem 1 prazo."}}]},
    ]

    def fake_post(url: str, api_key: str, payload: Mapping[str, Any], timeout: float) -> dict[str, Any]:
        sent.append(json.loads(json.dumps(payload)))
        return replies.pop(0)

    monkeypatch.setattr("src.providers._post_json", fake_post)
    provider = OpenAICompatibleProvider(model="gemini-3.8-flash", api_key="k", base_url="http://llm.test")
    executed: list[tuple[str, str]] = []
    text = provider.complete_with_tools(
        system="s",
        messages=[{"role": "user", "content": "prazos?"}],
        tools=tools_for("empresa"),
        execute=lambda name, args: executed.append((name, args)) or '{"prazos": []}',
    )
    assert text == "Você tem 1 prazo."
    assert executed == [("agenda_de_prazos", '{"dias": 7}')]
    second = sent[1]["messages"]
    assert second[-2]["tool_calls"][0]["extra_content"]["google"]["thought_signature"] == "sig"
    assert second[-1] == {"role": "tool", "tool_call_id": "c1", "name": "agenda_de_prazos", "content": '{"prazos": []}'}
    assert sent[0]["tool_choice"] == "auto"


PERFIL = {
    "questoes": [
        {"id": "experiencia", "pergunta": "Já participou?", "opcoes": [{"valor": "nunca", "rotulo": "Nunca"}]}
    ],
    "perfil": {
        "respostas": {"experiencia": "nunca"},
        "maturidade": "iniciante",
        "pontuacao": 20,
        "plano_sugerido": "empresa-essencial",
        "recomendacoes": ["Organize as certidões."],
    },
}


class ChatProvider:
    name = "chat"
    model = "chat"

    def __init__(self) -> None:
        self.prompt = ""

    def complete_chat(self, *, system: str, messages: Sequence[Mapping[str, str]]) -> str:
        self.prompt = messages[-1]["content"]
        return "Relatório."


def test_diagnostico_uses_profile_answers() -> None:
    provider = ChatProvider()
    ana, _ = service(FakeCore({"/me/perfil-empresa": PERFIL}), provider)
    assert ana.diagnostico(AnaSession(role="admin", token="tok")) == "Relatório."
    assert "Já participou?: Nunca" in provider.prompt


def test_diagnostico_without_profile_or_llm() -> None:
    ana, _ = service(FakeCore({"/me/perfil-empresa": {"perfil": None}}), ChatProvider())
    assert ana.diagnostico(AnaSession(role="admin", token="tok")) is None
    offline, _ = service(FakeCore({"/me/perfil-empresa": PERFIL}), None)
    texto = offline.diagnostico(AnaSession(role="admin", token="tok"))
    assert texto is not None and "1. Organize as certidões." in texto


EDITAL_ID = "2f58e212-bf46-4d30-99ce-02097d4b94e1"


def test_analise_edital_junta_tudo_do_edital() -> None:
    base = f"/editais/{EDITAL_ID}"
    core = FakeCore(
        {
            base: {
                "edital": {"titulo": "Material de limpeza", "orgao": "Prefeitura", "dados": {"x": 1}},
                "itens": [{"numero": "1", "descricao": "Detergente", "quantidade": 10, "id": "i1"}],
                "documentos": [{"titulo": "Edital"}],
            },
            f"{base}/leitura": {"fatos": [{"id": "prazo", "valor": "10 dias", "pagina": 3}]},
            f"{base}/historico-precos": {"resumo": {"comparados": 1}},
            f"{base}/concorrentes": {"do_orgao": [{"nome": "Empresa A", "vitorias": 4}]},
            f"{base}/resultados": {"error": "itens_nao_coletados"},
        }
    )
    provider = ChatProvider()
    ana, _ = service(core, provider)
    assert ana.analise_edital(AnaSession(role="admin", token="tok"), EDITAL_ID) == "Relatório."
    assert "Detergente" in provider.prompt and "Empresa A" in provider.prompt and "10 dias" in provider.prompt
    assert "itens_nao_coletados" not in provider.prompt and '"dados"' not in provider.prompt
    assert "i1" not in provider.prompt


def test_analise_edital_inexistente_ou_sem_sessao() -> None:
    ana, _ = service(FakeCore({}), ChatProvider())
    assert ana.analise_edital(AnaSession(role="admin", token="tok"), EDITAL_ID) is None
    assert ana.analise_edital(AnaSession(role="admin"), EDITAL_ID) is None


def test_analise_preserva_cobertura_e_requisitos_alem_dos_dez_primeiros() -> None:
    from src.edital_dados import coletar_dados_edital

    base = f"/editais/{EDITAL_ID}"
    fontes = {
        base: {"edital": {"titulo": "Teste"}, "documentos": [{"titulo": "Anexo"}]},
        f"{base}/leitura": {
            "estado": "pronta",
            "completa": False,
            "documentos": [{"nome": "Anexo", "estado": "formato", "motivo": "ZIP não lido"}],
            "fatos": [{"id": f"fato-{i}", "valor": "exigência", "pagina": i} for i in range(15)],
        },
    }
    dados = coletar_dados_edital(fontes.get, EDITAL_ID)
    assert dados is not None
    assert dados["cobertura_das_fontes"]["leitura_dos_documentos"] == "parcial ou não confirmada"
    assert dados["cobertura_das_fontes"]["precos_pagos"] == "indisponível"
    assert len(dados["leitura_dos_documentos"]["fatos"]) == 15
