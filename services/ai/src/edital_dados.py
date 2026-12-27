"""Tudo o que o sistema sabe de um edital, em formato enxuto para a IA.

Usado pela análise completa do edital e pelo Hexa (ferramenta detalhes_do_edital), para os
dois verem exatamente os mesmos dados. Só leitura, sempre com o token de quem pergunta.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from typing import Any

# O Brasil não tem horário de verão desde 2019: Brasília é sempre UTC-3.
BRASILIA = timezone(timedelta(hours=-3), "Brasília")

_NUMERO_DO_BANCO = re.compile(r"^-?\d+\.\d+$")
_DATA_HORA = re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$")

CAMPOS_ITEM = (
    "numero",
    "descricao",
    "quantidade",
    "unidade",
    "valor_unitario_estimado",
    "catmat_catser",
    "beneficio",
    "situacao_item",
)

_FONTES_EXTRAS = (
    ("leitura_dos_documentos", "leitura"),
    ("documentacao_tecnica", "documentacao-tecnica"),
    ("precos_pagos", "historico-precos"),
    ("concorrentes", "concorrentes"),
    ("resultados", "resultados"),
)


def hora_de_brasilia(texto: str) -> str:
    """Troca uma data e hora com fuso (ex.: 2027-01-04T11:30:00Z) pelo horário de Brasília.

    Textos que não são data e hora com fuso voltam iguais.
    """
    if not _DATA_HORA.match(texto.strip()):
        return texto
    try:
        momento = datetime.fromisoformat(texto.strip().replace("Z", "+00:00"))
    except ValueError:
        return texto
    return momento.astimezone(BRASILIA).strftime("%d/%m/%Y %H:%M (horário de Brasília)")


def no_horario_de_brasilia(valor: Any, profundidade: int = 0) -> Any:
    """Aplica hora_de_brasilia em todos os textos de um dado (dicionários e listas)."""
    if profundidade > 8:
        return valor
    if isinstance(valor, dict):
        return {chave: no_horario_de_brasilia(item, profundidade + 1) for chave, item in valor.items()}
    if isinstance(valor, list):
        return [no_horario_de_brasilia(item, profundidade + 1) for item in valor]
    if isinstance(valor, str):
        return _numero_ou_texto(hora_de_brasilia(valor))
    return valor


def _numero_ou_texto(texto: str) -> Any:
    """Número do banco em texto ("5414711.40", "30.000000") vira número: a IA não confunde o ponto
    decimal com separador de milhar (30.000000 não é trinta milhões)."""
    if _NUMERO_DO_BANCO.match(texto.strip()):
        try:
            numero = float(texto)
        except ValueError:
            return texto
        return int(numero) if numero.is_integer() else numero
    return texto


def enxugar(valor: Any, max_lista: int, profundidade: int = 0) -> Any:
    """Corta listas e textos longos para o que vai ao modelo caber e continuar legível."""
    if profundidade > 5:
        return None
    if isinstance(valor, dict):
        return {
            chave: enxugar(item, max_lista, profundidade + 1)
            for chave, item in valor.items()
            if item not in (None, "", [], {}) and chave not in {"dados", "fonte", "fontes", "link", "url"}
        }
    if isinstance(valor, list):
        return [enxugar(item, max_lista, profundidade + 1) for item in valor[:max_lista]]
    if isinstance(valor, str):
        convertido = _numero_ou_texto(hora_de_brasilia(valor))
        if not isinstance(convertido, str):
            return convertido
        return convertido if len(convertido) <= 400 else convertido[:400] + "…"
    return valor


def coletar_dados_edital(
    ler: Callable[[str], Any | None],
    edital_id: str,
    *,
    max_itens: int = 80,
    max_lista: int = 10,
) -> dict[str, Any] | None:
    """Ficha, itens, leitura dos documentos, documentação técnica, preços, concorrentes, resultados e
    perfil da empresa. Devolve None quando o edital não existe para quem pergunta."""
    base = f"/editais/{edital_id}"
    ficha = ler(base)
    if not isinstance(ficha, dict) or not isinstance(ficha.get("edital"), dict):
        return None
    dados: dict[str, Any] = {
        "edital": enxugar(ficha.get("edital"), 12),
        "itens": [
            {chave: item.get(chave) for chave in CAMPOS_ITEM if item.get(chave) not in (None, "")}
            for item in (ficha.get("itens") or [])[:max_itens]
            if isinstance(item, dict)
        ],
        "total_de_itens": len(ficha.get("itens") or []),
        "documentos_publicados": [
            str(doc.get("titulo") or doc.get("nome") or doc.get("tipo"))
            for doc in (ficha.get("documentos") or [])[:15]
            if isinstance(doc, dict)
        ],
    }
    cobertura: dict[str, Any] = {}
    for chave, sufixo in _FONTES_EXTRAS:
        resposta = ler(f"{base}/{sufixo}")
        if not isinstance(resposta, dict) or resposta.get("error"):
            cobertura[chave] = "indisponível"
            continue
        if chave == "leitura_dos_documentos":
            documentos = resposta.get("documentos")
            estado = resposta.get("estado")
            completa = (
                estado == "pronta" and resposta.get("completa") is True
                and isinstance(documentos, list) and bool(documentos)
                and all(isinstance(doc, dict) and doc.get("estado") == "lido"
                        and not doc.get("motivo") for doc in documentos)
            )
            cobertura[chave] = "completa" if completa else (
                "em processamento" if estado == "lendo" else "parcial ou não confirmada"
            )
            # Os requisitos e suas referências têm prioridade; não truncar em apenas 10 fatos.
            dados[chave] = enxugar(resposta, max(30, max_lista))
        else:
            cobertura[chave] = "amostra disponível; conferir abrangência"
            dados[chave] = enxugar(resposta, max_lista)
    dados["cobertura_das_fontes"] = cobertura
    perfil = ler("/me/perfil-empresa")
    if isinstance(perfil, dict) and isinstance(perfil.get("perfil"), dict):
        dados["perfil_da_empresa"] = enxugar(perfil["perfil"], 8)
    return dados
