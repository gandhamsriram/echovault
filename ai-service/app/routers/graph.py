"""FastAPI router for Phase 7 Step 2 Knowledge Graph extraction."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, status

from app.services.graph_extractor import (
    GraphExtractionError,
    extract_graph_for_all_memories,
    extract_graph_for_memory,
)
from app.services.supabase_rest import SupabaseAccessError, UserScopedSupabaseClient

router = APIRouter(prefix="/api/v1/graph", tags=["knowledge-graph"])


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


@router.post("/extract/{memory_id}")
def extract_memory_graph(
    memory_id: str,
    authorization: str | None = Header(default=None),
) -> dict:
    user_jwt = _extract_bearer_token(authorization)
    try:
        with UserScopedSupabaseClient(user_jwt) as sb:
            user_id = sb.get_authenticated_user_id()
            return extract_graph_for_memory(sb=sb, user_id=user_id, memory_id=memory_id)
    except SupabaseAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except GraphExtractionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/extract-all")
def extract_all_graphs(
    authorization: str | None = Header(default=None),
) -> dict:
    user_jwt = _extract_bearer_token(authorization)
    try:
        with UserScopedSupabaseClient(user_jwt) as sb:
            user_id = sb.get_authenticated_user_id()
            return extract_graph_for_all_memories(sb=sb, user_id=user_id)
    except SupabaseAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except GraphExtractionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.get("/status/{memory_id}")
def get_graph_status(
    memory_id: str,
    authorization: str | None = Header(default=None),
) -> dict:
    user_jwt = _extract_bearer_token(authorization)
    try:
        with UserScopedSupabaseClient(user_jwt) as sb:
            user_id = sb.get_authenticated_user_id()
            memory = sb.fetch_memory(memory_id, user_id)
            counts = sb.get_memory_graph_status(memory_id, user_id)
            return {
                "memory_id": memory_id,
                "processing_status": memory.get("processing_status") or "pending",
                "extracted": counts["entity_memory_link_count"] > 0,
                **counts,
            }
    except SupabaseAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
