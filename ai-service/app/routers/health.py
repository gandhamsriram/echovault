from datetime import datetime, timezone

from fastapi import APIRouter

from app.config import settings

router = APIRouter(tags=["health"])


def _health_payload() -> dict[str, str]:
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.environment,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/health")
async def health_check() -> dict[str, str]:
    """Top-level liveness endpoint."""
    return _health_payload()


@router.get("/api/v1/health")
async def health_check_v1() -> dict[str, str]:
    """Versioned health-check endpoint."""
    return _health_payload()
