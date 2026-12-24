# EchoVault AI Service

Python + FastAPI service powering future Gemini integration, embeddings generation, and RAG workflows.

## Local Setup

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Endpoints

- `GET /health` — Service liveness check
- `GET /api/v1/health` — Versioned health check
- `GET /docs` — Interactive OpenAPI documentation
