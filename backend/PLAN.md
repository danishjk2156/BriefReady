# BriefReady — Backend Build Checklist (Cursor Execution Plan)

Execute one task at a time. Run `npm test` after each phase to keep the zero-fabrication guardrails green.

## Phase 1: Server Bootstrap & Database
- [ ] **Task 1.1:** Initialize Node.js + TypeScript + Express (or Next.js API routes) with CORS, `cookie-parser`, and rate-limit middleware.
- [ ] **Task 1.2:** Configure PostgreSQL pool (`src/db/pool.ts`) and run `001_init.sql` migration from `DATABASE.md`.
- [ ] **Task 1.3:** Implement centralized error handler returning the standard `{ error: { code, message, details } }` JSON envelope.

## Phase 2: Gemini Extraction & Substring Verifier (Core)
- [ ] **Task 2.1:** Define Zod schemas (`src/schemas/audit.schema.ts`) covering all 5 categories (`DELIVERABLE`, `FEATURE`, `CONSTRAINT`, `DATE`, `RESPONSIBILITY`), 3 tiers, `vagueTerms`, `unsettledDecisions`, `checklist`, and prioritized `questions`.
- [ ] **Task 2.2:** Implement `substringVerifier.ts` with exact + whitespace/punctuation-normalized offset matching and unit tests (including non-English & RTL strings).
- [ ] **Task 2.3:** Build `geminiAudit.service.ts` with strict JSON `responseSchema`, paid-tier config, 15s timeout, and 1x retry fallback.
- [ ] **Task 2.4:** Wire `POST /api/briefs/audit`, `GET /api/briefs/:id`, `PATCH /api/briefs/:id`, and `DELETE /api/briefs/:id`.

## Phase 3: Interactive Clarity Link (`/c/:token`) & Live Sync
- [ ] **Task 3.1:** Implement `POST /api/briefs/:id/clarity-link` with 256-bit `base64url` token and 7-day expiry.
- [ ] **Task 3.2:** Implement `GET /api/clarity/:token` handling `ACTIVE`, `SUBMITTED` (read-only receipt), and `410 Gone` (expired/revoked).
- [ ] **Task 3.3:** Implement transactional `POST /api/clarity/:token/submit` (`SELECT ... FOR UPDATE`) to promote answered items to `CONFIRMED`, log `[Clarity Link]` provenance, and recompute `readinessScore`.

## Phase 4: Speech-to-Text Fallback & Multi-Language QA
- [ ] **Task 4.1:** Implement `POST /api/speech/transcribe` with 5MB / 60s validation using Gemini multimodal audio input.
- [ ] **Task 4.2:** Test `POST /api/briefs/audit` on 10+ messy prompts (English, Tamil, Hindi, Arabic RTL, vague single-line requests) to confirm 100% quote verification and zero fabricated defaults.

## Phase 5: Round 3 — Baseline Lock & Scope Creep Guard
- [ ] **Task 5.1:** Implement `POST /api/briefs/:id/lock` storing SHA-256 hashed immutable `baseline_snapshots`.
- [ ] **Task 5.2:** Implement `scopeGuard.service.ts` + `POST /api/briefs/:id/scope-check` with dual-quote verification (`IN_SCOPE`, `GREY_AREA`, `OUT_OF_SCOPE`) and polite Change-Order reply card generation.
