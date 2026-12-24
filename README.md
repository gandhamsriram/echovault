# EchoVault – AI-Powered Knowledge Management Platform

EchoVault is an AI-powered platform that helps users store, organize, search, and interact with their personal knowledge in one place.

Users can upload documents, images, notes, and other files. AI extracts useful information, enables semantic search, and provides answers based on stored content with source references.

## Project Links

| Component | Link |
|---|---|
| GitHub Repository | https://github.com/gandhamsriram/echovault |
| Frontend | https://echovault-frontend-delta.vercel.app |
| Backend API | https://echovault-backend.vercel.app |
| AI Service | https://echovault-ai-sigma.vercel.app |

## Main Features

- User registration and login
- Personal document and file storage
- AI-powered content extraction
- Semantic search
- AI chatbot with document-based answers
- Source references for AI responses
- Interactive Knowledge Graph
- Secure user-specific data access

## Technology Stack

**Frontend:** React, TypeScript, Vite, Tailwind CSS

**Backend:** Node.js, Express, TypeScript

**AI Service:** Python, FastAPI, Google Gemini

**Database & Authentication:** Supabase PostgreSQL, Supabase Auth

**Vector Search:** pgvector

**Deployment:** Vercel

## Project Structure

```text
echovault/
│
├── frontend/       # React frontend
├── backend/        # Express backend API
├── ai-service/     # Python AI service
├── supabase/       # Database migrations
└── docs/           # Project documentation
```

## Development Phases

| Phase | Description | Status |
|---|---|---|
| Phase 1 | Project Setup & Architecture | Completed |
| Phase 2 | Frontend UI/UX Development | Completed |
| Phase 3 | Database & Authentication | Completed |
| Phase 4 | Memory Vault & File Uploads | Completed |
| Phase 5 | AI Content Extraction & Embeddings | Completed |
| Phase 6 | Semantic Search & RAG Chatbot | Completed |
| Phase 7 | Interactive Knowledge Graph | Completed |
| Phase 8 | Knowledge Evolution & Impact Intelligence | Cancelled |
| Phase 9 | Cloud Deployment | Completed |
| Phase 10 | Testing & Final Improvements | Completed |

## Getting Started

Clone the repository:

```bash
git clone https://github.com/gandhamsriram/echovault.git
cd echovault
```

Install the required dependencies for the frontend and backend, and configure the environment variables for Supabase and Gemini.

Refer to the project configuration and documentation in [docs/](docs/README.md) for running each service locally.

## Deployment

The application is deployed using Vercel and Supabase:

- Frontend: [echovault-frontend](https://echovault-frontend-delta.vercel.app) (Vercel)
- Backend API: [echovault-backend](https://echovault-backend.vercel.app) (Vercel)
- AI Service: [echovault-ai](https://echovault-ai-sigma.vercel.app) (Vercel)
- Database, Authentication & Storage: Supabase

## Author

**Sriram Gandham**

Built with EchoVault — an AI-powered personal knowledge management platform.
