"""Exercise chat ownership through real PostgreSQL RLS and the public AI route.

Only the disposable database configured by CI is allowed to seed fixtures.
No network provider or production credentials are used.
"""

import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier
from unittest.mock import Mock
from uuid import uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from psycopg import connect
from psycopg.conninfo import make_conninfo

from src import main
from src.ana import AnaService, ConversationUnavailable
from src.auth import settings
from src.core_client import CoreClient
from src.limits import RateLimiter, ServiceLimits
from src.postgres import PostgresConversationStore, PostgresToolCallAuditor
from src.reader import InMemoryAnalysisStore
from src.usage import PostgresUsageStore


@pytest.fixture
def database():
    url = os.getenv("LICITAI_TEST_POSTGRES")
    if not url:
        pytest.skip("Requer PostgreSQL descartável de testes")
    tenant_a, tenant_b, user_a, colleague, user_b = (str(uuid4()) for _ in range(5))
    with connect(url) as db:
        for tenant in (tenant_a, tenant_b):
            db.execute("INSERT INTO tenants (id,nome,slug) VALUES (%s,'CI',%s)", (tenant, tenant))
        for tenant, user in ((tenant_a, user_a), (tenant_a, colleague), (tenant_b, user_b)):
            db.execute(
                "INSERT INTO usuarios (id,tenant_id,email,nome,papel) VALUES (%s,%s,%s,'CI','admin')",
                (user, tenant, f"{user}@example.test"),
            )
    return url, (tenant_a, user_a), (tenant_a, colleague), (tenant_b, user_b)


def _headers(identity, key=None):
    tenant, user = identity
    token = jwt.encode(
        {"sub": user, "tenantId": tenant, "role": "admin", "exp": datetime.now(UTC) + timedelta(minutes=10)},
        settings.key,
        algorithm=settings.algorithm,
    )
    return {"Authorization": f"Bearer {token}", "Idempotency-Key": str(key or uuid4())}


def _client(monkeypatch, dsn):
    with connect(dsn) as db:
        assert db.execute(
            "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname=current_user"
        ).fetchone() == (False, False)
    history = PostgresConversationStore(dsn)
    auditor = PostgresToolCallAuditor(dsn)
    provider = Mock(spec=["complete_chat"])
    provider.complete_chat.return_value = "Resposta simulada com dados da conta."
    ana = AnaService(InMemoryAnalysisStore(), history, auditor, provider, CoreClient(base_url=None))
    limits = ServiceLimits(default_monthly_calls=20)
    ledger = PostgresUsageStore(dsn, limits)
    ledger.check_schema()
    monkeypatch.setattr(main, "ana", ana)
    monkeypatch.setattr(main, "ledger", ledger)
    monkeypatch.setattr(main, "rate_limiter", RateLimiter(limits))
    return TestClient(main.app, raise_server_exceptions=False), history, provider


def _conversation(response):
    assert response.status_code == 200, response.text
    return json.loads(response.text.splitlines()[0].removeprefix("data: "))["conversa_id"]


@pytest.mark.parametrize("role", ["licite_ai", "licite_core"])
def test_foreign_and_deleted_conversation_is_not_read_written_or_charged(database, monkeypatch, role):
    admin, owner, colleague, outsider = database
    dsn = make_conninfo(admin, options=f"-crole={role}")
    client, history, provider = _client(monkeypatch, dsn)
    endpoint = "/ana/chat/stream"
    payload = {"mensagem": "Explique o conceito de edital."}
    owner_headers = _headers(owner)
    conversation = _conversation(client.post(endpoint, headers=owner_headers, json=payload))
    replay = client.post(endpoint, headers=owner_headers, json=payload)
    assert _conversation(replay) == conversation
    for identity in (colleague, outsider):
        rejected = client.post(endpoint, headers=_headers(identity), json={**payload, "conversa_id": conversation})
        assert rejected.status_code == 404
        assert rejected.json() == {"detail": "conversation_not_found"}
        assert history.recent(*identity, conversation) == []

    unknown = client.post(endpoint, headers=_headers(owner), json={**payload, "conversa_id": str(uuid4())})
    assert unknown.status_code == 404
    assert unknown.json() == {"detail": "conversation_not_found"}
    followup = client.post(endpoint, headers=_headers(owner), json={**payload, "conversa_id": conversation})
    assert _conversation(followup) == conversation
    assert len(history.recent(*owner, conversation)) == 4
    with connect(admin) as db:
        # Activity, not age of the initial message, controls retention.
        db.execute("UPDATE ana_conversas SET apagada_em=now() WHERE id=%s", (conversation,))
    assert history.recent(*owner, conversation) == []
    for headers, body in (
        (owner_headers, payload),  # replay of the first request must not revive deleted history
        (_headers(owner), {**payload, "conversa_id": conversation}),
    ):
        rejected = client.post(endpoint, headers=headers, json=body)
        assert rejected.status_code == 404
        assert rejected.json() == {"detail": "conversation_not_found"}
    assert provider.complete_chat.call_count == 2
    with connect(admin) as db:
        assert db.execute(
            "SELECT count(*) FROM ana_mensagens WHERE conversa_id=%s", (conversation,)
        ).fetchone() == (4,)
        assert db.execute(
            "SELECT count(*) FROM ana_tool_calls WHERE conversa_id=%s", (conversation,)
        ).fetchone() == (2,)
        assert db.execute(
            "SELECT COALESCE(sum(chamadas),0) FROM uso_ia WHERE usuario_id=%s", (owner[1],)
        ).fetchone() == (2,)
        assert db.execute(
            "SELECT count(*) FROM uso_ia WHERE usuario_id IN (%s,%s)", (colleague[1], outsider[1])
        ).fetchone() == (0,)


@pytest.mark.parametrize("role", ["licite_ai", "licite_core"])
@pytest.mark.parametrize("same_tenant", [True, False])
def test_concurrent_creation_has_one_owner(database, role, same_tenant):
    admin, owner, colleague, outsider = database
    dsn = make_conninfo(admin, options=f"-crole={role}")
    history = PostgresConversationStore(dsn)
    conversation = str(uuid4())
    other = colleague if same_tenant else outsider
    barrier = Barrier(2)

    def start(identity):
        barrier.wait(timeout=5)
        try:
            history.append(*identity, conversation, "usuario", identity[1], create=True)
            return identity
        except ConversationUnavailable:
            return None

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(start, (owner, other)))
    winners = [identity for identity in results if identity is not None]
    assert len(winners) == 1
    winner = winners[0]
    loser = other if winner == owner else owner
    assert history.is_active(*winner, conversation)
    assert not history.is_active(*loser, conversation)
    assert [msg.text for msg in history.recent(*winner, conversation)] == [winner[1]]
    assert history.recent(*loser, conversation) == []
    with connect(admin) as db:
        assert db.execute(
            "SELECT tenant_id::text, usuario_id::text FROM ana_conversas WHERE id=%s", (conversation,)
        ).fetchone() == winner
        assert db.execute(
            "SELECT count(*) FROM ana_mensagens WHERE conversa_id=%s", (conversation,)
        ).fetchone() == (1,)


def test_deleted_or_missing_history_cannot_be_recreated_by_late_response(database):
    admin, owner, colleague, outsider = database
    dsn = make_conninfo(admin, options="-crole=licite_ai")
    history = PostgresConversationStore(dsn)
    audit = PostgresToolCallAuditor(dsn)
    conversation = str(uuid4())
    absent = str(uuid4())
    with pytest.raises(ConversationUnavailable):
        history.append(*owner, absent, "usuario", "not a new conversation")
    history.append(*owner, conversation, "usuario", "first", create=True)
    with connect(admin) as db:
        db.execute("UPDATE ana_conversas SET updated_at=now()-interval '2 days' WHERE id=%s", (conversation,))
    history.append(*owner, conversation, "assistente", "answer")
    with connect(admin) as db:
        assert db.execute(
            "SELECT updated_at > now()-interval '1 minute' FROM ana_conversas WHERE id=%s", (conversation,)
        ).fetchone() == (True,)
    for identity in (colleague, outsider):
        with pytest.raises(ConversationUnavailable):
            audit.record(*identity, conversation, "attempt", "private")
    with connect(admin) as db:
        db.execute("UPDATE ana_conversas SET apagada_em=now() WHERE id=%s", (conversation,))
    assert not history.is_active(*owner, conversation)
    with pytest.raises(ConversationUnavailable):
        history.append(*owner, conversation, "assistente", "late response")
    with pytest.raises(ConversationUnavailable):
        audit.record(*owner, conversation, "attempt", "private")
    with connect(admin) as db:
        db.execute("DELETE FROM ana_conversas WHERE id=%s", (conversation,))
    with pytest.raises(ConversationUnavailable):
        history.append(*owner, conversation, "assistente", "after retention")
    with pytest.raises(ConversationUnavailable):
        history.append(*owner, conversation, "usuario", "after retention")
    with connect(admin) as db:
        assert db.execute("SELECT count(*) FROM ana_conversas WHERE id=%s", (conversation,)).fetchone() == (0,)


def test_delete_during_provider_call_aborts_response_without_charging(database, monkeypatch):
    admin, owner, _, _ = database
    dsn = make_conninfo(admin, options="-crole=licite_ai")
    client, history, provider = _client(monkeypatch, dsn)

    def delete_while_generating(**_kwargs):
        with connect(admin) as db:
            db.execute(
                "UPDATE ana_conversas SET apagada_em=now() WHERE tenant_id=%s AND usuario_id=%s",
                owner,
            )
        return "Resposta atrasada que não deve aparecer."

    provider.complete_chat.side_effect = delete_while_generating
    result = client.post(
        "/ana/chat/stream", headers=_headers(owner), json={"mensagem": "Explique o conceito de edital."}
    )
    assert result.status_code == 404
    assert result.json() == {"detail": "conversation_not_found"}
    assert provider.complete_chat.call_count == 1
    with connect(admin) as db:
        conversation = db.execute(
            "SELECT id::text FROM ana_conversas WHERE usuario_id=%s", (owner[1],)
        ).fetchone()[0]
        assert db.execute(
            "SELECT count(*) FROM ana_mensagens WHERE conversa_id=%s AND tipo='assistente'", (conversation,)
        ).fetchone() == (0,)
        assert db.execute(
            "SELECT count(*) FROM uso_ia WHERE usuario_id=%s", (owner[1],)
        ).fetchone() == (0,)
    assert history.recent(*owner, conversation) == []
