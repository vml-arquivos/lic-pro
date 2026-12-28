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
from src.operations import Conflict, Generation, Operation, execute
from src.telemetry import provider_attempt, provider_response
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
                db.execute("CREATE FUNCTION hexa_limite_plano() RETURNS INTEGER LANGUAGE sql AS 'SELECT NULL::integer'")
                db.execute("""
                    CREATE TABLE hexa_execucoes (
                        tenant_id uuid, usuario_id uuid, operacao uuid, tentativa uuid, mes date, recurso text,
                        confirmada boolean, cobrada boolean, provedor_chamadas int, provedor_respostas int,
                        respostas_medidas int, tokens_entrada bigint, tokens_saida bigint,
                        PRIMARY KEY (tenant_id, usuario_id, tentativa)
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


@pytest.mark.parametrize("role", ["licite_ai", "licite_core"])
def test_real_migration_plan_charge_and_rls(role: str) -> None:
    """CI usa as migrations reais e a role de IA sem bypass RLS."""
    url = os.getenv("LICITAI_TEST_POSTGRES")
    if not url:
        pytest.skip("Requer PostgreSQL descartável de testes")
    tenant, user, other, other_user, plan = (uuid4() for _ in range(5))
    with connect(url) as admin:
        for t, u in [(tenant, user), (other, other_user)]:
            admin.execute("INSERT INTO tenants (id,nome,slug) VALUES (%s,'CI',%s)", (t, str(t)))
            admin.execute(
                "INSERT INTO usuarios (id,tenant_id,email,nome,papel) VALUES (%s,%s,%s,'CI','admin')",
                (u, t, f"{u}@example.test"),
            )
        admin.execute(
            "INSERT INTO planos (id,slug,nome,descricao,ativo) VALUES (%s,%s,'CI','CI',false)", (plan, str(plan))
        )
        for t, quota in [(tenant, '{"hexa_chamadas_mes":1}'), (other, '{}')]:
            admin.execute(
                "INSERT INTO assinaturas (tenant_id,plano_id,status,limites_snapshot) VALUES (%s,%s,'ativa',%s)",
                (t, plan, quota),
            )
    dsn = make_conninfo(url, options=f"-crole={role}")
    store = PostgresUsageStore(dsn, ServiceLimits(default_monthly_calls=3))
    store.check_schema()
    auth = AuthContext(str(user), str(tenant), "admin", token="teste")
    free_key = uuid4()
    assert execute(store, auth, free_key, "reader", {}, "oi", lambda: Generation({"resumo": "sem texto"}, False))
    assert execute(store, auth, free_key, "reader", {}, "oi", lambda: pytest.fail("replay")) == {"resumo": "sem texto"}

    def generate():
        provider_attempt()
        provider_response({}, {"usage": {"prompt_tokens": 9, "completion_tokens": 4}})
        return {"texto": "ok"}

    key = uuid4()
    assert execute(store, auth, key, "chat", {}, "oi", generate) == {"texto": "ok"}
    with pytest.raises(LimitExceeded, match="monthly_call_quota_exceeded"):
        execute(store, auth, uuid4(), "chat", {}, "oi", generate)
    assert execute(store, auth, key, "chat", {}, "oi", lambda: pytest.fail("replay")) == {"texto": "ok"}
    with connect(dsn) as ai:
        ai.execute("SELECT set_config('app.tenant_id', %s, true)", (str(other),))
        assert ai.execute("SELECT hexa_limite_plano()").fetchone() == (None,)
        assert ai.execute("SELECT count(*) FROM hexa_execucoes WHERE tenant_id=%s", (tenant,)).fetchone() == (0,)
    with connect(dsn) as ai:
        ai.execute("SELECT set_config('app.tenant_id', %s, true)", (str(tenant),))
        assert ai.execute("SELECT hexa_limite_plano()").fetchone() == (1,)
        assert ai.execute(
            "SELECT count(*),sum(cobrada::int),sum(tokens_entrada),sum(tokens_saida) FROM hexa_execucoes"
        ).fetchone() == (2, 1, 9, 4)
    with connect(url) as admin:
        admin.execute("UPDATE assinaturas SET status='cancelada' WHERE tenant_id=%s", (tenant,))
        admin.execute("UPDATE operacoes_ia SET validade=now()-interval '1 minute' WHERE chave=%s", (free_key,))
    with pytest.raises(LimitExceeded, match="plan_ai_unavailable"):
        execute(store, auth, uuid4(), "chat", {}, "oi", generate)
    store.cleanup_expired()
    with connect(url) as admin:
        assert admin.execute("SELECT resposta,estado FROM operacoes_ia WHERE chave=%s", (free_key,)).fetchone() == (
            None, "confirmada"
        )
        assert admin.execute(
            "SELECT resposta IS NOT NULL FROM operacoes_ia WHERE chave=%s", (key,)
        ).fetchone() == (True,)
    with pytest.raises(Conflict, match="replay_expired"):
        execute(store, auth, free_key, "reader", {}, "oi", lambda: pytest.fail("expired"))
    with connect(url) as admin:
        admin.execute(
            "UPDATE assinaturas SET status='trial',fim_em=now()-interval '1 day' WHERE tenant_id=%s", (tenant,)
        )
    with pytest.raises(LimitExceeded, match="plan_ai_unavailable"):
        execute(store, auth, uuid4(), "chat", {}, "oi", generate)
    # O contrato sem configuração continua com a cota técnica existente.
    legacy_auth = AuthContext(str(other_user), str(other), "admin", token="teste")
    assert execute(store, legacy_auth, uuid4(), "chat", {}, "oi", generate) == {"texto": "ok"}
