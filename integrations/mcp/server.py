"""LicitAI Pro MCP — conector local, somente leitura, com consentimento."""
import json
import os
from typing import Literal
from urllib.parse import urlsplit

import httpx
from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

Status = Literal["salva", "triagem", "em_analise", "em_habilitacao", "decidida", "proposta", "arquivada", "ganha", "perdida"]
Decisao = Literal["participar", "nao_participar", "sem_decisao"]
Dimensao = Literal["uf", "modalidade", "orgao"]
READ_ONLY = ToolAnnotations(readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False)


def create_server(base: str, token: str, *, transport=None) -> FastMCP:
    url = urlsplit(base)
    if (url.scheme != "https" or not url.hostname or url.username or url.password
            or url.path not in ("", "/") or url.query or url.fragment
            or not token.startswith("lcmcp1.") or len(token) > 1000):
        raise ValueError("Configure a origem HTTPS da API e uma credencial MCP válida.")
    endpoint = base.rstrip("/") + "/integracoes/mcp/consulta"
    mcp = FastMCP("LicitAI Pro", instructions="Consultas da empresa autorizada; nenhuma operação de escrita.")

    def consultar(tool: str, arguments: dict) -> dict:
        args = {k: v for k, v in arguments.items() if v is not None}
        for key in ("pagina", "pagina_grupos"):
            if key in args and not 1 <= args[key] <= 100000:
                raise ValueError("Página fora do intervalo permitido.")
        if len(args.get("grupo", "")) > 14:
            raise ValueError("Grupo inválido.")
        try:
            with httpx.Client(timeout=12, follow_redirects=False, trust_env=False, transport=transport) as client:
                with client.stream("POST", endpoint, headers={"Authorization": "Bearer " + token},
                                   json={"tool": tool, "arguments": args}) as response:
                    if response.status_code != 200:
                        messages = {401: "Credencial inválida ou expirada.", 403: "Conexão não autorizada ou revogada.",
                                    429: "Limite de consultas atingido.", 400: "Filtros inválidos.",
                                    503: "Integração temporariamente indisponível."}
                        raise ValueError(messages.get(response.status_code, "Consulta não disponível."))
                    body = bytearray()
                    for chunk in response.iter_bytes():
                        body.extend(chunk)
                        if len(body) > 512 * 1024:
                            raise ValueError("Resposta muito extensa; refine os filtros.")
                    data = json.loads(body)
                    if not isinstance(data, dict):
                        raise ValueError("Resposta inesperada.")
                    return data
        except httpx.HTTPError:
            raise ValueError("Falha de conexão com a API LicitAI Pro.") from None
        except json.JSONDecodeError:
            raise ValueError("Resposta inesperada da API LicitAI Pro.") from None

    @mcp.tool(annotations=READ_ONLY)
    def consultar_carteira(pagina: int = 1, status: Status | None = None, decisao: Decisao | None = None) -> dict:
        """Consulte a carteira gerencial da empresa autorizada, paginada, com filtros opcionais."""
        return consultar("consultar_carteira", {"pagina": pagina, "status": status, "decisao": decisao})

    @mcp.tool(annotations=READ_ONLY)
    def consultar_estrategia(dimensao: Dimensao, grupo: str | None = None, pagina: int = 1,
                              pagina_grupos: int = 1, status: Status | None = None, decisao: Decisao | None = None) -> dict:
        """Consulte desempenho e agrupamentos por UF, modalidade ou órgão, com filtros opcionais."""
        return consultar("consultar_estrategia", {"dimensao": dimensao, "grupo": grupo, "pagina": pagina,
                                                 "pagina_grupos": pagina_grupos, "status": status, "decisao": decisao})

    @mcp.tool(annotations=READ_ONLY)
    def consultar_prioridades() -> dict:
        """Consulte agenda e prioridades operacionais da empresa autorizada."""
        return consultar("consultar_prioridades", {})

    return mcp


if __name__ == "__main__":
    create_server(os.environ.get("LICITAI_API_URL", ""), os.environ.get("LICITAI_MCP_TOKEN", "")).run(transport="stdio")
