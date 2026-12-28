import os
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import Mock
from uuid import uuid4

import pytest
from redis.exceptions import ConnectionError

from src.limits import LimitExceeded, ServiceLimits
from src.rate import RateUnavailable, RedisRateLimiter


def test_redis_indisponivel_falha_fechado() -> None:
    limiter = RedisRateLimiter(ServiceLimits(), "redis://localhost:6379")
    limiter.redis = Mock()
    limiter.redis.eval.side_effect = ConnectionError()
    with pytest.raises(RateUnavailable):
        limiter.check("t", "u")


def test_redis_multiplas_replicas_limite_atomico() -> None:
    url = os.getenv("LICITAI_TEST_REDIS")
    if not url:
        pytest.skip("Requer Redis descartável de testes")
    limits = ServiceLimits(per_user_minute=2, per_tenant_minute=3)
    tenant = str(uuid4())

    def attempt(_: int):
        try:
            RedisRateLimiter(limits, url).check(tenant, "user")
            return 1
        except LimitExceeded as exc:
            assert exc.code == "user_rate_limit"
            return 0

    with ThreadPoolExecutor(max_workers=8) as pool:
        assert sum(pool.map(attempt, range(16))) == 2
    replica = RedisRateLimiter(limits, url)
    replica.check(tenant, "another-user")
    with pytest.raises(LimitExceeded, match="tenant_rate_limit"):
        replica.check(tenant, "third")
    replica.check(str(uuid4()), "user")
