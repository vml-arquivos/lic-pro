"""Limite de janela móvel compartilhado entre réplicas, sem guardar perguntas."""

from __future__ import annotations

from typing import cast
from uuid import uuid4

from redis import Redis
from redis.exceptions import RedisError

from .limits import LimitExceeded, ServiceLimits

# Uma única transação verifica os dois limites antes de registrar a tentativa.
# TIME do próprio Redis evita discrepâncias de relógio entre réplicas.
_SCRIPT = """
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local cutoff = now - 60000
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', cutoff)
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', cutoff)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[1]) then return 1 end
if redis.call('ZCARD', KEYS[2]) >= tonumber(ARGV[2]) then return 2 end
for i = 1, 2 do
  redis.call('ZADD', KEYS[i], now, ARGV[3])
  redis.call('PEXPIRE', KEYS[i], 61000)
end
return 0
"""


class RateUnavailable(Exception):
    pass


class RedisRateLimiter:
    def __init__(self, limits: ServiceLimits, url: str) -> None:
        self.limits = limits
        self.redis = Redis.from_url(url, socket_connect_timeout=2, socket_timeout=2)

    def check(self, tenant_id: str, user_id: str) -> None:
        # Mesmo hash slot no Redis Cluster; IDs são autenticados pelo serviço.
        prefix = f"licite:hexa:rate:v1:{{{tenant_id}}}"
        try:
            status = cast(int, self.redis.eval(
                _SCRIPT, 2, f"{prefix}:tenant", f"{prefix}:user:{user_id}",
                str(self.limits.per_tenant_minute), str(self.limits.per_user_minute), str(uuid4())
            ))
        except RedisError as error:
            raise RateUnavailable("rate_limit_unavailable") from error
        if status == 1:
            raise LimitExceeded("tenant_rate_limit")
        if status == 2:
            raise LimitExceeded("user_rate_limit")
        if status != 0:
            raise RateUnavailable("rate_limit_unavailable")
