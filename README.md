# EchoVault

> **AI-Powered Knowledge Evolution & Intelligence Platform**

EchoVault is an intelligent personal knowledge platform that stores, understands, connects, and tracks the evolution of information across multiple documents and sources.

---

## Architecture Overview

EchoVault uses a clean monorepo architecture with clearly separated applications and services:

```text
echovault/
├── frontend/               # Frontend — React, Vite, TypeScript, Tailwind CSS
├── backend/                # Backend — Node.js, Express, TypeScript (REST API)
├── ai-service/             # AI Service — Python, FastAPI (Gemini, Embeddings, RAG)
├── docs/                   # Architecture and design documentation
├── .env.example            # Root environment reference
├── .gitignore
├── package.json            # Monorepo workspace scripts
├── package-lock.json
└── README.md
```

### Service Communication Flow

```text
Frontend (React/Vite :5173)
   │  /api proxy (Vite dev server) or VITE_API_BASE_URL
   ▼
Backend API (Express :4000)
   │  HTTP (AI_SERVICE_URL)
   ▼
AI Service (FastAPI :8000)
```

---

## Planned Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React, Vite, TypeScript, Tailwind CSS |
| **Backend** | Node.js, Express.js, TypeScript, REST APIs |
| **Database** | Supabase PostgreSQL, pgvector, Supabase Auth, Supabase Storage |
| **AI** | Python, FastAPI, Gemini API, Embeddings, RAG |
| **Infra** | Redis, BullMQ, Docker, GitHub |

> **Current status:** Phase 5 — AI Content Extraction, Chunking & Gemini Embeddings (`gemini-embedding-001`, 768-dim `pgvector` HNSW). Semantic search and RAG chat belong to Phase 6.

### Phase 5 Processing Pipeline

```text
Upload (frontend / Memory Vault)
   ↓  Supabase Storage (private memory-files bucket) + public.memories row
POST /api/v1/memories/:id/process (Express proxy forwarding user JWT)
   ↓
FastAPI ai-service (verifies JWT, enforces RLS)
   ↓  Download → Extract (PDF/DOCX/PPTX/XLSX/XLS/CSV/ODT/ODS/ODP/RTF/HTML/EPUB/TXT/MD/Images OCR)
   ↓  Clean & Chunk (default 800 tokens, 120 overlap)
   ↓  Embed (Gemini gemini-embedding-001, 768 dimensions)
   ↓  Store in public.memory_chunks (pgvector HNSW) & update processing_status
```

### Supported Extraction Formats
- **Documents:** PDF (PyMuPDF + Gemini Vision OCR fallback for scanned pages), DOCX, RTF, ODT
- **Presentations:** PPTX, ODP
- **Spreadsheets:** XLSX, XLS, CSV, ODS
- **Other:** TXT, MD, HTML/HTM, EPUB
- **Images (OCR):** PNG, JPG, JPEG, WEBP (via Gemini Vision)
- **Legacy binary limitation:** `.doc` and `.ppt` require LibreOffice conversion before extraction and return an explicit error message.

---

## Prerequisites

- **Node.js** >= 20 (tested with v22)
- **npm** >= 10
- **Python** >= 3.11 (tested with 3.12)
- **Git**

---

## Installation

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd echovault
```

### 2. Configure environment variables

Copy each service's `.env.example` to `.env`:

**PowerShell (Windows):**
```powershell
Copy-Item frontend/.env.example frontend/.env
Copy-Item backend/.env.example backend/.env
Copy-Item ai-service/.env.example ai-service/.env
```

**macOS / Linux:**
```bash
cp frontend/.env.example frontend/.env
cp backend/.env.example backend/.env
cp ai-service/.env.example ai-service/.env
```

### 3. Install JavaScript dependencies (Frontend & Backend)

From the repository root:

```bash
npm install
```

### 4. Install Python dependencies (AI Service)

```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # Windows PowerShell
# source .venv/bin/activate    # macOS / Linux
pip install -r requirements.txt
```

---

## Running Locally

Open three terminals from the repository root:

**1. AI Service (FastAPI on port 8000):**
```powershell
cd ai-service
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

**2. Backend API (Express on port 4000):**
```bash
npm run dev:api
```

**3. Frontend (Vite on port 5173):**
```bash
npm run dev:web
```

---

## Health-Check Endpoints

| Service | Endpoint | Description |
| --- | --- | --- |
| Backend API | `GET http://localhost:4000/api/v1/health` | Backend liveness check |
| Backend → AI | `GET http://localhost:4000/api/v1/health/services` | Combined backend + AI service status |
| AI Service | `GET http://localhost:8000/health` | AI service liveness check |
| AI Service | `GET http://localhost:8000/api/v1/health` | Versioned AI service health check |
| AI Docs | `GET http://localhost:8000/docs` | FastAPI interactive OpenAPI docs |

---

## Workspace Scripts

Run from the repository root:

| Command | Description |
| --- | --- |
| `npm run dev:web` | Start the React/Vite development server |
| `npm run dev:api` | Start the Express backend in watch mode |
| `npm run build` | Build both frontend and backend |
| `npm run typecheck` | Run TypeScript type checks across workspaces |

---

## Security Guidelines

- Never hardcode API keys, secrets, or database URLs in source code.
- Always keep `.env` files out of version control (enforced via `.gitignore`).
- Only commit `.env.example` templates with placeholder values.

---

## Roadmap

- [x] **Phase 1:** Monorepo structure, React/Vite/TS frontend, Node/Express backend, Python/FastAPI AI service, env templates, health checks, and README.
- [x] **Phase 2:** Complete frontend UI/UX (Warm Neutral Soft Light theme, Inter typography).
- [x] **Phase 3:** Supabase PostgreSQL schema, Auth, profiles, protected routes, and RLS.
- [x] **Phase 4:** Private `memory-files` Storage bucket, expanded format uploads, and Office inline previews.
- [x] **Phase 5:** Document content extraction, sentence-aware chunking, Gemini embeddings (`gemini-embedding-001`, 768-dim), and `pgvector` HNSW migration (`005_knowledge_embeddings.sql`).
- [ ] **Phase 6:** Semantic search and cited RAG chat.
