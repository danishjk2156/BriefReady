# BriefReady — Backend

Backend API and **Zero-Fabrication Scoping Engine** for **BriefReady**. Powered by the Google Gemini API (`gemini-3.8-flash` / structured JSON outputs), Zod runtime validation, a deterministic normalized substring & character-offset verifier, and PostgreSQL (`JSONB`).

## System Architecture Diagram

```mermaid
flowchart LR
    A[Client / Next.js UI<br/>Paste + Voice + Multi-Lang] --> B[REST API Layer<br/>Node.js / Express or Next API]
    B --> C[Gemini API Service<br/>Strict JSON responseSchema]
    C --> D[Zod Validator &<br/>Normalized Substring Verifier]
    D -->|Verified Offsets & Flags| E[(PostgreSQL JSONB<br/>Briefs, Clarity Links,<br/>Provenance, Snapshots)]
    E --> F[Clarity Link Engine<br/>/c/:token 7-Day Expiry]
    E --> G[Scope Creep Guard<br/>Round 3 Semantic Diff]
```

## Planned Features Roadmap
- **Round 2 (Core MVP + Clarity Link):**
  - Three-Tier Requirement Audit across 5 categories (`DELIVERABLE`, `FEATURE`, `CONSTRAINT`, `DATE`, `RESPONSIBILITY`).
  - Deterministic normalized substring & character-offset quote verifier (zero hallucinated quotes).
  - Vague-term flagging (`modern`, `simple`, `ASAP`) + Unsettled Decisions extraction.
  - Fact-only editable brief, deliverables checklist (`To be confirmed`), and priority-ranked (`HIGH`/`MEDIUM`/`LOW`) client questions.
  - Cryptographic no-login Clarity Link (`/c/:token`) with 7-day expiry, rate limiting, live PostgreSQL sync, and post-submit read-only receipt lock.
  - Multi-language intake (preserving original-language verbatim quotes) + optional short-audio Speech-to-Text fallback endpoint.
- **Round 3 (Scope Creep Guard & Baseline Lock):**
  - Immutable Baseline Snapshot locking (`POST /api/briefs/:id/lock`).
  - Semantic diff engine (`POST /api/briefs/:id/scope-check`) with dual-quote verification (`In-Scope`, `Grey Area`, `Out-of-Scope`) and polite Change-Order reply generator.

## API Routes Summary
| Method | Route | Function |
| :--- | :--- | :--- |
| `POST` | `/api/briefs/audit` | Run Gemini Three-Tier Audit + substring verifier + save brief |
| `GET` | `/api/briefs/:id` | Fetch brief, checklist, questions, provenance & live Clarity status |
| `PATCH` | `/api/briefs/:id` | Save inline freelancer edits + append `[Manual Edit]` provenance |
| `DELETE` | `/api/briefs/:id` | Permanently delete brief & revoke active Clarity Links |
| `POST` | `/api/briefs/:id/clarity-link` | Generate cryptographic 7-day `/c/:token` link |
| `GET` | `/api/clarity/:token` | Fetch strictly scoped Unclear/Missing questions or read-only receipt |
| `POST` | `/api/clarity/:token/submit` | Submit client answers, sync brief live, lock link into receipt |
| `POST` | `/api/speech/transcribe` | Optional fallback STT for short audio clips (`<= 60s`) |
| `POST` | `/api/briefs/:id/lock` | Lock immutable Baseline Snapshot (Round 3) |
| `POST` | `/api/briefs/:id/scope-check` | Diff mid-project message against locked baseline (Round 3) |

## Directory Structure

### Backend (`backend/`)
```text
backend/
├── src/
│   ├── index.ts                     # Express / server bootstrap, CORS, rate limiters
│   ├── routes/
│   │   ├── briefs.routes.ts         # /api/briefs/*
│   │   ├── clarity.routes.ts        # /api/clarity/*
│   │   └── speech.routes.ts         # /api/speech/transcribe
│   ├── controllers/                 # Request parsing, Zod validation, HTTP responses
│   ├── services/
│   │   ├── geminiAudit.service.ts   # Gemini API structured JSON extraction + retry
│   │   ├── substringVerifier.ts     # Deterministic normalized quote & offset verifier
│   │   ├── clarityLink.service.ts   # Token generation, expiry checks, live brief sync
│   │   └── scopeGuard.service.ts    # Round 3: Semantic diff vs locked baseline
│   ├── schemas/                     # Zod schemas for requests & Gemini JSON outputs
│   ├── db/
│   │   ├── pool.ts                  # PostgreSQL connection pool
│   │   └── migrations/              # SQL schema migrations
│   └── middleware/                  # Rate limiting, session cookie, error handler
├── tests/                           # Unit & integration tests (substring verifier, API)
├── .env.example
└── package.json
```

### Frontend (`frontend/` — Reference)
```text
frontend/src/
├── app/ (page.tsx, brief/[id]/page.tsx, brief/[id]/guard/page.tsx, c/[token]/page.tsx)
├── components/ (ui/, intake/, workspace/, clarity/, guard/)
├── hooks/ (useBriefSync.ts, useSpeechToText.ts, useQuoteHighlight.ts)
└── lib/ (apiClient.ts, readiness.ts, i18n.ts)
```

## Local Setup & Commands
```bash
# 1. Install dependencies
npm install

# 2. Copy environment template and add your keys (see ENV.md)
cp .env.example .env

# 3. Run database migrations
npm run db:migrate

# 4. Start development server
npm run dev

# 5. Run unit & verifier tests
npm test
```
