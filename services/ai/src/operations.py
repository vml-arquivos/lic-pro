"""Execução com reserva curta. Nunca mantém a conexão durante a consulta externa."""

import base64
import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime
from threading import Lock
from time import monotonic
from typing import Any, Protocol
from uuid import UUID, uuid4

from cryptography.fernet import Fernet, InvalidToken

from .auth import AuthContext
from .limits import InMemoryUsageStore, estimate_tokens
from .telemetry import ProviderUsage, capture_usage

LEASE = 900
REPLAY = 86400


class Conflict(Exception):
    pass


@dataclass(frozen=True)
class Operation:
    tenant: str
    user: str
    key: UUID
    route: str
    signature: str
    attempt: UUID
    month: date
    inputs: int
    outputs: int = 1

    @property
    def identity(self) -> tuple[str, str, UUID]:
        return self.tenant, self.user, self.key


@dataclass(frozen=True)
class Generation:
    data: dict[str, Any]
    charge: bool = True


class Ledger(Protocol):
    def reserve(self, op: Operation) -> bytes | None: ...
    def finish(
        self, op: Operation, result: bytes | None, *, charge: bool = True, metrics: ProviderUsage | None = None
    ) -> None: ...


def execute(
    ledger: Ledger,
    auth: AuthContext,
    key: UUID | None,
    route: str,
    payload: dict[str, Any],
    prompt: str,
    generate: Callable[[], dict[str, Any] | Generation],
) -> dict[str, Any]:
    # A mesma chave em outra sessão não autoriza recuperar nem cobrar outra vez.
    scope = [auth.tenant_id, auth.user_id, auth.empresa_id, auth.role, auth.acting_as, route, payload]
    canonical = json.dumps(scope, sort_keys=True, separators=(",", ":")).encode()
    signature = hashlib.sha256(canonical).hexdigest()
    op = Operation(
        auth.tenant_id,
        auth.user_id,
        key or uuid4(),
        route,
        signature,
        uuid4(),
        datetime.now(UTC).date().replace(day=1),
        estimate_tokens(prompt),
    )
    secret = hashlib.sha256(b"hexa-replay-v1:" + auth.token.encode() + op.key.bytes + canonical).digest()
    cipher = Fernet(base64.urlsafe_b64encode(secret))
    existing = ledger.reserve(op)
    if existing is not None:
        try:
            restored: dict[str, Any] = json.loads(cipher.decrypt(existing))
            return restored
        except InvalidToken as error:
            raise Conflict("session_changed") from error

    with capture_usage() as metrics:
        try:
            generated = generate()
            result = generated.data if isinstance(generated, Generation) else generated
            charge = generated.charge if isinstance(generated, Generation) else True
            if not str(result.get("texto") or result.get("resumo") or "").strip():
                raise ValueError("empty_ai_response")
            # Clientes antigos sem chave não conseguem repetir a operação.
            encrypted = cipher.encrypt(json.dumps(result, ensure_ascii=False, allow_nan=False).encode()) if key else b""
        except BaseException:
            ledger.finish(op, None, charge=False, metrics=metrics)
            raise
        # Em caso de commit ambíguo, nunca tentar compensar às cegas.
        ledger.finish(op, encrypted, charge=charge, metrics=metrics)
        return result


class MemoryLedger:
    """Somente desenvolvimento. Produção exige DATABASE_URL."""

    def __init__(self, usage: InMemoryUsageStore) -> None:
        self.usage = usage
        self.lock = Lock()
        self.items: dict[tuple[str, str, UUID], tuple[Operation, float, bytes | None]] = {}

    def reserve(self, op: Operation) -> bytes | None:
        with self.lock:
            now = monotonic()
            for ident, (old, until, data) in list(self.items.items()):
                if until <= now and data is None:
                    del self.items[ident]
                elif until <= now and data:
                    self.items[ident] = old, until, b""
            row = self.items.get(op.identity)
            if row:
                prev, _, value = row
                if prev.signature != op.signature:
                    raise Conflict("idempotency_mismatch")
                if value is None:
                    raise Conflict("operation_in_progress")
                if not value:
                    raise Conflict("replay_expired")
                return value
            pending = [
                p for p, _, v in self.items.values() if v is None and p.tenant == op.tenant and p.month == op.month
            ]
            self.usage.check(
                op.tenant,
                op.month,
                len(pending) + 1,
                sum(p.inputs + p.outputs for p in pending) + op.inputs + op.outputs,
            )
            self.items[op.identity] = op, now + LEASE, None
            return None

    def finish(
        self, op: Operation, result: bytes | None, *, charge: bool = True, metrics: ProviderUsage | None = None
    ) -> None:
        with self.lock:
            row = self.items.get(op.identity)
            if not row or row[0] != op or row[2] is not None or row[1] <= monotonic():
                raise Conflict("reservation_expired")
            if result is None:
                del self.items[op.identity]
                return
            if charge:
                self.usage.record(op.tenant, op.user, op.month, op.inputs, op.outputs)
            self.items[op.identity] = op, monotonic() + REPLAY, result
