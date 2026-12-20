"""Hexa como copiloto: edital completo, mercado para a administração, edital da tela e horário de Brasília."""

from __future__ import annotations

import json

from src.agent import AgentTools, tools_for
from src.ana import AnaSession
from src.edital_dados import enxugar, hora_de_brasilia, no_horario_de_brasilia
from src.reader import InMemoryAnalysisStore
from tests.test_agent import EDITAL_ID, FakeCore, ToolProvider, service

BASE = f"/editais/{EDITAL_ID}"
FICHA = {
    "edital": {"titulo": "Materiais de construção", "data_abertura_proposta": "2027-01-04T11:30:00Z", "dados": {}},
    "itens": [{"numero": "1", "descricao": "Cimento CP II", "quantidade": 500, "id": "i1"}],
    "documentos": [{"titulo": "Edital"}],
}


def nomes(area: str) -> set[str]:
    return {tool["function"]["name"] for tool in tools_for(area)}


def ferramentas(core: FakeCore, area: str) -> AgentTools:
    return AgentTools(
        core, InMemoryAnalysisStore(), tenant_id="t1", token="tok", acting_as=None, area=area, context=lambda: None
    )


def test_horario_de_brasilia() -> None:
    assert hora_de_brasilia("2027-01-04T11:30:00Z") == "04/01/2027 08:30 (horário de Brasília)"
    assert hora_de_brasilia("2027-01-04T11:30:00.000+00:00") == "04/01/2027 08:30 (horário de Brasília)"
    assert hora_de_brasilia("2027-01-04T08:30:00-03:00") == "04/01/2027 08:30 (horário de Brasília)"
    # Sem fuso, só data ou texto comum: fica igual.
    for texto in ("2027-01-04", "2027-01-04T08:30:00", "Pregão 21/2026", "2027-13-40T99:99Z"):
        assert hora_de_brasilia(texto) == texto
    assert no_horario_de_brasilia({"a": ["2027-01-04T11:30:00Z", 3]}) == {
        "a": ["04/01/2027 08:30 (horário de Brasília)", 3]
    }
    assert enxugar({"prazo": "2027-01-04T11:30:00Z"}, 5) == {"prazo": "04/01/2027 08:30 (horário de Brasília)"}
    # Número do banco em texto vira número: "30.000000" é 30, não trinta milhões.
    assert enxugar({"q": "30.000000", "v": "5414711.40", "cnpj": "39973354000158"}, 5) == {
        "q": 30,
        "v": 5414711.4,
        "cnpj": "39973354000158",
    }
    assert no_horario_de_brasilia(["44.13", "Pregão 21.2026"]) == [44.13, "Pregão 21.2026"]


def test_ferramentas_por_area() -> None:
    empresa = nomes("empresa")
    assert {"buscar_licitacoes", "agenda_de_prazos", "detalhes_do_edital"} <= empresa
    admin = nomes("administracao")
    assert {"buscar_licitacoes", "precos_pagos", "detalhes_do_edital", "resumo_da_conta"} <= admin
    # A administração não lê dados de uma empresa (agenda, documentos, perfil, oportunidades).
    assert not {"agenda_de_prazos", "documentos_da_empresa", "perfil_da_empresa", "minhas_oportunidades"} & admin
    for area in ("aluno", "mentor", "curso"):
        assert not {"buscar_licitacoes", "detalhes_do_edital"} & nomes(area)


def test_admin_busca_por_mais_recentes() -> None:
    core = FakeCore({"/editais": {"data": [{"id": "e1", "titulo": "Cimento"}], "total": 1}})
    ferramentas(core, "administracao").execute("buscar_licitacoes", json.dumps({"palavras": "cimento", "uf": "go"}))
    _, params, _ = core.calls[0]
    assert params is not None and params["ordem"] == "recentes" and params["uf"] == "GO"
    empresa = FakeCore({"/editais": {"data": [], "total": 0}})
    ferramentas(empresa, "empresa").execute("buscar_licitacoes", "{}")
    assert empresa.calls[0][1] is not None and empresa.calls[0][1]["ordem"] == "compat"


def test_detalhes_do_edital_junta_tudo() -> None:
    core = FakeCore(
        {
            BASE: FICHA,
            f"{BASE}/concorrentes": {"do_orgao": [{"nome": "Empresa A", "vitorias": 4}]},
            f"{BASE}/resultados": {"error": "itens_nao_coletados"},
        }
    )
    tools = ferramentas(core, "empresa")
    saida = tools.execute("detalhes_do_edital", json.dumps({"edital_id": EDITAL_ID.upper()}))
    assert "Cimento CP II" in saida and "Empresa A" in saida
    assert "04/01/2027 08:30 (horário de Brasília)" in saida and "11:30" not in saida
    assert "itens_nao_coletados" not in saida and '"i1"' not in saida
    assert [link.href for link in tools.run.links] == [f"/radar/{EDITAL_ID}"]
    assert all(call[2] == "tok" for call in core.calls)


def test_detalhes_do_edital_valida_e_trata_inexistente() -> None:
    tools = ferramentas(FakeCore({}), "empresa")
    assert json.loads(tools.execute("detalhes_do_edital", json.dumps({"edital_id": "../x"}))) == {
        "erro": "edital_id_invalido"
    }
    assert json.loads(tools.execute("detalhes_do_edital", json.dumps({"edital_id": EDITAL_ID}))) == {
        "resultado": "edital_nao_encontrado"
    }
    aluno = ferramentas(FakeCore({BASE: FICHA}), "aluno")
    assert json.loads(aluno.execute("detalhes_do_edital", json.dumps({"edital_id": EDITAL_ID}))) == {
        "erro": "ferramenta_indisponivel"
    }


def test_agente_sabe_qual_edital_esta_na_tela() -> None:
    provider = ToolProvider([("detalhes_do_edital", {"edital_id": EDITAL_ID})])
    ana, _ = service(FakeCore({BASE: FICHA}), provider)
    resposta = ana.chat(
        "t1", "u1", None, "Vale a pena este edital?", AnaSession(role="admin", token="tok", page=f"/radar/{EDITAL_ID}")
    )
    assert f"edital {EDITAL_ID} aberto na tela" in provider.system
    assert "documentos prontos" in provider.system
    assert resposta.ferramentas == ["detalhes_do_edital"]
    assert "Cimento CP II" in provider.outputs[0]
    # Fora da página de um edital, nada sobre edital na tela.
    outro = ToolProvider([])
    ana2, _ = service(FakeCore({}), outro)
    ana2.chat("t1", "u1", None, "oi", AnaSession(role="admin", token="tok", page="/agenda"))
    assert "aberto na tela" not in outro.system


def test_analise_completa_recebe_horario_de_brasilia() -> None:
    from tests.test_agent import ChatProvider

    provider = ChatProvider()
    ana, _ = service(FakeCore({BASE: FICHA}), provider)
    assert ana.analise_edital(AnaSession(role="admin", token="tok"), EDITAL_ID) == "Relatório."
    assert "04/01/2027 08:30 (horário de Brasília)" in provider.prompt
