# EchoVault – AI-Powered Personal Knowledge Management Platform

EchoVault is a full-stack, AI-powered personal knowledge management platform that lets users store documents and images securely, extract structured content and visual descriptions, search semantically, chat with cited sources, and explore relationships in an interactive Knowledge Graph.

---

## 1. Problem Statement & Solution

**Problem:** Personal knowledge is scattered across PDFs, Word documents, slide decks, spreadsheets, notes, and screenshots. Traditional keyword search fails when users remember a concept, visual scene, or topic rather than an exact filename.

**Solution:** EchoVault unifies files inside a private, RLS-protected **Memory Vault**, automatically extracts text, image descriptions, and 768-dimensional embeddings via Google Gemini, and provides **Ask EchoVault** (grounded RAG chat + direct file/image retrieval) alongside an **Interactive Knowledge Graph**.

---

## 2. Key Features

- **Authentication & User Isolation:** Supabase Auth (register, sign in, forgot/reset password, profile management) with strict PostgreSQL Row Level Security (`auth.uid()`).
- **Memory Vault & File Previews:** Upload, preview, download, rename, and delete 20+ file types (`PDF`, `DOCX`, `DOC`, `PPTX`, `PPT`, `XLSX`, `XLS`, `CSV`, `ODT`, `ODS`, `ODP`, `RTF`, `EPUB`, `HTML`, `TXT`, `MD`, `PNG`, `JPG`, `JPEG`, `WEBP`).
- **AI Content Extraction & Image Understanding:** Extracts page/slide/sheet-referenced text plus Gemini Vision OCR, visual descriptions, categories, objects, and topics for images.
- **Semantic Search & RAG Chatbot (`Ask EchoVault`):** 768-dim `gemini-embedding-001` vector search via `pgvector` HNSW, grounded answers with clickable `[1]`/`[2]` page & slide citations, conversation history, Edit/Copy/Resend user prompts, and direct file/image retrieval (`"Give me my resume"`, `"Show cricket photos"`).
- **Interactive Knowledge Graph:** Extracts entities and relationships into Supabase and renders both **All Documents** and **Single Document** graph views with search, type filters, neighbor highlighting, and source navigation.

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, TanStack Query, React Flow, PDF.js, JSZip, `docx-preview`, `xlsx` |
| **Backend** | Node.js (>= 20), Express 5, TypeScript, Helmet, CORS |
| **AI Service** | Python (>= 3.11), FastAPI, Google Gen AI (`gemini-3.5-flash-lite`, `gemini-embedding-001`), PyMuPDF, Pillow, Pydantic |
| **Database & Storage** | Supabase PostgreSQL, `pgvector` (768-dim HNSW), Supabase Auth, Private Supabase Storage (`memory-files`) |
| **Deployment** | Vercel (3 independent projects) |

---

## 4. System Architecture

```text
Browser (React + Vite)
   ├── Direct RLS-enforced Auth, Storage & DB queries ──▶ Supabase (Auth / Postgres / pgvector / Storage)
   └── /api/v1/* (Bearer JWT) ──▶ Express Backend (Vercel Node)
                                      └──▶ FastAPI AI Service (Vercel Python) ──▶ Gemini API + Supabase REST
```

---

## 5. Project Folder Structure

```text
echovault/
├── frontend/               # React 19 + Vite + TypeScript web app
├── backend/                # Express 5 + TypeScript API proxy & health service
├── ai-service/             # FastAPI + Gemini extraction, embeddings, RAG & graph extraction
├── supabase/               # SQL migrations (001–007) & RLS verification scripts
├── docs/                   # Project rules, local setup guide & Vercel deployment docs
├── package.json            # npm workspaces root scripts
└── README.md
```

---

## 6. AI Capabilities & RAG Workflow

1. **Ingestion & Extraction:** Uploaded files are stored in the private `memory-files` bucket and extracted with location metadata (`Page N`, `Slide N`, `Sheet`, or `Image Analysis`).
2. **Chunking & Embeddings:** Text is split into overlapping chunks (`800` tokens, `120` overlap) and embedded via `gemini-embedding-001` (`768` dimensions) into `public.memory_chunks`.
3. **Grounded RAG & Retrieval:** User questions embed the query, retrieve top-K chunks via `match_memory_chunks` (`SECURITY INVOKER`), and generate cited answers wrapped in `<source>` prompt-injection defenses. File/image retrieval queries return direct private signed-URL cards.

---

## 7. Database, Authentication & Security

- **RLS Everywhere:** Every user table (`profiles`, `memories`, `memory_versions`, `memory_chunks`, `chat_conversations`, `chat_messages`, `knowledge_entities`, `knowledge_relationships`, `knowledge_entity_memories`, `activity_logs`) enforces `auth.uid() = user_id`.
- **No `service_role` in Frontend or AI User Flows:** `ai-service` forwards the caller's Bearer JWT through `UserScopedSupabaseClient`.
- **Private File Storage:** Files use short-lived Supabase signed URLs or authenticated downloads.

---

## 8. Development Phases

| Phase | Description | Status |
| :--- | :--- | :--- |
| Phase 1 | Project Setup & Architecture | Completed |
| Phase 2 | Frontend UI/UX | Completed |
| Phase 3 | Database & Authentication | Completed |
| Phase 4 | Memory Vault & File Uploads | Completed |
| Phase 5 | AI Content Extraction & Embeddings | Completed |
| Phase 6 | Semantic Search & RAG Chatbot | Completed |
| Phase 7 | Interactive Knowledge Graph | Completed |
| Phase 8 | Vercel Deployment | Completed |
| Phase 9 | Testing, Security & Final Polish | Completed |

---

## 9. Local Setup, Environment & Execution

See the complete guide in [docs/LOCAL_SETUP_AND_RUN.md](docs/LOCAL_SETUP_AND_RUN.md) and engineering rules in [docs/PROJECT_RULES.md](docs/PROJECT_RULES.md).

**First-Time Setup (New Laptop — Windows PowerShell):**
```powershell
git clone https://github.com/gandhamsriram/echovault.git
cd echovault
npm install
cd ai-service
if (-not (Test-Path .venv)) { python -m venv .venv }
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd ..
# Configure frontend/.env.local, backend/.env, and ai-service/.env
```
*(macOS/Linux: use `python3 -m venv .venv`, `source .venv/bin/activate`, and `pip install -r requirements.txt`. Never copy `.venv`, `node_modules`, or `.env` files between laptops.)*

**Daily Startup (Already Configured Laptop — 3 Simultaneous Terminals):**
- **Terminal 1 (`ai-service/`):** `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000` *(or `.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000` if `.venv` is not auto-activated)*
- **Terminal 2 (project root):** `npm run dev:api` *(port `4000`)*
- **Terminal 3 (project root):** `npm run dev:web` *(port `5173`)*

---

## 10. Testing & Troubleshooting

- **TypeScript & Builds:** `npm run typecheck` and `npm run build`
- **AI Service Unit Tests:** `python -m unittest discover -s tests -v` (inside `ai-service/`)
- **Supabase RLS Tests:** Run `supabase/test_rls_two_users.sql` in Supabase SQL Editor.

---

## 11. Vercel Deployment & Live URLs

| Component | Vercel Project | Live URL |
| :--- | :--- | :--- |
| **GitHub Repository** | — | https://github.com/gandhamsriram/echovault |
| **Frontend** | `echovault-frontend` | https://echovault-frontend-delta.vercel.app |
| **Backend API** | `echovault-backend` | https://echovault-backend.vercel.app |
| **AI Service** | `echovault-ai` | https://echovault-ai-sigma.vercel.app |

---

## 12. Author

**Sriram Gandham**

Built as a full-stack AI-powered personal knowledge management platform.
