"""Telemetria por execução, sem conteúdo de usuário nem mudança de preço/cota técnica."""

from __future__ import annotations

import json
from collections.abc import Iterator, Mapping
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Any

from .limits import estimate_tokens


@dataclass
class ProviderUsage:
    calls: int = 0
    responses: int = 0
    measured: int = 0
    inputs: int = 0
    outputs: int = 0


_current: ContextVar[ProviderUsage | None] = ContextVar("hexa_provider_usage", default=None)


@contextmanager
def capture_usage() -> Iterator[ProviderUsage]:
    usage = ProviderUsage()
    token = _current.set(usage)
    try:
        yield usage
    finally:
        _current.reset(token)


def provider_attempt() -> None:
    usage = _current.get()
    if usage is not None:
        usage.calls += 1


def _nonnegative(value: Any) -> int | None:
    if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 10**12:
        return value
    return None


def provider_response(payload: Mapping[str, Any], result: Mapping[str, Any]) -> None:
    usage = _current.get()
    if usage is None:
        return
    usage.responses += 1
    raw = result.get("usage")
    if isinstance(raw, dict):
        inputs = _nonnegative(raw.get("prompt_tokens"))
        outputs = _nonnegative(raw.get("completion_tokens"))
        if inputs is not None and outputs is not None:
            usage.measured += 1
            usage.inputs += inputs
            usage.outputs += outputs
            return
    # Compatibilidade com respostas que retornam usageMetadata.
    raw = result.get("usageMetadata")
    if isinstance(raw, dict):
        inputs = _nonnegative(raw.get("promptTokenCount"))
        outputs = _nonnegative(raw.get("candidatesTokenCount"))
        thoughts = _nonnegative(raw.get("thoughtsTokenCount")) or 0
        if inputs is not None and outputs is not None:
            usage.measured += 1
            usage.inputs += inputs
            usage.outputs += outputs + thoughts
            return
    # Só escreve a contagem aproximada, nunca o texto ou os metadados brutos.
    usage.inputs += estimate_tokens(json.dumps(payload.get("messages", []), ensure_ascii=False, default=str))
    usage.outputs += estimate_tokens(json.dumps(result.get("choices", []), ensure_ascii=False, default=str))
