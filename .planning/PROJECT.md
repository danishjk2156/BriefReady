# BriefReady

## What This Is
BriefReady is a bilingual-aware (English, Tamil, Hindi) client requirement audit, Clarity Link, and Scope Creep Guard workspace for freelancers and agencies. It converts unstructured client messages, documents, and voice notes into verified, citation-backed project briefs with deterministic substring quote verification, interactive no-login Clarity Links (`/c/:token`), provenance logs, and post-lock scope diffing.

## Core Value
Guarantee zero hallucinated scope claims by mathematically verifying every `CONFIRMED` requirement against verbatim client wording and isolating unresolved items behind tokenized client micro-forms before work starts.

## Current Architecture
- **Frontend (`frontend/`)**: Next.js 15 App Router + React 19 + Tailwind CSS + Three.js (`@react-three/fiber`, `@react-three/drei`) + GSAP + SWR (`src/lib/apiClient.ts` configured with `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api` and `BACKEND_URL=http://localhost:4000` rewrite proxy).
- **Backend (`backend/`)**: Express 5 + TypeScript + Zod + PostgreSQL 16 (`pg` on `localhost:5433/briefready`, with `FileBriefRepository` fallback in dev) + Adaption Labs LLM streaming (`deepseek-v4-flash` with `reasoning: { effort: 'none' }`, `gemma-4-31b-it` screenshot OCR) + Sarvam AI STT (`saaras:v4`).

## Key API Endpoints Integrated
- `GET /health`
- `GET /api/briefs`, `POST /api/briefs/audit`, `POST /api/briefs/audit/stream` (SSE)
- `GET /api/briefs/:id`, `PATCH /api/briefs/:id`, `DELETE /api/briefs/:id`
- `POST /api/briefs/:id/followups`
- `POST /api/briefs/:id/clarity-link`, `GET /api/clarity/:token`, `POST /api/clarity/:token/submit`
- `POST /api/briefs/:id/lock`, `POST /api/briefs/:id/scope-check`, `GET /api/briefs/:id/scope-checks`
- `POST /api/attachments/extract`, `POST /api/stt/transcribe`
