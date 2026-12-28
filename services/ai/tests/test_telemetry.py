from unittest.mock import Mock

from src.auth import AuthContext
from src.limits import InMemoryUsageStore, ServiceLimits
from src.operations import Generation, MemoryLedger, execute
from src.reader import InMemoryAnalysisStore, InMemoryChunkStore, ReaderAgent
from src.telemetry import capture_usage, provider_attempt, provider_response


def test_tokens_medidos_e_estimados() -> None:
    with capture_usage() as meter:
        provider_attempt()
        provider_response({}, {"usage": {"prompt_tokens": 12, "completion_tokens": 7}})
        provider_attempt()
        provider_response({"messages": [{"content": "texto de teste"}]}, {"choices": [{"message": "resposta"}]})
        provider_attempt()  # erro de rede: tentativa sem resposta
        assert (meter.calls, meter.responses, meter.measured) == (3, 2, 1)
        assert meter.inputs > 12 and meter.outputs > 7
    with capture_usage() as next_meter:
        assert next_meter.calls == 0


def test_reader_sem_documentos_nao_chama_provedor_nem_consumo() -> None:
    provider = Mock()
    reader = ReaderAgent(provider, InMemoryChunkStore(), InMemoryAnalysisStore())
    usage = InMemoryUsageStore(ServiceLimits(default_monthly_calls=1))
    ledger = MemoryLedger(usage)

    def generate():
        result = reader.analyze("tenant", "edital", "pergunta")
        return Generation(result.model_dump(mode="json"), result._consome_credito)

    auth = AuthContext("user", "tenant", "admin", token="teste")
    execute(ledger, auth, None, "reader", {}, "pergunta", generate)
    assert not provider.mock_calls
    assert not usage.rows
    execute(ledger, auth, None, "chat", {}, "pergunta", lambda: {"texto": "ok"})
    assert list(usage.rows.values())[0][0] == 1
