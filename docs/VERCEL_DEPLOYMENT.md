# EchoVault — Vercel-Only Deployment Guide (Hobby Plan)

This guide describes how to deploy EchoVault across **3 separate Vercel projects** from the same GitHub repository, connected to your existing **Supabase** project and **Gemini API**.

> **Status:** Deployment-ready configuration only. Nothing has been deployed yet.

---

## Target Architecture

| Service | Vercel Project Root | Runtime | Entrypoint |
| --- | --- | --- | --- |
| **Frontend** | `frontend` | Static Vite SPA | `dist/index.html` (`vercel.json` SPA rewrite) |
| **Backend API** | `backend` | Vercel Node.js Function | `api/index.ts` (exports Express `app`) |
| **AI Service** | `ai-service` | Vercel Python Function | `api/index.py` (exports FastAPI `app`) |

**Communication flow (Production):**
```text
Browser (echovault-web.vercel.app)
   ├── Auth / Storage / DB (RLS) ──► Supabase Project
   └── REST (/api/v1/*)          ──► echovault-api.vercel.app (Express)
                                        └── HTTP ──► echovault-ai.vercel.app (FastAPI)
                                                        ├── Gemini API (OCR + 768-dim Embeddings)
                                                        └── Supabase (user JWT, RLS enforced)
```

---

## Environment Variables Checklist (Never Commit Real Values)

### 1. Frontend (`echovault-web`)
| Variable | Value / Notes |
| --- | --- |
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable (`anon`) key |
| `VITE_API_BASE_URL` | Deployed backend URL (e.g. `https://echovault-api.vercel.app`) — leave empty locally to use Vite `/api` proxy |

### 2. Backend (`echovault-api`)
| Variable | Value / Notes |
| --- | --- |
| `NODE_ENV` | `production` |
| `CORS_ORIGIN` | Deployed frontend URL (e.g. `https://echovault-web.vercel.app`) |
| `AI_SERVICE_URL` | Deployed AI service URL (e.g. `https://echovault-ai.vercel.app`) |

### 3. AI Service (`echovault-ai`)
| Variable | Value / Notes |
| --- | --- |
| `ENVIRONMENT` | `production` |
| `CORS_ORIGINS` | Comma-separated frontend + backend Vercel URLs |
| `GEMINI_API_KEY` | Your Gemini API key (**server-side only**) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` |
| `GEMINI_EMBEDDING_DIMENSIONS` | `768` |
| `CHUNK_SIZE_TOKENS` | `800` |
| `CHUNK_OVERLAP_TOKENS` | `120` |
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable key (RLS enforced via caller JWT) |

---

## Vercel Hobby Plan Limitations & Free Mitigations

1. **No LibreOffice Binary on Vercel**
   - Vercel's serverless Linux runtime does **not** include LibreOffice (`soffice`).
   - Affected features in production: legacy `.doc` / `.ppt` conversion and server-side `.pptx/.ppt/.odp → PDF` visual preview.
   - **Graceful behavior:** `PptxPreview.tsx` automatically falls back to safe client-side text slide preview if `/preview-pdf` fails; `.doc`/`.ppt` return clear errors.
   - **Works 100% on Vercel:** Pure-Python `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.xls`, `.csv`, `.odt`, `.ods`, `.odp`, `.rtf`, `.html`, `.epub`, `.txt`, `.md`, and Gemini Vision OCR for images/scanned PDFs.
2. **250 MB Uncompressed Python Function Bundle Limit**
   - `pymupdf` 2.3 pulls optional heavy dependencies (`onnxruntime`, `numpy`, `networkx`). Check bundle size during first Vercel preview deploy; if over 250 MB, pin `pypdf` or an older lightweight PyMuPDF build for text extraction.
3. **Serverless Timeout & Background Tasks**
   - Vercel freezes containers immediately after sending a response, so `processing.py` automatically detects `VERCEL=1` and runs the pipeline **synchronously** before returning (with `maxDuration: 60` in `ai-service/vercel.json`).
   - Very large multi-page scanned PDFs (many OCR calls) may approach the 60s Hobby limit.
4. **Supabase Auth Redirect URLs**
   - After deploying `echovault-web`, add `https://<your-frontend-domain>/login` and `https://<your-frontend-domain>/reset-password` to **Supabase → Authentication → URL Configuration**.

---

## Local Development (Unchanged)

```powershell
# Terminal 1 — AI Service (port 8000)
cd ai-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# Terminal 2 — Backend API (port 4000)
npm run dev:api

# Terminal 3 — Frontend (port 5173)
npm run dev:web
```
