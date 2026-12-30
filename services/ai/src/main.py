"""FastAPI entry point for Reader/RAG and Hexa's read-only assistant."""

from __future__ import annotations

import asyncio
import json
import logging
import os
from collections.abc import AsyncIterator, Callable, Iterator
from contextlib import asynccontextmanager, suppress
from dataclasses import dataclass
from typing import Annotated, Any
from uuid import UUID

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse, StreamingResponse
from psycopg import Error as DatabaseError
from pydantic import BaseModel

from .ana import AnaService, AnaSession, ConversationUnavailable, InMemoryConversationStore, InMemoryToolCallAuditor
from .auth import AuthContext, AuthDependency
from .core_client import CoreClient
from .dependencies import check_dependencies
from .ingestion import chunk_pages, embed_chunks, extract_pdf_pages
from .limits import InMemoryUsageStore, LimitExceeded, RateLimiter, ServiceLimits
from .models import AnaChatRequest, ReaderAnalyzeRequest, ReaderResult
from .operations import Conflict, Generation, Ledger, MemoryLedger, execute
from .postgres import (
    PostgresAnalysisStore,
    PostgresChunkStore,
    PostgresConversationStore,
    PostgresToolCallAuditor,
)
from .providers import LLMProviderError, build_embedding_provider, build_llm_provider
from .rate import RateUnavailable, RedisRateLimiter
from .reader import InMemoryAnalysisStore, InMemoryChunkStore, ReaderAgent
from .usage import PostgresUsageStore


def validate_runtime_environment() -> None:
    if os.getenv("NODE_ENV") != "production":
        return
    required = ["DATABASE_URL", "REDIS_URL", "LLM_PROVIDER", "EMBEDDING_PROVIDER"]
    missing = [name for name in required if not os.getenv(name)]
    if missing:
        raise RuntimeError(f"Variáveis obrigatórias ausentes no AI: {', '.join(missing)}")


validate_runtime_environment()


@dataclass(frozen=True)
class ServiceHealth:
    service: str
    status: str = "ok"


def health() -> ServiceHealth:
    return ServiceHealth(service="ai")


limits = ServiceLimits.from_env()
redis_url = os.getenv("REDIS_URL")
rate_limiter = RedisRateLimiter(limits, redis_url) if redis_url else RateLimiter(limits)
database_url = os.getenv("DATABASE_URL")
chunks = PostgresChunkStore(database_url) if database_url else InMemoryChunkStore()
analyses = PostgresAnalysisStore(database_url) if database_url else InMemoryAnalysisStore()
llm_provider = build_llm_provider(
    os.getenv("LLM_PROVIDER", "fake"),
    model=os.getenv("LLM_MODEL", "gemini-3.1-pro-preview"),
)
reader = ReaderAgent(llm_provider, chunks, analyses)
embedding_provider = build_embedding_provider(
    os.getenv("EMBEDDING_PROVIDER", "deterministic"),
    model=os.getenv("EMBEDDING_MODEL", "text-embedding-3-small"),
)
history = PostgresConversationStore(database_url) if database_url else InMemoryConversationStore()
auditor = PostgresToolCallAuditor(database_url) if database_url else InMemoryToolCallAuditor()
ana = AnaService(analyses, history, auditor, llm_provider, CoreClient.from_env())
ledger: Ledger = PostgresUsageStore(database_url, limits) if database_url else MemoryLedger(InMemoryUsageStore(limits))
OperationKey = Annotated[UUID | None, Header(alias="Idempotency-Key")]


async def cleanup_loop(store: PostgresUsageStore) -> None:
    while True:
        try:
            await asyncio.to_thread(store.cleanup_expired)
        except DatabaseError:
            logging.getLogger(__name__).warning("hexa_cleanup_unavailable")
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    if isinstance(ledger, PostgresUsageStore):
        await asyncio.to_thread(ledger.check_schema)
        task = asyncio.create_task(cleanup_loop(ledger))
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
    else:
        yield


app = FastAPI(title="LicitAI Pro AI", version="0.3.2", lifespan=lifespan)


@app.get("/health")
def health_route() -> ServiceHealth:
    return health()


@app.get("/ready")
async def ready_route() -> JSONResponse:
    result = await check_dependencies()
    return JSONResponse(result | {"service": "ai"}, status_code=200 if result["ready"] else 503)


@app.post("/reader/ingest")
async def reader_ingest(
    auth: AuthDependency,
    file: Annotated[UploadFile, File(...)],
    edital_id: Annotated[str, Form(...)],
    ocr_enabled: Annotated[bool, Form()] = False,
) -> dict[str, int | bool]:
    _uuid(edital_id, "edital_id")
    _guard_rate(auth.tenant_id, auth.user_id)
    if ocr_enabled and os.getenv("ENABLE_OCR", "false").lower() != "true":
        raise HTTPException(status_code=422, detail="ocr_not_configured")
    if file.content_type not in {"application/pdf", "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="envie um PDF")
    content = await file.read(limits.max_pdf_bytes + 1)
    if len(content) > limits.max_pdf_bytes:
        raise HTTPException(status_code=413, detail="pdf_too_large")
    try:
        pages = await asyncio.wait_for(
            asyncio.to_thread(extract_pdf_pages, content), timeout=limits.reader_timeout_seconds
        )
    except TimeoutError as error:
        raise HTTPException(status_code=504, detail="reader_timeout") from error
    if len(pages) > limits.max_pdf_pages:
        raise HTTPException(status_code=413, detail="pdf_too_many_pages")
    if not pages and ocr_enabled:
        raise HTTPException(status_code=422, detail="OCR ainda depende de worker configurado")
    raw_chunks = chunk_pages(pages, auth.tenant_id, edital_id)
    embedded = embed_chunks(raw_chunks, embedding_provider)
    chunks.save(embedded)
    return {"paginas": len(pages), "chunks": len(embedded), "ocr_solicitado": ocr_enabled}


def _metered(
    auth: AuthContext,
    key: UUID | None,
    route: str,
    payload: dict[str, Any],
    prompt: str,
    generate: Callable[[], dict[str, Any] | Generation],
) -> dict[str, Any]:
    _guard_rate(auth.tenant_id, auth.user_id)
    try:
        return execute(ledger, auth, key, route, payload, prompt, generate)
    except LimitExceeded as error:
        status = 403 if error.code == "plan_ai_unavailable" else 429
        raise HTTPException(status_code=status, detail=error.code) from error
    except Conflict as error:
        headers = {"Retry-After": "3"} if str(error) == "operation_in_progress" else None
        raise HTTPException(status_code=409, detail=str(error), headers=headers) from error
    except ConversationUnavailable as error:
        raise HTTPException(status_code=404, detail="conversation_not_found") from error
    except DatabaseError as error:
        raise HTTPException(status_code=503, detail="usage_unavailable") from error
    except (LLMProviderError, TimeoutError, ValueError) as error:
        raise HTTPException(status_code=503, detail="llm_unavailable") from error


@app.post("/reader/analyze")
def reader_analyze(request: ReaderAnalyzeRequest, auth: AuthDependency, key: OperationKey = None) -> ReaderResult:
    _uuid(request.edital_id, "edital_id")

    def generate() -> Generation:
        result = reader.analyze(auth.tenant_id, request.edital_id, request.pergunta)
        return Generation(result.model_dump(mode="json"), charge=result.consome_credito)

    result = _metered(auth, key, "reader", request.model_dump(), request.pergunta, generate)
    return ReaderResult.model_validate(result)


@app.post("/ana/chat/stream")
def ana_chat_stream(request: AnaChatRequest, auth: AuthDependency, key: OperationKey = None) -> StreamingResponse:
    conversation_id = str(_uuid(request.conversa_id, "conversa_id")) if request.conversa_id is not None else None

    def generate() -> dict[str, Any]:
        session = AnaSession(role=auth.role, token=auth.token, acting_as=auth.acting_as, page=request.pagina)
        response = ana.chat(auth.tenant_id, auth.user_id, conversation_id, request.mensagem, session)
        return response.model_dump(mode="json")

    result = _metered(auth, key, "chat", request.model_dump(), request.mensagem, generate)

    # Replays criptografados podem sobreviver à exclusão do histórico. Nunca devolver
    # uma resposta de uma conversa apagada, mesmo com a chave e a sessão originais.
    try:
        if not ana.history.is_active(auth.tenant_id, auth.user_id, result["conversa_id"]):
            raise HTTPException(status_code=404, detail="conversation_not_found")
    except DatabaseError as error:
        raise HTTPException(status_code=503, detail="usage_unavailable") from error

    def stream() -> Iterator[str]:
        yield f"data: {json.dumps(result, ensure_ascii=False)}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(stream(), media_type="text/event-stream")


@app.post("/ana/diagnostico")
def ana_diagnostico(auth: AuthDependency, key: OperationKey = None) -> dict[str, str]:
    def generate() -> dict[str, str]:
        session = AnaSession(role=auth.role, token=auth.token, acting_as=auth.acting_as)
        texto = ana.diagnostico(session)
        if texto is None:
            raise HTTPException(status_code=409, detail="perfil_nao_respondido")
        return {"texto": texto}

    return _metered(auth, key, "diagnostico", {}, "diagnostico", generate)


class AnaliseEditalBody(BaseModel):
    edital_id: UUID


@app.post("/ana/analise-edital")
def ana_analise_edital(body: AnaliseEditalBody, auth: AuthDependency, key: OperationKey = None) -> dict[str, str]:
    def generate() -> dict[str, str]:
        session = AnaSession(role=auth.role, token=auth.token, acting_as=auth.acting_as)
        texto = ana.analise_edital(session, str(body.edital_id))
        if texto is None:
            raise HTTPException(status_code=404, detail="edital_nao_encontrado")
        return {"texto": texto}

    return _metered(auth, key, "analise_edital", body.model_dump(mode="json"), "analise_edital", generate)


def _guard_rate(tenant_id: str, user_id: str) -> None:
    try:
        rate_limiter.check(tenant_id, user_id)
    except LimitExceeded as error:
        raise HTTPException(status_code=429, detail=error.code, headers={"Retry-After": "60"}) from error
    except RateUnavailable as error:
        raise HTTPException(status_code=503, detail="rate_limit_unavailable") from error


def _uuid(value: str, field: str) -> UUID:
    try:
        return UUID(value)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=f"{field} inválido") from error


if __name__ == "__main__":
    print(health())
