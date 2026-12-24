# EchoVault — Local Setup & Manual Execution Guide

This guide explains how to run the complete EchoVault stack locally from scratch.

---

## 1. Prerequisites

- **Node.js** `>= 20` (tested on `v22.14.0`) and **npm** `>= 10`
- **Python** `>= 3.11` (tested on `3.12`)
- **Git**
- **Supabase Project** (PostgreSQL with `pgvector`, Auth, Storage)
- **Google Gemini API Key**
- **LibreOffice** *(optional, required locally only for `.doc`/`.ppt` conversion and server-side Office PDF previews)*

---

## 2. Clone Repository & Install Dependencies

### Windows PowerShell (Primary)

```powershell
git clone https://github.com/gandhamsriram/echovault.git
cd echovault
npm install
```

Create and activate the Python virtual environment for `ai-service`:

```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd ..
```

### macOS / Linux

```bash
git clone https://github.com/gandhamsriram/echovault.git
cd echovault
npm install

cd ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cd ..
```

---

## 3. Supabase Database & Auth Setup

1. Create a Supabase project in the Supabase Dashboard.
2. Open **SQL Editor** and run the migrations in `supabase/migrations/` in exact numeric order:
   - `001_initial_schema.sql`
   - `002_fix_table_grants.sql`
   - `003_memory_storage.sql`
   - `004_expand_memory_file_types.sql`
   - `005_knowledge_embeddings.sql`
   - `006_rag_chat_and_search.sql`
   - `007_knowledge_graph_enhancements.sql`
   *(Note: `009_cleanup_cancelled_phase8.sql` is only needed if upgrading an older database from before Phase 8 cleanup.)*
3. In **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:5173`
   - **Redirect URLs:** `http://localhost:5173/**`

---

## 4. Environment Configuration

Create the local environment files (never commit these files):

### A. `frontend/.env.local`

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
VITE_API_BASE_URL=
VITE_API_PROXY_TARGET=http://localhost:4000
```

### B. `backend/.env`

Copy `backend/.env.example`:

```powershell
Copy-Item backend/.env.example backend/.env
```

Default local values:
```env
NODE_ENV=development
PORT=4000
CORS_ORIGIN=http://localhost:5173
AI_SERVICE_URL=http://127.0.0.1:8000
```

### C. `ai-service/.env`

Copy `ai-service/.env.example` and add your Gemini & Supabase values:

```powershell
Copy-Item ai-service/.env.example ai-service/.env
```

```env
APP_NAME=echovault-ai
ENVIRONMENT=development
PORT=8000
CORS_ORIGINS=http://localhost:5173,http://localhost:4000
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_EMBEDDING_DIMENSIONS=768
CHUNK_SIZE_TOKENS=800
CHUNK_OVERLAP_TOKENS=120
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

---

## 5. LibreOffice Setup (Optional for Local Office Visual Previews)

- **Windows:** Install LibreOffice. EchoVault auto-detects `C:\Program Files\LibreOffice\program\soffice.exe` (or set `LIBREOFFICE_PATH` in `ai-service/.env`).
- **macOS/Linux:** Install `libreoffice` so `soffice` is on `PATH`.

---

## 6. Start All Services (3 Terminals in Order)

**Terminal 1 — AI Service (Port `8000`):**
```powershell
cd ai-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
*(macOS/Linux: `./.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`)*

**Terminal 2 — Backend API (Port `4000`):**
```powershell
npm run dev:api
```

**Terminal 3 — Frontend Web App (Port `5173`):**
```powershell
npm run dev:web
```

---

## 7. Local URLs & Health Checks

| Service | URL | Health Check |
| :--- | :--- | :--- |
| **Frontend** | http://localhost:5173 | Open in browser |
| **Backend API** | http://localhost:4000 | `http://localhost:4000/api/v1/health/services` |
| **AI Service** | http://127.0.0.1:8000 | `http://127.0.0.1:8000/health` |

---

## 8. Stopping Services

Press `Ctrl + C` in each of the 3 terminals.

---

## 9. Common Errors & Troubleshooting

- **`api:degraded` in EchoVault header:** Ensure `ai-service` is running on `127.0.0.1:8000` and `AI_SERVICE_URL=http://127.0.0.1:8000` in `backend/.env` (using `127.0.0.1` avoids Windows IPv6 `::1` localhost resolution delays).
- **`GEMINI_API_KEY is not configured`:** Add your real key to `ai-service/.env` and restart Terminal 1.
- **`permission denied` in Supabase:** Confirm all migrations `001–007` ran in numeric order and your user is signed in.
- **PPTX visual preview unavailable:** On Windows/macOS/Linux without LibreOffice, EchoVault automatically falls back to slide-by-slide text and speaker-notes preview.
