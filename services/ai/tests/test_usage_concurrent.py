"""Teste optativo em banco descartável. As tabelas isoladas não exercitam RLS."""

import os
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from psycopg import connect
from psycopg.conninfo import make_conninfo

from src.limits import LimitExceeded, ServiceLimits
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
            with ThreadPoolExecutor(max_workers=6) as pool:
                assert sum(pool.map(attempt, range(12))) == 3
            store.consume(str(uuid4()), str(uuid4()), 1, 2)
            with connect(dsn) as db:
                result = db.execute(
                    "SELECT sum(chamadas), sum(tokens_entrada), sum(tokens_saida) FROM uso_ia WHERE tenant_id=%s",
                    (tenant,),
                ).fetchone()
                assert result == (3, 3, 6)
        finally:
            admin.execute(f"DROP SCHEMA {schema} CASCADE")
