"""Synchronous PostgreSQL adapters used behind the FastAPI service boundary."""

from __future__ import annotations

import json
from collections.abc import Sequence
from typing import Any

from psycopg import connect
from psycopg.rows import dict_row

from .ana import ChatMessage, ConversationStore, ConversationUnavailable, ToolCallAuditor
from .models import DocumentChunk, ReaderResult, StoredAnalysis
from .privacy import mask_sensitive
from .reader import AnalysisStore, ChunkStore


class PostgresChunkStore(ChunkStore):
    def __init__(self, database_url: str) -> None:
        self.database_url = database_url

    def save(self, chunks: Sequence[DocumentChunk]) -> None:
        with connect(self.database_url) as connection:
            if chunks:
                _set_context(connection, chunks[0].tenant_id)
            with connection.cursor() as cursor:
                for chunk in chunks:
                    vector = "[" + ",".join(str(value) for value in chunk.embedding) + "]" if chunk.embedding else None
                    cursor.execute(
                        """
                        INSERT INTO edital_chunks
                          (tenant_id, edital_id, pagina, secao, clausula, conteudo, embedding, metadata)
                        VALUES (%s, %s, %s, %s, %s, %s, %s::vector, %s::jsonb)
                        """,
                        (
                            chunk.tenant_id,
                            chunk.edital_id,
                            chunk.pagina,
                            chunk.secao,
                            chunk.clausula,
                            chunk.conteudo,
                            vector,
                            json.dumps(chunk.metadata),
                        ),
                    )

    def list_for_edital(self, tenant_id: str, edital_id: str) -> list[DocumentChunk]:
        with connect(self.database_url, row_factory=dict_row) as connection:
            _set_context(connection, tenant_id)
            rows = connection.execute(
                """
                SELECT tenant_id::text, edital_id::text, pagina, secao, clausula, conteudo, metadata
                  FROM edital_chunks
                 WHERE tenant_id = %s AND edital_id = %s
                 ORDER BY pagina NULLS LAST, created_at
                """,
                (tenant_id, edital_id),
            ).fetchall()
        return [
            DocumentChunk(
                tenant_id=str(row["tenant_id"]),
                edital_id=str(row["edital_id"]),
                pagina=row["pagina"],
                secao=row["secao"],
                clausula=row["clausula"],
                conteudo=row["conteudo"],
                metadata=row["metadata"],
            )
            for row in rows
        ]


class PostgresAnalysisStore(AnalysisStore):
    def __init__(self, database_url: str) -> None:
        self.database_url = database_url

    def save(self, analysis: StoredAnalysis) -> None:
        with connect(self.database_url) as connection:
            _set_context(connection, analysis.tenant_id)
            connection.execute(
                """
                INSERT INTO analises_ia
                  (tenant_id, edital_id, status, resultado, modelo, prompt_version)
                VALUES (%s, %s, 'concluida', %s::jsonb, %s, %s)
                """,
                (
                    analysis.tenant_id,
                    analysis.edital_id,
                    analysis.resultado.model_dump_json(),
                    analysis.modelo,
                    analysis.prompt_version,
                ),
            )

    def get(self, tenant_id: str, edital_id: str) -> StoredAnalysis | None:
        with connect(self.database_url, row_factory=dict_row) as connection:
            _set_context(connection, tenant_id)
            row = connection.execute(
                """
                SELECT resultado, modelo, prompt_version
                  FROM analises_ia
                 WHERE tenant_id = %s AND edital_id = %s
                 ORDER BY updated_at DESC
                 LIMIT 1
                """,
                (tenant_id, edital_id),
            ).fetchone()
        if row is None:
            return None
        return StoredAnalysis(
            tenant_id=tenant_id,
            edital_id=edital_id,
            resultado=ReaderResult.model_validate(row["resultado"]),
            modelo=row["modelo"] or "desconhecido",
            prompt_version=row["prompt_version"] or "desconhecido",
        )


class PostgresConversationStore(ConversationStore):
    def __init__(self, database_url: str) -> None:
        self.database_url = database_url

    def append(
        self, tenant_id: str, user_id: str, conversa_id: str, role: str, text: str, *, create: bool = False
    ) -> None:
        message_type = "usuario" if role == "usuario" else "assistente"
        with connect(self.database_url) as connection:
            _set_context(connection, tenant_id, user_id)
            # Só a primeira mensagem, com ID criado no servidor, pode abrir uma conversa.
            if create:
                if role != "usuario":
                    raise ConversationUnavailable()
                created = connection.execute(
                    """
                    INSERT INTO ana_conversas (id, tenant_id, usuario_id)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (id) DO NOTHING
                    RETURNING id
                    """,
                    (conversa_id, tenant_id, user_id),
                ).fetchone()
                if created is None:
                    raise ConversationUnavailable()
            # UPDATE trava a linha e verifica o dono e a exclusão na mesma transação.
            # Se outra sessão apagar a conversa, não gravamos nem ressuscitamos o histórico.
            owner = connection.execute(
                """
                UPDATE ana_conversas SET updated_at = clock_timestamp()
                 WHERE id = %s AND tenant_id = %s AND usuario_id = %s AND apagada_em IS NULL
                 RETURNING id
                """,
                (conversa_id, tenant_id, user_id),
            ).fetchone()
            if owner is None:
                raise ConversationUnavailable()
            connection.execute(
                """
                INSERT INTO ana_mensagens (tenant_id, conversa_id, tipo, conteudo)
                VALUES (%s, %s, %s::tipo_mensagem_ana, %s)
                """,
                (tenant_id, conversa_id, message_type, text),
            )

    def is_active(self, tenant_id: str, user_id: str, conversa_id: str) -> bool:
        with connect(self.database_url) as connection:
            _set_context(connection, tenant_id, user_id)
            return connection.execute(
                """
                SELECT 1 FROM ana_conversas
                 WHERE id = %s AND tenant_id = %s AND usuario_id = %s AND apagada_em IS NULL
                """,
                (conversa_id, tenant_id, user_id),
            ).fetchone() is not None

    def recent(self, tenant_id: str, user_id: str, conversa_id: str, limit: int = 12) -> list[ChatMessage]:
        with connect(self.database_url, row_factory=dict_row) as connection:
            _set_context(connection, tenant_id, user_id)
            rows = connection.execute(
                """
                SELECT m.tipo::text AS role, m.conteudo AS text
                  FROM ana_mensagens m
                  JOIN ana_conversas c ON c.id = m.conversa_id AND c.tenant_id = m.tenant_id
                 WHERE m.tenant_id = %s AND m.conversa_id = %s AND c.usuario_id = %s AND c.apagada_em IS NULL
                 ORDER BY m.created_at DESC
                 LIMIT %s
                """,
                (tenant_id, conversa_id, user_id, limit),
            ).fetchall()
        return [ChatMessage(row["role"], row["text"]) for row in reversed(rows)]


class PostgresToolCallAuditor(ToolCallAuditor):
    def __init__(self, database_url: str) -> None:
        self.database_url = database_url

    def record(self, tenant_id: str, user_id: str, conversa_id: str, tool: str, argument: str) -> None:
        with connect(self.database_url) as connection:
            _set_context(connection, tenant_id, user_id)
            owner = connection.execute(
                """
                SELECT 1 FROM ana_conversas
                 WHERE id = %s AND tenant_id = %s AND usuario_id = %s AND apagada_em IS NULL
                 FOR UPDATE
                """,
                (conversa_id, tenant_id, user_id),
            ).fetchone()
            if owner is None:
                raise ConversationUnavailable()
            connection.execute(
                """
                INSERT INTO ana_tool_calls
                  (tenant_id, conversa_id, ferramenta, nivel, argumentos, confirmado)
                VALUES (%s, %s, %s, 'leitura', %s::jsonb, false)
                """,
                (tenant_id, conversa_id, tool, json.dumps({"argument": mask_sensitive(argument)})),
            )


def _set_context(connection: Any, tenant_id: str, user_id: str | None = None) -> None:
    connection.execute("SELECT set_config('app.tenant_id', %s, true)", (tenant_id,))
    if user_id:
        connection.execute("SELECT set_config('app.user_id', %s, true)", (user_id,))
