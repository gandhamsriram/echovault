"""FastAPI router for document content extraction, chunking, and embedding generation."""

from __future__ import annotations

import os

from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.services.chunker import chunk_sections
from app.services.embeddings import EmbeddingError, generate_embeddings
from app.services.extractor import ExtractionError, convert_office_to_pdf, extract_document_sections
from app.services.supabase_rest import SupabaseAccessError, UserScopedSupabaseClient

router = APIRouter(prefix="/api/v1/memories", tags=["processing"])


class ProcessMemoryRequest(BaseModel):
    force_retry: bool = Field(default=False, description="Allow reprocessing a completed or failed memory.")


class ProcessMemoryResponse(BaseModel):
    memory_id: str
    status: str
    message: str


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


def _run_processing_pipeline(
    memory_id: str,
    user_id: str,
    user_jwt: str,
) -> None:
    sb = UserScopedSupabaseClient(user_jwt)
    try:
        memory = sb.fetch_memory(memory_id, user_id)
        storage_path = memory.get("storage_path")
        file_name = memory.get("file_name") or memory.get("title") or "document"
        mime_type = memory.get("mime_type")

        if not storage_path:
            raise ExtractionError("Memory has no associated storage file to process.")

        sb.update_memory_status(memory_id, user_id, "processing", error_message=None)

        # 1. Download file securely under user's JWT
        raw_bytes = sb.download_storage_object(storage_path)

        # 2. Extract structured sections (pages, slides, sheets, OCR)
        sections = extract_document_sections(raw_bytes, file_name=file_name, mime_type=mime_type)

        # 3. Normalize text & split into overlapping metadata-preserving chunks
        chunks = chunk_sections(sections, file_name=file_name)
        if not chunks:
            raise ExtractionError("Document produced zero readable text chunks.")

        # 4. Generate real Gemini embeddings in batches
        vectors, model_name, dimensions = generate_embeddings([c.content for c in chunks])

        # 5. Store chunks & embeddings in public.memory_chunks (RLS-enforced)
        rows = [
            {
                "memory_id": memory_id,
                "user_id": user_id,
                "chunk_index": chunk.chunk_index,
                "file_name": chunk.file_name,
                "location_ref": chunk.location_ref,
                "content": chunk.content,
                "embedding": f"[{','.join(f'{v:.8f}' for v in vector)}]",
                "embedding_model": model_name,
                "embedding_dimensions": dimensions,
            }
            for chunk, vector in zip(chunks, vectors, strict=True)
        ]

        sb.replace_memory_chunks(memory_id, user_id, rows)
        sb.update_memory_status(
            memory_id,
            user_id,
            "completed",
            error_message=None,
            chunk_count=len(rows),
        )
        sb.log_activity(
            user_id,
            "Processed file",
            f"{file_name} ({len(rows)} chunks indexed)",
        )
    except (ExtractionError, EmbeddingError, SupabaseAccessError) as exc:
        try:
            sb.update_memory_status(memory_id, user_id, "failed", error_message=str(exc)[:500])
        except Exception:
            pass
    except Exception as exc:
        try:
            sb.update_memory_status(
                memory_id,
                user_id,
                "failed",
                error_message=f"Unexpected processing error: {str(exc)[:400]}",
            )
        except Exception:
            pass


@router.post(
    "/{memory_id}/process",
    response_model=ProcessMemoryResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def process_memory(
    memory_id: str,
    background_tasks: BackgroundTasks,
    body: ProcessMemoryRequest | None = None,
    authorization: str | None = Header(default=None),
) -> ProcessMemoryResponse:
    """Validate ownership and queue extraction + chunking + embedding generation."""
    user_jwt = _extract_bearer_token(authorization)
    force_retry = body.force_retry if body else False

    try:
        sb = UserScopedSupabaseClient(user_jwt)
        user_id = sb.get_authenticated_user_id()
        memory = sb.fetch_memory(memory_id, user_id)
    except SupabaseAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    current_status = memory.get("processing_status") or "pending"
    if current_status == "processing":
        return ProcessMemoryResponse(
            memory_id=memory_id,
            status="processing",
            message="Document is already being processed.",
        )

    if current_status == "completed" and not force_retry:
        return ProcessMemoryResponse(
            memory_id=memory_id,
            status="completed",
            message="Document is already processed.",
        )

    try:
        sb.update_memory_status(memory_id, user_id, "processing", error_message=None)
    except SupabaseAccessError as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc

    # On Vercel Serverless Functions (VERCEL=1), background tasks are frozen after response.
    # Execute synchronously inside the request lifecycle so processing completes reliably.
    if os.getenv("VERCEL") == "1":
        _run_processing_pipeline(memory_id, user_id, user_jwt)
        refreshed = sb.fetch_memory(memory_id, user_id)
        final_status = refreshed.get("processing_status") or "completed"
        return ProcessMemoryResponse(
            memory_id=memory_id,
            status=final_status,
            message=refreshed.get("processing_error") or "Processing finished.",
        )

    background_tasks.add_task(_run_processing_pipeline, memory_id, user_id, user_jwt)

    return ProcessMemoryResponse(
        memory_id=memory_id,
        status="processing",
        message="Processing started.",
    )


@router.get("/{memory_id}/preview-pdf")
async def preview_memory_as_pdf(
    memory_id: str,
    authorization: str | None = Header(default=None),
) -> Response:
    """Convert an owned presentation/document (.pptx/.ppt/.odp/.docx/.doc) to PDF for visual preview."""
    user_jwt = _extract_bearer_token(authorization)

    try:
        sb = UserScopedSupabaseClient(user_jwt)
        user_id = sb.get_authenticated_user_id()
        memory = sb.fetch_memory(memory_id, user_id)
        storage_path = memory.get("storage_path")
        file_name = memory.get("file_name") or memory.get("title") or "presentation.pptx"
        if not storage_path:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No storage file attached.")
        raw_bytes = sb.download_storage_object(storage_path)
    except SupabaseAccessError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    try:
        pdf_bytes = convert_office_to_pdf(raw_bytes, file_name=file_name)
    except ExtractionError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Cache-Control": "private, max-age=120",
            "Content-Disposition": f'inline; filename="preview.pdf"',
        },
    )
