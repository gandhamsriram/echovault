from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import graph, health, processing, search


def create_app() -> FastAPI:
    app = FastAPI(
        title="EchoVault AI Service",
        version=settings.app_version,
        description="AI-powered intelligence layer for EchoVault (extraction, embeddings, RAG).",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(processing.router)
    app.include_router(search.router)
    app.include_router(graph.router)
    return app


app = create_app()
