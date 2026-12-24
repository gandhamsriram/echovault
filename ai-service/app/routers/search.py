"""FastAPI router for Phase 6 semantic search and grounded RAG Q&A."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, status
from pydantic import BaseModel, Field

from app.services.rag import RagError, discover_relevant_documents, run_rag_answer, run_semantic_search
from app.services.supabase_rest import SupabaseAccessError, UserScopedSupabaseClient

router = APIRouter(prefix="/api/v1", tags=["search-rag"])


class HistoryTurn(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., min_length=1, max_length=4000)


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=1000)
    top_k: int = Field(default=6, ge=1, le=20)
    similarity_threshold: float = Field(default=0.35, ge=0.0, le=1.0)
    file_type: str | None = Field(default=None, max_length=32)
    memory_id: str | None = Field(default=None, max_length=64)
    date_from: str | None = Field(default=None, max_length=64)


class RagAskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    history: list[HistoryTurn] = Field(default_factory=list, max_length=12)
    top_k: int = Field(default=6, ge=1, le=12)
    similarity_threshold: float = Field(default=0.35, ge=0.0, le=1.0)
    file_type: str | None = Field(default=None, max_length=32)
    memory_id: str | None = Field(default=None, max_length=64)
    date_from: str | None = Field(default=None, max_length=64)


def _extract_bearer_token(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer authentication token.",
        )
    token = authorization[7:].strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Empty authentication token.",
        )
    return token


@router.post("/search")
async def semantic_search(
    body: SearchRequest,
    authorization: str | None = Header(default=None),
) -> dict:
    user_jwt = _extract_bearer_token(authorization)
    try:
        sb = UserScopedSupabaseClient(user_jwt)
        sb.get_authenticated_user_id()
        results = run_semantic_search(
            sb=sb,
            query=body.query,
            top_k=body.top_k,
            similarity_threshold=body.similarity_threshold,
            file_type=body.file_type or None,
            memory_id=body.memory_id or None,
            date_from=body.date_from or None,
        )
        return {"query": body.query, "count": len(results), "results": results}
    except SupabaseAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except RagError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


class DiscoverRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    top_k: int = Field(default=12, ge=1, le=20)
    similarity_threshold: float = Field(default=0.28, ge=0.0, le=1.0)


@router.post("/rag/discover")
async def rag_discover(
    body: DiscoverRequest,
    authorization: str | None = Header(default=None),
) -> dict:
    user_jwt = _extract_bearer_token(authorization)
    try:
        sb = UserScopedSupabaseClient(user_jwt)
        sb.get_authenticated_user_id()
        docs = discover_relevant_documents(
            sb=sb,
            question=body.question,
            top_k=body.top_k,
            similarity_threshold=body.similarity_threshold,
        )
        return {"question": body.question, "count": len(docs), "documents": docs}
    except SupabaseAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except RagError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/rag/ask")
async def rag_ask(
    body: RagAskRequest,
    authorization: str | None = Header(default=None),
) -> dict:
    user_jwt = _extract_bearer_token(authorization)
    try:
        sb = UserScopedSupabaseClient(user_jwt)
        sb.get_authenticated_user_id()
        return run_rag_answer(
            sb=sb,
            question=body.question,
            history=[t.model_dump() for t in body.history],
            top_k=body.top_k,
            similarity_threshold=body.similarity_threshold,
            file_type=body.file_type or None,
            memory_id=body.memory_id or None,
            date_from=body.date_from or None,
        )
    except SupabaseAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except RagError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
