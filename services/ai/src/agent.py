"""Hexa como agente: o modelo escolhe quais consultas fazer na conta da pessoa.

Tudo aqui é somente leitura e passa pelo core-api com o token de quem pergunta, então valem as
mesmas permissões, o mesmo isolamento por conta e os mesmos nichos das telas. O agente nunca cria,
altera, envia ou apaga nada; quando a pessoa pede uma ação, ele indica a tela para fazer.
"""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from .core_client import CoreClient, keywords
from .guia import find_guide
from .models import AnaLink, Evidence
from .reader import AnalysisStore

logger = logging.getLogger("ana.agent")

MAX_RESULT_CHARS = 6000
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
_UF = re.compile(r"^[A-Z]{2}$")


def _tool(name: str, description: str, properties: dict[str, Any] | None = None) -> dict[str, Any]:
    return {
        "type": "function",
        "function": {
            "name": name,
            "description": description,
            "parameters": {"type": "object", "properties": properties or {}},
        },
    }


TOOLS_COMUNS = [
    _tool(
        "resumo_da_conta",
        "Situação atual da conta da pessoa: pendências, destaques e números do painel em que ela está.",
    ),
    _tool(
        "guia_do_sistema",
        "Passo a passo de como fazer algo no LicitAI Pro (onde fica, como cadastrar, como configurar).",
        {"pergunta": {"type": "string", "description": "A dúvida, em poucas palavras."}},
    ),
]

TOOLS_EMPRESA = [
    _tool(
        "buscar_licitacoes",
        "Busca licitações abertas no Alerta de Licitações (PNCP), já filtradas pelo perfil e nichos da empresa.",
        {
            "palavras": {"type": "string", "description": "O que a empresa vende, ex.: material de limpeza."},
            "uf": {"type": "string", "description": "Sigla do estado, opcional, ex.: SP."},
        },
    ),
    _tool(
        "minhas_oportunidades",
        "Oportunidades que a empresa salvou, com etapa, decisão, próximo prazo e checklist.",
        {"status": {"type": "string", "description": "Etapa opcional para filtrar."}},
    ),
    _tool(
        "agenda_de_prazos",
        "Prazos e tarefas da equipe nos próximos dias.",
        {"dias": {"type": "integer", "description": "Quantos dias à frente, de 1 a 120. Padrão 30."}},
    ),
    _tool(
        "documentos_da_empresa",
        "Documentos e certidões da empresa com a data de validade informada.",
    ),
    _tool(
        "precos_pagos",
        "Itens já licitados parecidos, com quantos editais e o valor unitário estimado mediano.",
        {"item": {"type": "string", "description": "Descrição do item, ex.: papel A4."}},
    ),
    _tool(
        "perfil_da_empresa",
        "Respostas do questionário de perfil, maturidade, pontuação, plano sugerido e recomendações.",
    ),
    _tool(
        "ler_analise_edital",
        "Resumo e trechos (com página) de um edital já analisado nesta conta.",
        {"edital_id": {"type": "string", "description": "Identificador (UUID) do edital."}},
    ),
]

AREAS_COM_EMPRESA = {"empresa", "colaborador"}


def tools_for(area: str) -> list[dict[str, Any]]:
    return [*TOOLS_COMUNS, *(TOOLS_EMPRESA if area in AREAS_COM_EMPRESA else [])]


def _pick(row: Mapping[str, Any], keys: Sequence[str]) -> dict[str, Any]:
    return {key: row[key] for key in keys if row.get(key) not in (None, "", [])}


def _dump(value: Any) -> str:
    text = json.dumps(value, ensure_ascii=False, default=str)
    return text if len(text) <= MAX_RESULT_CHARS else text[:MAX_RESULT_CHARS] + "…"


@dataclass
class AgentRun:
    """O que o agente consultou nesta resposta: vira a lista de ferramentas, links e fontes."""

    tools_used: list[str] = field(default_factory=list)
    links: list[AnaLink] = field(default_factory=list)
    evidence: list[Evidence] = field(default_factory=list)

    def link(self, texto: str, href: str) -> None:
        if len(self.links) < 6 and all(item.href != href for item in self.links):
            self.links.append(AnaLink(texto=texto[:70], href=href))


class AgentTools:
    """Executa as ferramentas pedidas pelo modelo, sempre como leitura e no escopo da sessão."""

    def __init__(
        self,
        core: CoreClient,
        analyses: AnalysisStore,
        *,
        tenant_id: str,
        token: str,
        acting_as: str | None,
        area: str,
        context: Callable[[], dict[str, Any] | None],
    ) -> None:
        self.core = core
        self.analyses = analyses
        self.tenant_id = tenant_id
        self.token = token
        self.acting_as = acting_as
        self.area = area
        self.context = context
        self.run = AgentRun()
        self.allowed = {tool["function"]["name"] for tool in tools_for(area)}

    def execute(self, name: str, raw_arguments: str) -> str:
        if name not in self.allowed:
            return _dump({"erro": "ferramenta_indisponivel"})
        try:
            arguments = json.loads(raw_arguments or "{}")
        except json.JSONDecodeError:
            arguments = {}
        if not isinstance(arguments, dict):
            arguments = {}
        self.run.tools_used.append(name)
        handler = getattr(self, f"_t_{name}")
        try:
            result = handler(arguments)
        except Exception:  # noqa: BLE001 - uma ferramenta que falha não derruba a conversa
            logger.warning("ferramenta %s falhou", name, exc_info=True)
            result = {"erro": "nao_foi_possivel_consultar"}
        return _dump(result)

    def _read(self, path: str, params: dict[str, str] | None = None) -> Any | None:
        return self.core.get(self.token, self.acting_as, path, params)

    def _t_resumo_da_conta(self, _: dict[str, Any]) -> Any:
        data = self.context()
        if not data:
            return {"erro": "nao_foi_possivel_consultar"}
        for item in data.get("destaques", [])[:4]:
            if isinstance(item, dict) and item.get("href") and item.get("texto"):
                self.run.link(str(item["texto"]), str(item["href"]))
        return _pick(data, ("nome", "resumo", "destaques", "fatos"))

    def _t_guia_do_sistema(self, args: dict[str, Any]) -> Any:
        found = find_guide(str(args.get("pergunta") or ""), self.area)
        if found is None:
            return {"resultado": "sem_passo_a_passo_para_isso"}
        self.run.link(found.titulo, found.href)
        return {"titulo": found.titulo, "passo_a_passo": found.resposta, "tela": found.href}

    def _t_buscar_licitacoes(self, args: dict[str, Any]) -> Any:
        params = {"situacao_prazo": "abertas", "page_size": "8", "facetas": "false", "ordem": "compat"}
        words = keywords(str(args.get("palavras") or ""))
        if words:
            params["q"] = " or ".join(words)
        uf = str(args.get("uf") or "").strip().upper()
        if _UF.match(uf):
            params["uf"] = uf
        data = self._read("/editais", params)
        if not isinstance(data, dict) or not isinstance(data.get("data"), list):
            return {"erro": "nao_foi_possivel_consultar"}
        rows = []
        for row in data["data"][:8]:
            if not isinstance(row, dict):
                continue
            rows.append(
                _pick(
                    row,
                    (
                        "id",
                        "titulo",
                        "orgao",
                        "uf",
                        "municipio",
                        "modalidade",
                        "valor_estimado",
                        "data_encerramento_proposta",
                        "compat",
                    ),
                )
            )
            if row.get("id"):
                self.run.link(str(row.get("titulo") or "Licitação"), f"/radar/{row['id']}")
        return {"total": data.get("total", len(rows)), "palavras": words, "licitacoes": rows}

    def _t_minhas_oportunidades(self, args: dict[str, Any]) -> Any:
        params = {"status": str(args["status"])[:40]} if args.get("status") else None
        data = self._read("/opportunities", params)
        if not isinstance(data, dict) or not isinstance(data.get("data"), list):
            return {"erro": "nao_foi_possivel_consultar"}
        self.run.link("Oportunidades", "/oportunidades")
        keys = (
            "id",
            "titulo",
            "orgao",
            "uf",
            "status",
            "decisao",
            "proximo_prazo",
            "data_encerramento_proposta",
            "valor_estimado",
            "checklist_itens",
            "checklist_concluidos",
        )
        rows = [_pick(row, keys) for row in data["data"][:20] if isinstance(row, dict)]
        return {"total": len(data["data"]), "oportunidades": rows}

    def _t_agenda_de_prazos(self, args: dict[str, Any]) -> Any:
        try:
            dias = max(1, min(120, int(args.get("dias") or 30)))
        except (TypeError, ValueError):
            dias = 30
        data = self._read("/agenda", {"dias": str(dias)})
        if not isinstance(data, dict):
            return {"erro": "nao_foi_possivel_consultar"}
        self.run.link("Agenda", "/agenda")
        prazos = [
            _pick(row, ("titulo", "tipo", "vence_em", "status", "edital_titulo"))
            for row in (data.get("prazos") or [])[:25]
            if isinstance(row, dict)
        ]
        tarefas = [
            _pick(row, ("titulo", "prioridade", "status", "vence_em", "edital_titulo"))
            for row in (data.get("tarefas") or [])[:25]
            if isinstance(row, dict)
        ]
        return {"dias": dias, "prazos": prazos, "tarefas": tarefas}

    def _t_documentos_da_empresa(self, _: dict[str, Any]) -> Any:
        data = self._read("/empresa/documentos")
        if not isinstance(data, dict) or not isinstance(data.get("data"), list):
            return {"erro": "nao_foi_possivel_consultar"}
        self.run.link("Documentos", "/documentos")
        rows = [
            _pick(row, ("nome", "tipo", "valido_ate", "situacao", "status"))
            for row in data["data"][:40]
            if isinstance(row, dict)
        ]
        return {"documentos": rows, "aviso": data.get("aviso")}

    def _t_precos_pagos(self, args: dict[str, Any]) -> Any:
        item = str(args.get("item") or "").strip()[:80]
        params = {"q": item} if len(item) >= 2 else None
        data = self._read("/precos/itens", params)
        if not isinstance(data, dict) or not isinstance(data.get("itens"), list):
            return {"erro": "nao_foi_possivel_consultar"}
        self.run.link("Preços pagos", "/precos")
        rows = [
            _pick(row, ("catmat", "descricao", "unidade", "editais", "mediana_estimada"))
            for row in data["itens"][:15]
            if isinstance(row, dict)
        ]
        return {"itens": rows, "observacao": "valores unitários estimados nos editais (mediana)"}

    def _t_perfil_da_empresa(self, _: dict[str, Any]) -> Any:
        data = self._read("/me/perfil-empresa")
        if not isinstance(data, dict):
            return {"erro": "nao_foi_possivel_consultar"}
        self.run.link("Perfil e diagnóstico", "/perfil-empresa")
        perfil = data.get("perfil")
        if not isinstance(perfil, dict):
            return {"resultado": "questionario_ainda_nao_respondido"}
        return _pick(perfil, ("respostas", "maturidade", "pontuacao", "plano_sugerido", "recomendacoes"))

    def _t_ler_analise_edital(self, args: dict[str, Any]) -> Any:
        edital_id = str(args.get("edital_id") or "").strip().lower()
        if not _UUID.match(edital_id):
            return {"erro": "edital_id_invalido"}
        analysis = self.analyses.get(self.tenant_id, edital_id)
        if analysis is None:
            return {"resultado": "edital_ainda_nao_analisado"}
        resultado = analysis.resultado
        self.run.evidence.extend(resultado.evidencias[:6])
        return {
            "resumo": resultado.resumo,
            "riscos": resultado.riscos,
            "pontos_atencao": resultado.pontos_atencao,
            "checklist_documentos": resultado.checklist_documentos,
            "trechos": [{"pagina": item.pagina, "trecho": item.trecho[:300]} for item in resultado.evidencias[:6]],
        }


AGENT_RULES = (
    "Você tem ferramentas para consultar a conta da pessoa. Use-as sempre que a resposta depender de dados "
    "da conta (licitações, oportunidades, prazos, documentos, preços, perfil); não responda de memória.",
    "Você pode chamar mais de uma ferramenta, uma depois da outra, para cruzar informações (por exemplo, "
    "prazos da agenda com documentos que vencem antes deles).",
    "Responda só com o que as ferramentas devolveram. Se uma ferramenta der erro ou vier vazia, diga isso.",
    "Ao citar um edital analisado, informe a página do trecho.",
    "Escreva em texto simples, sem markdown: nada de asteriscos ou #; para listas use • ou números.",
)
