# EchoVault — Project Rules & Engineering Standards

These rules govern all ongoing development, maintenance, and AI-assisted changes across the EchoVault repository.

---

## 1. Architecture & Technology Stack
- **Preserve the 3-service architecture:**
  - `frontend/`: React 19, Vite 6, TypeScript, Tailwind CSS v4, TanStack Query, React Flow
  - `backend/`: Node.js (>= 20), Express 5, TypeScript (REST API & JWT-forwarding proxy)
  - `ai-service/`: Python (>= 3.11), FastAPI, Google Gen AI (`google-genai`), PyMuPDF, Pillow, Pydantic
  - **Database, Auth & Storage:** Supabase PostgreSQL + `pgvector` (`768`-dim `gemini-embedding-001`), Supabase Auth, Private Supabase Storage (`memory-files` bucket)
  - **Deployment:** Vercel (3 separate projects: `echovault-frontend`, `echovault-backend`, `echovault-ai`)
- **Do not introduce unapproved services** (no Redis, BullMQ, Render, AWS S3, or paid third-party queues).

## 2. Naming, Structure & Code Reuse
- Follow existing folder conventions:
  - `frontend/src/pages/`, `components/`, `services/`, `utils/`, `types/`, `hooks/`
  - `backend/src/routes/`, `controllers/`, `services/`, `middleware/`, `config/`
  - `ai-service/app/routers/`, `services/`, `config.py`, `main.py`
  - `supabase/migrations/` (numbered sequential SQL migrations)
- Reuse existing components, hooks, `UserScopedSupabaseClient`, `get_gemini_client()`, and `classify_gemini_error()` instead of creating duplicate clients or helpers.
- Keep functions small, single-purpose, and strongly typed (`tsc --noEmit` strict mode in TS, type annotations & Pydantic models in Python).

## 3. Security, Privacy & Row Level Security (RLS)
- **Never expose secrets:** Never commit `.env`, `.env.local`, `.env.*` (except `.env.example`), API keys, or tokens. Never put `GEMINI_API_KEY` or `service_role` keys in `frontend/`.
- **Strict user isolation:** All database reads/writes in `frontend/` and `ai-service/` (`UserScopedSupabaseClient`) must run under the authenticated user's JWT with PostgreSQL RLS enabled (`auth.uid() = user_id`).
- **Private storage only:** Keep the `memory-files` bucket private. Access files only via authenticated downloads or short-lived signed URLs.
- **Prompt-injection & privacy guardrails:** Treat all extracted document/image text as untrusted data (`<source>` tags in RAG & Graph prompts). Never infer private identities, relationships, or sensitive attributes from images.
- **Sanitize errors:** Never return raw Gemini SDK exceptions, stack traces, or internal configuration in API responses.

## 4. Input Validation, Error Handling & UI Consistency
- Validate all file extensions, MIME types, and file sizes (`<= 20 MB`) before upload and extraction.
- Handle empty, corrupt, or unsupported files gracefully with actionable error messages.
- Preserve the **Warm Neutral & Sage-Green** design system (`#FAF9F6`, `#FFFFFF`, `#EAE9E3`, `#879B83`, `#647660`, `#252923`, `Inter` typography) across desktop (`1440px`), tablet (`768px`), and mobile (`390px`/`430px`).
- Never invent mock metrics or fabricate citations/links when real data is absent.

## 5. Testing, Verification & Synchronization
- Every new feature or bug fix must include relevant automated unit/integration tests.
- Never claim a feature or check is complete without running and observing the actual test/build output:
  - `npm run typecheck` and `npm run build` (frontend & backend)
  - `python -m unittest discover -s tests -v` and `py_compile` (`ai-service`)
- Keep GitHub (`origin/main`) and Vercel (`echovault-frontend`, `echovault-backend`, `echovault-ai`) synchronized only after local checks pass. Never force-push.

---

## 6. Local Environment, Python `.venv` & Terminal Startup Rules

### Python Virtual Environment (`ai-service/.venv`)
- **Detect and reuse:** Always check whether `ai-service/.venv` already exists. If it exists and works, reuse it; never recreate or overwrite an existing working environment unnecessarily.
- **Create only when missing:** On a new machine or when `.venv` is missing, create it inside `ai-service/` using `python -m venv .venv` (Windows) or `python3 -m venv .venv` (macOS/Linux), and install dependencies from `requirements.txt` only when needed.
- **Automatic IDE activation:** `.vscode/settings.json` configures `${workspaceFolder}/ai-service/.venv/Scripts/python.exe` as the default interpreter and enables automatic virtual environment activation in new Antigravity/VS Code integrated terminals where supported.
- **Portability & clean distributions:** Never transfer `.venv` between laptops, never hardcode absolute laptop-specific paths, and never include `.venv`, `node_modules`, actual `.env`/`.env.local` files, or API keys in GitHub or ZIP distributions.

### Simultaneous 3-Terminal Startup Rules
All three services must run simultaneously in three separate integrated terminals:
1. **Terminal 1 — AI Service (Port `8000`):** Working directory `ai-service/`, using the `.venv` Python interpreter (`python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`).
2. **Terminal 2 — Backend API (Port `4000`):** Working directory project root, running `npm run dev:api`.
3. **Terminal 3 — Frontend Web App (Port `5173`):** Working directory project root, running `npm run dev:web`.

See [docs/LOCAL_SETUP_AND_RUN.md](LOCAL_SETUP_AND_RUN.md) for the full distinction between **first-time setup on a new laptop**, **daily startup on an already configured laptop**, and **manual `.venv` recovery**.
