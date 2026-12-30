"""SQL adapters kept behind narrow protocols for tenant-safe persistence."""

from __future__ import annotations

from typing import Any, Protocol

from .ana import ConversationUnavailable
from .models import DocumentChunk, StoredAnalysis
from .privacy import mask_sensitive


class SqlExecutor(Protocol):
    def execute(self, statement: str, parameters: list[Any]) -> Any:
        """Execute a parameterized statement in a tenant-scoped transaction."""


class SqlChunkStore:
    def __init__(self, executor: SqlExecutor) -> None:
        self.executor = executor

    def save(self, chunks: list[DocumentChunk]) -> None:
        for chunk in chunks:
            vector = "[" + ",".join(str(value) for value in chunk.embedding) + "]" if chunk.embedding else None
            self.executor.execute(
                """
                INSERT INTO edital_chunks
                  (tenant_id, edital_id, pagina, secao, clausula, conteudo, embedding, metadata)
                VALUES ($1, $2, $3, $4, $5, $6, $7::vector, $8::jsonb)
                """,
                [
                    chunk.tenant_id,
                    chunk.edital_id,
                    chunk.pagina,
                    chunk.secao,
                    chunk.clausula,
                    chunk.conteudo,
                    vector,
                    chunk.metadata,
                ],
            )


class SqlAnalysisStore:
    def __init__(self, executor: SqlExecutor) -> None:
        self.executor = executor

    def save(self, analysis: StoredAnalysis) -> None:
        self.executor.execute(
            """
            INSERT INTO analises_ia
              (tenant_id, edital_id, status, resultado, modelo, prompt_version)
            VALUES ($1, $2, 'concluida', $3::jsonb, $4, $5)
            """,
            [
                analysis.tenant_id,
                analysis.edital_id,
                analysis.resultado.model_dump_json(),
                analysis.modelo,
                analysis.prompt_version,
            ],
        )


class SqlConversationStore:
    def __init__(self, executor: SqlExecutor) -> None:
        self.executor = executor

    def append(
        self, tenant_id: str, user_id: str, conversa_id: str, role: str, text: str, *, create: bool = False
    ) -> None:
        if create:
            if role != "usuario":
                raise ConversationUnavailable()
            inserted = self.executor.execute(
                """
                INSERT INTO ana_conversas (id, tenant_id, usuario_id)
                VALUES ($3, $1, $2)
                ON CONFLICT (id) DO NOTHING
                """,
                [tenant_id, user_id, conversa_id],
            )
            if inserted.rowcount != 1:
                raise ConversationUnavailable()
        result = self.executor.execute(
            """
            WITH owned AS (
              UPDATE ana_conversas SET updated_at=clock_timestamp()
               WHERE tenant_id=$1 AND usuario_id=$2 AND id=$3 AND apagada_em IS NULL
               RETURNING id, tenant_id
            )
            INSERT INTO ana_mensagens (tenant_id, conversa_id, tipo, conteudo)
            SELECT tenant_id, id, $4::tipo_mensagem_ana, $5 FROM owned
            """,
            [tenant_id, user_id, conversa_id, "usuario" if role == "usuario" else "assistente", text],
        )
        if result.rowcount != 1:
            raise ConversationUnavailable()

    def is_active(self, tenant_id: str, user_id: str, conversa_id: str) -> bool:
        result = self.executor.execute(
            """
            SELECT 1 FROM ana_conversas
             WHERE tenant_id=$1 AND usuario_id=$2 AND id=$3 AND apagada_em IS NULL
            """,
            [tenant_id, user_id, conversa_id],
        )
        return result.fetchone() is not None


class SqlToolCallAuditor:
    def __init__(self, executor: SqlExecutor) -> None:
        self.executor = executor

    def record(self, tenant_id: str, user_id: str, conversa_id: str, tool: str, argument: str) -> None:
        result = self.executor.execute(
            """
            WITH owned AS (
              SELECT id, tenant_id FROM ana_conversas
               WHERE tenant_id=$1 AND usuario_id=$2 AND id=$3 AND apagada_em IS NULL FOR UPDATE
            )
            INSERT INTO ana_tool_calls (tenant_id, conversa_id, ferramenta, nivel, argumentos, confirmado)
            SELECT tenant_id, id, $4, 'leitura', $5::jsonb, false FROM owned
            """,
            [tenant_id, user_id, conversa_id, tool, '{"argument": ' + _json_string(mask_sensitive(argument)) + "}"],
        )
        if result.rowcount != 1:
            raise ConversationUnavailable()


def _json_string(value: str) -> str:
    import json

    return json.dumps(value, ensure_ascii=False)
