"""Vertex AI: token da conta de serviço, endereço e modelo certos, e embeddings no tamanho do banco."""

from __future__ import annotations

import io
import json
import urllib.parse
from collections.abc import Mapping
from typing import Any

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from src import vertex
from src.providers import LLMProviderError, build_embedding_provider, build_llm_provider

CHAVE = rsa.generate_private_key(public_exponent=65537, key_size=2048)
CHAVE_PEM = CHAVE.private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
).decode()
CONTA = {
    "type": "service_account",
    "client_email": "licitai-ia@projeto-teste.iam.gserviceaccount.com",
    "private_key": CHAVE_PEM,
    "token_uri": "https://oauth2.googleapis.com/token",
}


class RespostaFalsa(io.BytesIO):
    def __enter__(self) -> RespostaFalsa:
        return self

    def __exit__(self, *args: object) -> None:
        self.close()


@pytest.fixture
def ambiente(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, Any]]:
    monkeypatch.setenv("VERTEX_CREDENTIALS_JSON", json.dumps(CONTA))
    monkeypatch.setenv("VERTEX_PROJECT_ID", "projeto-teste")
    monkeypatch.delenv("VERTEX_LOCATION", raising=False)
    monkeypatch.delenv("VERTEX_EMBEDDING_LOCATION", raising=False)
    pedidos_de_token: list[dict[str, Any]] = []

    def urlopen(pedido: Any, timeout: float = 0) -> RespostaFalsa:
        corpo = urllib.parse.parse_qs(pedido.data.decode())
        afirmacao = corpo["assertion"][0]
        pedidos_de_token.append(
            {
                "url": pedido.full_url,
                "grant": corpo["grant_type"][0],
                "claims": jwt.decode(
                    afirmacao,
                    CHAVE.public_key(),
                    algorithms=["RS256"],
                    audience="https://oauth2.googleapis.com/token",
                    options={"verify_exp": False, "verify_iat": False},
                ),
            }
        )
        return RespostaFalsa(
            json.dumps({"access_token": f"token-{len(pedidos_de_token)}", "expires_in": 3600}).encode()
        )

    monkeypatch.setattr(vertex.urllib.request, "urlopen", urlopen)
    return pedidos_de_token


def test_conversa_vai_para_a_vertex_com_token_da_conta_de_servico(
    ambiente: list[dict[str, Any]], monkeypatch: pytest.MonkeyPatch
) -> None:
    enviados: list[tuple[str, str, Mapping[str, Any]]] = []

    def post(url: str, api_key: str, payload: Mapping[str, Any], timeout: float) -> dict[str, Any]:
        enviados.append((url, api_key, payload))
        return {"choices": [{"message": {"role": "assistant", "content": "ok"}}]}

    monkeypatch.setattr("src.providers._post_json", post)
    provider = build_llm_provider("vertex", model="gemini-3.8-flash")
    assert provider.name == "vertex" and provider.model == "google/gemini-3.8-flash"
    complete_chat = provider.complete_chat
    assert complete_chat(system="s", messages=[{"role": "user", "content": "oi"}]) == "ok"
    assert complete_chat(system="s", messages=[{"role": "user", "content": "de novo"}]) == "ok"

    url, token, payload = enviados[0]
    assert url == (
        "https://aiplatform.googleapis.com/v1/projects/projeto-teste/locations/global/endpoints/openapi/chat/completions"
    )
    assert token == "token-1" and payload["model"] == "google/gemini-3.8-flash"
    assert enviados[1][1] == "token-1", "o token é reaproveitado enquanto vale"
    assert len(ambiente) == 1
    assert ambiente[0]["grant"] == "urn:ietf:params:oauth:grant-type:jwt-bearer"
    assert ambiente[0]["claims"]["iss"] == CONTA["client_email"]
    assert ambiente[0]["claims"]["scope"] == "https://www.googleapis.com/auth/cloud-platform"


def test_token_e_renovado_perto_de_vencer(ambiente: list[dict[str, Any]], monkeypatch: pytest.MonkeyPatch) -> None:
    credencial = vertex.CredencialVertex.do_ambiente()
    agora = [1_000_000.0]
    monkeypatch.setattr(vertex.time, "time", lambda: agora[0])
    assert credencial.token() == "token-1"
    agora[0] += 3600 - vertex.FOLGA_SEGUNDOS + 1
    assert credencial.token() == "token-2"


def test_regiao_propria_usa_o_endereco_regional(
    ambiente: list[dict[str, Any]], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("VERTEX_LOCATION", "us-central1")
    provider = build_llm_provider("vertex", model="google/gemini-2.5-flash")
    assert provider.model == "google/gemini-2.5-flash"
    assert provider.base_url == (
        "https://us-central1-aiplatform.googleapis.com/v1/projects/projeto-teste/locations/us-central1/endpoints/openapi"
    )


def test_embeddings_pela_vertex(ambiente: list[dict[str, Any]], monkeypatch: pytest.MonkeyPatch) -> None:
    enviados: list[tuple[str, Mapping[str, Any]]] = []

    def post(url: str, api_key: str, payload: Mapping[str, Any], timeout: float) -> dict[str, Any]:
        enviados.append((url, payload))
        return {"predictions": [{"embeddings": {"values": [0.5] * 1024}}]}

    monkeypatch.setattr(vertex, "_post_json", post)
    provider = build_embedding_provider("vertex", model="gemini-embedding-001")
    vetores = provider.embed(["trecho um", "trecho dois"])
    assert len(vetores) == 2 and len(vetores[0]) == 1024
    url, payload = enviados[0]
    assert url == (
        "https://us-central1-aiplatform.googleapis.com/v1/projects/projeto-teste/locations/us-central1"
        "/publishers/google/models/gemini-embedding-001:predict"
    )
    assert payload["parameters"]["outputDimensionality"] == 1024
    assert payload["instances"] == [{"content": "trecho um"}]


def test_embedding_com_tamanho_errado_falha(ambiente: list[dict[str, Any]], monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(vertex, "_post_json", lambda *args: {"predictions": [{"embeddings": {"values": [0.1] * 768}}]})
    with pytest.raises(LLMProviderError, match="embedding_provider_invalid_dimension"):
        build_embedding_provider("vertex").embed(["x"])


def test_configuracao_faltando(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("VERTEX_CREDENTIALS_JSON", raising=False)
    monkeypatch.delenv("GOOGLE_APPLICATION_CREDENTIALS", raising=False)
    monkeypatch.setenv("VERTEX_PROJECT_ID", "projeto-teste")
    with pytest.raises(RuntimeError, match="VERTEX_CREDENTIALS_JSON é obrigatório"):
        build_llm_provider("vertex")
    monkeypatch.setenv("VERTEX_CREDENTIALS_JSON", "{não é json")
    with pytest.raises(RuntimeError, match="não é um JSON válido"):
        build_llm_provider("vertex")
    monkeypatch.setenv("VERTEX_CREDENTIALS_JSON", json.dumps({"client_email": "x"}))
    with pytest.raises(RuntimeError, match="client_email e private_key"):
        build_llm_provider("vertex")
    monkeypatch.setenv("VERTEX_CREDENTIALS_JSON", json.dumps(CONTA))
    monkeypatch.delenv("VERTEX_PROJECT_ID")
    monkeypatch.delenv("GOOGLE_CLOUD_PROJECT", raising=False)
    with pytest.raises(RuntimeError, match="VERTEX_PROJECT_ID é obrigatório"):
        build_llm_provider("vertex")


def test_erro_do_google_no_token_vira_erro_seguro(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import urllib.error

    monkeypatch.setenv("VERTEX_CREDENTIALS_JSON", json.dumps(CONTA))

    def urlopen(pedido: Any, timeout: float = 0) -> RespostaFalsa:
        raise urllib.error.HTTPError(pedido.full_url, 401, "invalid_grant", {}, None)  # type: ignore[arg-type]

    monkeypatch.setattr(vertex.urllib.request, "urlopen", urlopen)
    with pytest.raises(LLMProviderError) as erro:
        vertex.CredencialVertex.do_ambiente().token()
    assert str(erro.value) == "vertex_token_http_401"
    assert CHAVE_PEM not in str(erro.value)
