"""Gemini embedding generation with batching, error classification, and bounded backoff."""

from __future__ import annotations

import time

from google.genai import types

from app.config import settings
from app.services.gemini_client import GeminiConfigError, classify_gemini_error, get_gemini_client

BATCH_SIZE = 32
MAX_RETRIES = 3


class EmbeddingError(Exception):
    """Raised when embedding generation fails."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


def generate_embeddings(texts: list[str]) -> tuple[list[list[float]], str, int]:
    """Generate real embeddings via Gemini API in batches.

    Returns (vectors, model_name, dimensions).
    """
    if not texts:
        return [], settings.gemini_embedding_model, settings.gemini_embedding_dimensions

    try:
        client = get_gemini_client()
    except GeminiConfigError as exc:
        raise EmbeddingError(str(exc), status_code=503) from exc

    model = settings.gemini_embedding_model
    dimensions = settings.gemini_embedding_dimensions
    all_vectors: list[list[float]] = []

    for start in range(0, len(texts), BATCH_SIZE):
        batch = texts[start : start + BATCH_SIZE]
        last_safe_msg = "AI service encountered an unexpected error. Please try again."
        last_status = 502
        succeeded = False

        for attempt in range(1, MAX_RETRIES + 1):
            try:
                response = client.models.embed_content(
                    model=model,
                    contents=batch,
                    config=types.EmbedContentConfig(output_dimensionality=dimensions),
                )
                embeddings = response.embeddings or []
                if len(embeddings) != len(batch):
                    raise EmbeddingError(
                        "Embedding service returned an incomplete batch. Please try again.",
                        status_code=502,
                    )
                for emb in embeddings:
                    values = list(emb.values)
                    if len(values) != dimensions:
                        raise EmbeddingError(
                            "Embedding service returned unexpected vector dimensions.",
                            status_code=502,
                        )
                    all_vectors.append(values)
                succeeded = True
                break
            except EmbeddingError:
                raise
            except Exception as exc:
                safe_msg, should_retry, http_status = classify_gemini_error(exc)
                last_safe_msg = safe_msg
                last_status = http_status
                if not should_retry or attempt >= MAX_RETRIES:
                    break
                # Bounded exponential backoff: 1.0s, 2.0s
                time.sleep(min(2.0 ** (attempt - 1), 4.0))

        if not succeeded:
            raise EmbeddingError(last_safe_msg, status_code=last_status)

    return all_vectors, model, dimensions
