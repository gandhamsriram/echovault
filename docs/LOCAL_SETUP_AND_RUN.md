# EchoVault — Local Setup & Execution Guide

This guide covers **first-time setup on a new laptop**, **daily startup on an already configured laptop**, and **manual recovery** if automatic Python environment activation fails.

> **Important Portability Rules:**
> - Never transfer `.venv` or `node_modules` between laptops.
> - Never include `.venv`, `node_modules`, actual `.env` / `.env.local` files, or API keys in GitHub or ZIP distributions.
> - Always use project-relative paths (never hardcode laptop-specific absolute paths).

---

## 1. Prerequisites (Required Software)

Verify these tools are installed before first-time setup:

- **Node.js** `>= 20` (tested on `v22.14.0`) and **npm** `>= 10`
- **Python** `3.12` (`>= 3.11`)
- **Git**
- **LibreOffice** *(recommended locally for `.doc`/`.ppt` conversion and server-side Office PDF previews)*
  - **Windows:** Install LibreOffice (EchoVault auto-detects `C:\Program Files\LibreOffice\program\soffice.exe`, or set `LIBREOFFICE_PATH` in `ai-service/.env`).
  - **macOS/Linux:** Install `libreoffice` so `soffice` is on `PATH`.
- **Supabase Project** (PostgreSQL with `pgvector`, Auth, Private Storage)
- **Google Gemini API Key**

---

## 2. First-Time Setup on a New Laptop

Follow these steps when cloning from GitHub or extracting a clean project ZIP on a new machine:

### Step 1: Get the Source & Install Node Dependencies

**Windows PowerShell (Primary):**
```powershell
git clone https://github.com/gandhamsriram/echovault.git
cd echovault
npm install
```

**macOS / Linux:**
```bash
git clone https://github.com/gandhamsriram/echovault.git
cd echovault
npm install
```

### Step 2: Detect or Create the Python Virtual Environment (`ai-service/.venv`)

Check whether `ai-service/.venv` already exists. **Only create it if missing** — never overwrite an existing working environment.

**Windows PowerShell (Primary):**
```powershell
cd ai-service
if (-not (Test-Path .venv)) {
    python -m venv .venv
}
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd ..
```

**macOS / Linux:**
```bash
cd ai-service
if [ ! -d ".venv" ]; then
    python3 -m venv .venv
fi
source .venv/bin/activate
pip install -r requirements.txt
cd ..
```

> **VS Code / Antigravity Interpreter:** `.vscode/settings.json` already configures `${workspaceFolder}/ai-service/.venv/Scripts/python.exe` and automatic terminal activation on Windows. On macOS/Linux, select `./ai-service/.venv/bin/python` via **Python: Select Interpreter** if prompted.

### Step 3: Supabase Database & Auth Setup

1. Open your Supabase Dashboard → **SQL Editor** and run `supabase/migrations/` in exact numeric order:
   - `001_initial_schema.sql`
   - `002_fix_table_grants.sql`
   - `003_memory_storage.sql`
   - `004_expand_memory_file_types.sql`
   - `005_knowledge_embeddings.sql`
   - `006_rag_chat_and_search.sql`
   - `007_knowledge_graph_enhancements.sql`
2. In **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:5173`
   - **Redirect URLs:** `http://localhost:5173/**`

### Step 4: Configure Local Environment Files (Never Commit These)

**A. `frontend/.env.local`**
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
VITE_API_BASE_URL=
VITE_API_PROXY_TARGET=http://localhost:4000
```

**B. `backend/.env`**
```powershell
Copy-Item backend/.env.example backend/.env
```
*(macOS/Linux: `cp backend/.env.example backend/.env`)*

Default local values:
```env
NODE_ENV=development
PORT=4000
CORS_ORIGIN=http://localhost:5173
AI_SERVICE_URL=http://127.0.0.1:8000
```

**C. `ai-service/.env`**
```powershell
Copy-Item ai-service/.env.example ai-service/.env
```
*(macOS/Linux: `cp ai-service/.env.example ai-service/.env`)*

Fill in your Gemini and Supabase values:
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

## 3. Daily Usage on an Already Configured Laptop

If `node_modules`, `ai-service/.venv`, and your `.env` files are already configured:
- **Do not** reinstall `npm install` or `pip install -r requirements.txt`.
- **Reuse** the existing `ai-service/.venv` (new Antigravity/VS Code integrated terminals activate it automatically where supported).
- Open **3 separate integrated terminals** and run all three services simultaneously:

### Terminal 1 — AI Service (Port `8000`)
Working directory: `ai-service`
```powershell
cd ai-service
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
*(If `.venv` is not auto-activated in your shell, run `.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000` on Windows, or `./.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000` on macOS/Linux.)*

### Terminal 2 — Backend API (Port `4000`)
Working directory: project root
```powershell
npm run dev:api
```

### Terminal 3 — Frontend Web App (Port `5173`)
Working directory: project root
```powershell
npm run dev:web
```

---

## 4. Manual Recovery (If Automatic `.venv` Activation Fails)

If a new terminal does not automatically activate `ai-service/.venv`:

1. **Run using the `.venv` Python executable directly (fastest, no activation required):**
   - **Windows PowerShell:**
     ```powershell
     cd ai-service
     .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
     ```
   - **macOS / Linux:**
     ```bash
     cd ai-service
     ./.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
     ```
2. **Activate `.venv` manually:**
   - **Windows PowerShell:** `cd ai-service; .\.venv\Scripts\Activate.ps1`
     *(If PowerShell blocks script execution, run once: `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`)*
   - **macOS / Linux:** `cd ai-service && source .venv/bin/activate`
3. **Re-select the interpreter in VS Code / Antigravity:**
   - Press `Ctrl+Shift+P` (`Cmd+Shift+P` on macOS) → **Python: Select Interpreter** → choose `ai-service/.venv`.
4. **Only if `.venv` is corrupted or was copied from another laptop:**
   - Delete `ai-service/.venv`, then recreate it cleanly using `python -m venv .venv` and `pip install -r requirements.txt`.

---

## 5. Local URLs & Health Checks

| Service | URL | Health Check |
| :--- | :--- | :--- |
| **Frontend** | http://localhost:5173 | Open in browser |
| **Backend API** | http://localhost:4000 | `http://localhost:4000/api/v1/health/services` |
| **AI Service** | http://127.0.0.1:8000 | `http://127.0.0.1:8000/health` |

---

## 6. Stopping Services

Press `Ctrl + C` in each of the 3 terminals.

---

## 7. Common Errors & Troubleshooting

- **`[Errno 10048]` on port `8000` (or `EADDRINUSE` on `4000`/`5173`):** That service is already running in another terminal or background process. Use the running instance or stop the existing process before restarting.
- **`api:degraded` in EchoVault header:** Ensure `ai-service` is running on `127.0.0.1:8000` and `AI_SERVICE_URL=http://127.0.0.1:8000` in `backend/.env` (using `127.0.0.1` avoids Windows IPv6 `::1` localhost resolution delays).
- **`GEMINI_API_KEY is not configured`:** Add your real key to `ai-service/.env` and restart Terminal 1.
- **`permission denied` in Supabase:** Confirm migrations `001–007` ran in numeric order and your user is signed in.
- **PPTX visual preview unavailable:** Without LibreOffice locally (or on Vercel), EchoVault automatically falls back to slide-by-slide text and speaker-notes preview.
