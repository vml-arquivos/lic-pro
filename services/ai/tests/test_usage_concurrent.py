"""Teste optativo em banco descartável. As tabelas isoladas não exercitam RLS."""

import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import date
from unittest.mock import Mock
from uuid import uuid4

import pytest
from psycopg import connect
from psycopg.conninfo import make_conninfo

from src.auth import AuthContext
from src.limits import LimitExceeded, ServiceLimits
from src.operations import Conflict, Operation, execute
from src.usage import PostgresUsageStore


def test_postgres_shared_monthly_quota() -> None:
    url = os.getenv("LICITAI_TEST_POSTGRES")
    if not url:
        pytest.skip("Requer PostgreSQL descartável de testes")
    schema = "teste_ia_" + uuid4().hex
    tenant = str(uuid4())
    dsn = make_conninfo(url, options=f"-csearch_path={schema}")
    store = PostgresUsageStore(dsn, ServiceLimits(default_monthly_calls=3))

    def attempt(_: int) -> int:
        try:
            store.consume(tenant, str(uuid4()), 1, 2)
            return 1
        except LimitExceeded as error:
            assert error.code == "monthly_call_quota_exceeded"
            return 0

    with connect(url, autocommit=True) as admin:
        admin.execute(f"CREATE SCHEMA {schema}")
        try:
            with connect(dsn) as db:
                db.execute("""
                    CREATE TABLE cotas_ia (
                        tenant_id uuid PRIMARY KEY, limite_chamadas_mes int, limite_tokens_mes bigint
                    )
                """)
                db.execute("""
                    CREATE TABLE uso_ia (
                        tenant_id uuid, usuario_id uuid, mes date, chamadas int,
                        tokens_entrada bigint, tokens_saida bigint, updated_at timestamptz,
                        UNIQUE (tenant_id, usuario_id, mes)
                    )
                """)
                db.execute("""
                    CREATE TABLE operacoes_ia (
                        tenant_id uuid, usuario_id uuid, chave uuid, recurso text, assinatura text,
                        tentativa uuid, mes date, entrada int, saida int, estado text,
                        validade timestamptz, resposta bytea, atualizado_em timestamptz default now(),
                        PRIMARY KEY (tenant_id,usuario_id,chave)
                    )
                """)
            with ThreadPoolExecutor(max_workers=6) as pool:
                assert sum(pool.map(attempt, range(12))) == 3
            store.consume(str(uuid4()), str(uuid4()), 1, 2)
            with connect(dsn) as db:
                result = db.execute(
                    "SELECT sum(chamadas), sum(tokens_entrada), sum(tokens_saida) FROM uso_ia WHERE tenant_id=%s",
                    (tenant,),
                ).fetchone()
                assert result == (3, 3, 6)
            _check_retries(dsn)
        finally:
            admin.execute(f"DROP SCHEMA {schema} CASCADE")


def _check_retries(dsn: str) -> None:
    tenant, user = str(uuid4()), str(uuid4())
    key = uuid4()
    limits = ServiceLimits(default_monthly_calls=1)
    store = PostgresUsageStore(dsn, limits)
    auth = AuthContext(user, tenant, "admin", token="teste")
    generate = Mock(side_effect=[TimeoutError(), {"texto": "privado"}])

    def send():
        return execute(PostgresUsageStore(dsn, limits), auth, key, "chat", {"mensagem": "oi"}, "oi", generate)

    with pytest.raises(TimeoutError):
        send()
    with connect(dsn) as db:
        assert db.execute("SELECT estado FROM operacoes_ia WHERE chave=%s", (key,)).fetchone() == ("liberada",)
        assert db.execute("SELECT count(*) FROM uso_ia WHERE tenant_id=%s", (tenant,)).fetchone() == (0,)

    def retry(_: int):
        try:
            return send()
        except Conflict as exc:
            assert str(exc) == "operation_in_progress"
            return None

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(retry, range(16)))
    assert {"texto": "privado"} in results
    assert send() == {"texto": "privado"}
    assert generate.call_count == 2
    with connect(dsn) as db:
        assert db.execute("SELECT sum(chamadas) FROM uso_ia WHERE tenant_id=%s", (tenant,)).fetchone() == (1,)
        assert b"privado" not in db.execute("SELECT resposta FROM operacoes_ia WHERE chave=%s", (key,)).fetchone()[0]
        db.execute("UPDATE operacoes_ia SET validade=now()-interval '1 minute' WHERE chave=%s", (key,))
    with pytest.raises(Conflict, match="replay_expired"):
        send()

    op = Operation(str(uuid4()), user, uuid4(), "chat", "a", uuid4(), date.today().replace(day=1), 2)
    assert store.reserve(op) is None
    with pytest.raises(Conflict, match="operation_in_progress"):
        store.reserve(op)
    with pytest.raises(LimitExceeded):
        store.reserve(replace(op, key=uuid4()))
    with connect(dsn) as db:
        db.execute("UPDATE operacoes_ia SET validade=now()-interval '1 minute' WHERE chave=%s", (op.key,))
    newer = replace(op, attempt=uuid4())
    assert store.reserve(newer) is None
    with pytest.raises(Conflict, match="reservation_expired"):
        store.finish(op, b"atrasado")
    store.finish(newer, b"valido")
    assert store.reserve(newer) == b"valido"
