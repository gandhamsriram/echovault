"""Reusable Google Gen AI (Gemini) client helper and safe error classification."""

from __future__ import annotations

from google import genai
from google.genai import types

from app.config import settings

GEMINI_REQUEST_TIMEOUT_MS = 25_000


class GeminiConfigError(Exception):
    """Raised when GEMINI_API_KEY is missing or server-side Gemini config is invalid."""


def classify_gemini_error(exc: Exception) -> tuple[str, bool, int]:
    """Map raw Gemini SDK exceptions to (safe_user_message, should_retry, http_status).

    Never includes raw SDK payloads, API keys, stack traces, or internal config.
    """
    if isinstance(exc, GeminiConfigError):
        return (str(exc), False, 503)

    raw = f"{type(exc).__name__} {exc}".lower()

    # Authentication / invalid API key — fail fast, never retry
    if any(
        token in raw
        for token in (
            "api_key_invalid",
            "api key not valid",
            "invalid api key",
            "unauthenticated",
            "permission_denied",
            "401",
            "403",
        )
    ):
        return (
            "AI service authentication failed. Please check server API key configuration.",
            False,
            502,
        )

    # Bad / invalid request — fail fast, never retry
    if any(token in raw for token in ("invalid_argument", "400", "bad request", "malformed")):
        return (
            "The AI service could not process this request. Please try again with shorter or different text.",
            False,
            400,
        )

    # Rate limit / quota exceeded — retry with bounded exponential backoff
    if any(
        token in raw
        for token in ("resource_exhausted", "rate limit", "quota", "too many requests", "429")
    ):
        return (
            "AI service rate limit or quota exceeded. Please wait a moment and try again.",
            True,
            429,
        )

    # Network timeout / transient server errors — retry with bounded exponential backoff
    if any(
        token in raw
        for token in (
            "timeout",
            "timed out",
            "deadline_exceeded",
            "unavailable",
            "connection",
            "500",
            "502",
            "503",
            "504",
        )
    ):
        return (
            "AI service timed out or is temporarily unavailable. Please try again shortly.",
            True,
            503,
        )

    return (
        "AI service encountered an unexpected error. Please try again.",
        False,
        502,
    )


def get_gemini_client() -> genai.Client:
    """Create and return an authenticated Gemini client with an explicit request timeout."""
    api_key = settings.gemini_api_key.strip()
    if not api_key:
        raise GeminiConfigError(
            "AI service is not configured yet. Please contact the administrator to set GEMINI_API_KEY."
        )
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=GEMINI_REQUEST_TIMEOUT_MS),
    )
