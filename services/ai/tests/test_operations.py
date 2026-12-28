from dataclasses import replace
from datetime import date
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from src import main
from src.auth import AuthContext, require_auth
from src.limits import InMemoryUsageStore, ServiceLimits
from src.models import AnaChatResponse, ReaderResult
from src.operations import Conflict, MemoryLedger, Operation, execute
from src.providers import LLMProviderError

AUTH = AuthContext(str(uuid4()), str(uuid4()), "admin", token="sessao-teste")
EDITAL = str(uuid4())


@pytest.fixture
def local(monkeypatch: pytest.MonkeyPatch):
    usage = InMemoryUsageStore(ServiceLimits(default_monthly_calls=1))
    monkeypatch.setattr(main, "ledger", MemoryLedger(usage))
    monkeypatch.setattr(main, "ana", Mock())
    monkeypatch.setattr(main, "reader", Mock())
    main.rate_limiter.reset()
    main.app.dependency_overrides[require_auth] = lambda: AUTH
    try:
        with TestClient(main.app) as client:
            yield client, usage
    finally:
        main.app.dependency_overrides.pop(require_auth)
        main.rate_limiter.reset()


@pytest.mark.parametrize(
    "route,method,payload,value",
    [
        ("/ana/analise-edital", "analise_edital", {"edital_id": EDITAL}, "Parecer"),
        ("/ana/diagnostico", "diagnostico", {}, "Diagnóstico"),
        ("/ana/chat/stream", "chat", {"mensagem": "olá"}, AnaChatResponse(conversa_id=str(uuid4()), texto="oi")),
        ("/reader/analyze", "analyze", {"edital_id": EDITAL}, ReaderResult(resumo="Resumo")),
    ],
)
def test_failure_then_retry_then_replay(local, route, method, payload, value):
    client, usage = local
    generate = getattr(main.reader if method == "analyze" else main.ana, method)
    generate.side_effect = [LLMProviderError("falha simulada"), value]
    headers = {"Idempotency-Key": str(uuid4())}
    assert client.post(route, headers=headers, json=payload).status_code == 503
    assert usage.rows == {}
    response = client.post(route, headers=headers, json=payload)
    assert response.status_code == 200
    replay = client.post(route, headers=headers, json=payload)
    assert replay.status_code == 200 and replay.content == response.content
    assert generate.call_count == 2
    assert client.post(route, headers={"Idempotency-Key": str(uuid4())}, json=payload).status_code == 429
    assert sum(row[0] for row in usage.rows.values()) == 1


def test_reject_changed_payload_and_invalid_key(local):
    client, usage = local
    main.ana.analise_edital.return_value = "OK"
    url = "/ana/analise-edital"
    headers = {"Idempotency-Key": str(uuid4())}
    assert client.post(url, headers=headers, json={"edital_id": EDITAL}).status_code == 200
    result = client.post(url, headers=headers, json={"edital_id": str(uuid4())})
    assert result.status_code == 409 and result.json()["detail"] == "idempotency_mismatch"
    assert client.post(url, headers={"Idempotency-Key": "!"}, json={"edital_id": EDITAL}).status_code == 422
    assert main.ana.analise_edital.call_count == 1


def test_missing_data_empty_timeout_and_legacy(local):
    client, usage = local
    main.ana.analise_edital.side_effect = [None, " ", TimeoutError(), "ok"]
    main.ana.diagnostico.return_value = None
    assert client.post("/ana/diagnostico").status_code == 409
    for status in [404, 503, 503]:
        assert client.post("/ana/analise-edital", json={"edital_id": EDITAL}).status_code == status
        assert not usage.rows
    assert client.post("/ana/analise-edital", json={"edital_id": EDITAL}).json() == {"texto": "ok"}


def test_replay_is_scoped_to_session_user_tenant_and_role():
    ledger = MemoryLedger(InMemoryUsageStore(ServiceLimits()))
    key = uuid4()
    generate = Mock(return_value={"texto": "privado"})

    def call(auth):
        return execute(ledger, auth, key, "chat", {"mensagem": "oi"}, "oi", generate)

    call(AUTH)
    with pytest.raises(Conflict, match="session_changed"):
        call(replace(AUTH, token="sessao-diferente"))
    for auth in (
        replace(AUTH, acting_as="empresa"),
        replace(AUTH, empresa_id=str(uuid4())),
        replace(AUTH, role="aluno"),
    ):
        with pytest.raises(Conflict, match="idempotency_mismatch"):
            call(auth)
    assert generate.call_count == 1
    call(replace(AUTH, tenant_id=str(uuid4())))
    call(replace(AUTH, user_id=str(uuid4())))
    assert generate.call_count == 3


def test_late_worker_cannot_charge_after_reservation_expires(monkeypatch):
    now = [0]
    monkeypatch.setattr("src.operations.monotonic", lambda: now[0])
    usage = InMemoryUsageStore(ServiceLimits(default_monthly_calls=1))
    ledger = MemoryLedger(usage)
    op = Operation(AUTH.tenant_id, AUTH.user_id, uuid4(), "chat", "sig", uuid4(), date.today().replace(day=1), 1)
    assert ledger.reserve(op) is None
    now[0] += 1000
    retry = replace(op, attempt=uuid4())
    assert ledger.reserve(retry) is None
    with pytest.raises(Conflict):
        ledger.finish(op, b"late")
    ledger.finish(retry, b"ok")
    now[0] += 90000
    with pytest.raises(Conflict, match="replay_expired"):
        ledger.reserve(op)
    assert sum(row[0] for row in usage.rows.values()) == 1
