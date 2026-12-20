"""Gemini pela Vertex AI (Agent Platform), cobrado na conta do Google Cloud.

A API do Gemini do AI Studio exige crédito pré-pago. A Vertex AI usa a conta de faturamento do
Google Cloud (pós-paga) e autentica com uma conta de serviço: aqui o serviço troca a credencial
da conta de serviço por um token de acesso de 1 hora, renovado sozinho antes de vencer.

Configuração (só no licite-ai):
- LLM_PROVIDER=vertex e, para a busca nos editais, EMBEDDING_PROVIDER=vertex;
- VERTEX_PROJECT_ID: ID do projeto do Google Cloud;
- VERTEX_CREDENTIALS_JSON: conteúdo do arquivo .json da conta de serviço (papel "Usuário da
  Vertex AI"), ou GOOGLE_APPLICATION_CREDENTIALS com o caminho desse arquivo;
- VERTEX_LOCATION (padrão "global", onde ficam os modelos Gemini mais novos) e
  VERTEX_EMBEDDING_LOCATION (padrão "us-central1").
"""

from __future__ import annotations

import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Mapping, Sequence
from typing import Any

import jwt

from .providers import LLMProviderError, OpenAICompatibleProvider, _post_json

ESCOPO = "https://www.googleapis.com/auth/cloud-platform"
TOKEN_URI_PADRAO = "https://oauth2.googleapis.com/token"
# Renova o token com essa folga antes de vencer, para nenhum pedido sair com token expirado.
FOLGA_SEGUNDOS = 300


class CredencialVertex:
    """Conta de serviço do Google Cloud que gera tokens de acesso para a Vertex AI."""

    def __init__(self, conta: Mapping[str, Any], *, timeout_seconds: float = 30.0) -> None:
        email = conta.get("client_email")
        chave = conta.get("private_key")
        if not isinstance(email, str) or not isinstance(chave, str) or not email or not chave:
            raise RuntimeError("VERTEX_CREDENTIALS_JSON inválido: precisa de client_email e private_key")
        self.email = email
        self._chave_privada = chave
        self._token_uri = str(conta.get("token_uri") or TOKEN_URI_PADRAO)
        self._timeout = timeout_seconds
        self._token: str | None = None
        self._vence_em = 0.0
        self._trava = threading.Lock()

    @classmethod
    def do_ambiente(cls) -> CredencialVertex:
        bruto = os.getenv("VERTEX_CREDENTIALS_JSON", "").strip()
        caminho = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
        if not bruto and caminho:
            try:
                with open(caminho, encoding="utf-8") as arquivo:
                    bruto = arquivo.read()
            except OSError as error:
                raise RuntimeError("GOOGLE_APPLICATION_CREDENTIALS aponta para um arquivo que não abre") from error
        if not bruto:
            raise RuntimeError("VERTEX_CREDENTIALS_JSON é obrigatório para LLM_PROVIDER=vertex")
        try:
            conta = json.loads(bruto)
        except json.JSONDecodeError as error:
            raise RuntimeError("VERTEX_CREDENTIALS_JSON não é um JSON válido") from error
        if not isinstance(conta, dict):
            raise RuntimeError("VERTEX_CREDENTIALS_JSON não é um JSON válido")
        return cls(conta)

    def token(self) -> str:
        with self._trava:
            if self._token and time.time() < self._vence_em - FOLGA_SEGUNDOS:
                return self._token
            agora = int(time.time())
            afirmacao = jwt.encode(
                {"iss": self.email, "scope": ESCOPO, "aud": self._token_uri, "iat": agora, "exp": agora + 3600},
                self._chave_privada,
                algorithm="RS256",
            )
            corpo = urllib.parse.urlencode(
                {"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": afirmacao}
            ).encode()
            pedido = urllib.request.Request(
                self._token_uri,
                data=corpo,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(pedido, timeout=self._timeout) as resposta:
                    dados = json.loads(resposta.read())
            except urllib.error.HTTPError as error:
                raise LLMProviderError(f"vertex_token_http_{error.code}") from error
            except (OSError, TimeoutError, json.JSONDecodeError) as error:
                raise LLMProviderError("vertex_token_unavailable") from error
            token = dados.get("access_token") if isinstance(dados, dict) else None
            if not isinstance(token, str) or not token:
                raise LLMProviderError("vertex_token_invalid_response")
            self._token = token
            self._vence_em = time.time() + float(dados.get("expires_in") or 3600)
            return token


def _host(local: str) -> str:
    return "aiplatform.googleapis.com" if local == "global" else f"{local}-aiplatform.googleapis.com"


def _projeto() -> str:
    projeto = os.getenv("VERTEX_PROJECT_ID", "").strip() or os.getenv("GOOGLE_CLOUD_PROJECT", "").strip()
    if not projeto:
        raise RuntimeError("VERTEX_PROJECT_ID é obrigatório para usar a Vertex AI")
    return projeto


def _timeout() -> float:
    try:
        return float(os.getenv("LLM_TIMEOUT_SECONDS", "60"))
    except ValueError as error:
        raise RuntimeError("LLM_TIMEOUT_SECONDS inválido") from error


class VertexProvider(OpenAICompatibleProvider):
    """Mesmo formato de conversa (Chat Completions) do Gemini, pelo endpoint da Vertex AI."""

    def __init__(self, *, credencial: CredencialVertex, model: str, base_url: str, timeout_seconds: float) -> None:
        self._credencial = credencial
        super().__init__(
            model=model,
            api_key="",
            base_url=base_url,
            provider_name="vertex",
            timeout_seconds=timeout_seconds,
        )

    @property
    def api_key(self) -> str:
        return self._credencial.token()

    @api_key.setter
    def api_key(self, _valor: str) -> None:
        # O token vem sempre da conta de serviço; o valor recebido no construtor é ignorado.
        return None


def build_vertex_llm_provider(model: str | None = None) -> VertexProvider:
    local = os.getenv("VERTEX_LOCATION", "global").strip() or "global"
    modelo = model or os.getenv("LLM_MODEL") or "gemini-2.5-flash"
    if "/" not in modelo:
        modelo = f"google/{modelo}"
    base = f"https://{_host(local)}/v1/projects/{_projeto()}/locations/{local}/endpoints/openapi"
    return VertexProvider(
        credencial=CredencialVertex.do_ambiente(),
        model=modelo,
        base_url=base,
        timeout_seconds=_timeout(),
    )


class VertexEmbeddingProvider:
    """Embeddings pela Vertex AI (método predict), com o mesmo tamanho de vetor do banco."""

    dimension = 1024

    def __init__(self, *, credencial: CredencialVertex, model: str, base_url: str, timeout_seconds: float) -> None:
        self._credencial = credencial
        self.model = model
        self._url = f"{base_url.rstrip('/')}/publishers/google/models/{model}:predict"
        self.timeout_seconds = timeout_seconds

    def embed(self, texts: Sequence[str]) -> list[list[float]]:
        vetores: list[list[float]] = []
        # O gemini-embedding-001 na Vertex aceita um texto por pedido.
        for texto in texts:
            resultado = _post_json(
                self._url,
                self._credencial.token(),
                {
                    "instances": [{"content": texto}],
                    "parameters": {"outputDimensionality": self.dimension, "autoTruncate": True},
                },
                self.timeout_seconds,
            )
            try:
                valores = resultado["predictions"][0]["embeddings"]["values"]
            except (KeyError, IndexError, TypeError) as error:
                raise LLMProviderError("embedding_provider_invalid_response") from error
            if not isinstance(valores, list) or len(valores) != self.dimension:
                raise LLMProviderError("embedding_provider_invalid_dimension")
            vetores.append([float(valor) for valor in valores])
        return vetores


def build_vertex_embedding_provider(model: str | None = None) -> VertexEmbeddingProvider:
    local = os.getenv("VERTEX_EMBEDDING_LOCATION", "us-central1").strip() or "us-central1"
    modelo = (model or os.getenv("EMBEDDING_MODEL") or "gemini-embedding-001").removeprefix("google/")
    base = f"https://{_host(local)}/v1/projects/{_projeto()}/locations/{local}"
    return VertexEmbeddingProvider(
        credencial=CredencialVertex.do_ambiente(),
        model=modelo,
        base_url=base,
        timeout_seconds=_timeout(),
    )
