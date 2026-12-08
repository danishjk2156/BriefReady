# BriefReady — Backend Documentation & Feature Reference

Comprehensive technical documentation for the **BriefReady Express 5 + TypeScript + PostgreSQL** backend (`backend/`), covering system architecture, the Smart Intent Router, the continuous chat-to-brief engine, Vision OCR + visual style extraction, `.docx` export, database schema, iOS-compatible session handling, REST/SSE APIs, and automated verification tests.

---

## 1. Project Feature List (Backend Capabilities)

1. **Multi-Chat Workspace Projects & Single Live Brief (`projects`, `chats`, `messages`)**
   - Each project owns **one canonical `brief_data` JSONB document** with optimistic `version` concurrency (`409 VERSION_CONFLICT`), `locked_snapshot`, and **unlimited chat threads** (*Initial Request*, *WhatsApp Follow-ups*, etc.) reading from and updating that same brief.
2. **Smart Intent Router & 4-Mode Continuous Chat Engine ([continuousChat.service.ts](backend/src/services/continuousChat.service.ts))**
   - **`classifyMessageIntent`:** Deterministic fast-path for greetings/acknowledgements, WhatsApp/email pastes, and edit commands, plus lightweight LLM classification when ambiguous.
   - **`chat_qa`:** Answers casual greetings or questions about the brief using `project.briefData` as context without mutating `brief_data`, `raw_message`, or bumping `version`.
   - **Mode A (`initial_audit`):** Extracts initial verified requirements, collisions, and rubric coverage from the first client brief.
   - **Mode B (`draft_patch`):** Passes `openItems` (`UNCLEAR`/`MISSING` with exact `id`, `category`, `label`) to the patch prompt so follow-ups update existing open items by `item_id` instead of creating duplicates; runs single-slot dimension matching + `cascadeResolveOverlappingDimensionItems` so resolved questions disappear immediately.
   - **Mode C (`locked_scope_guard`):** Once locked, automatically diffs new client scope requests against `locked_snapshot` & `explicitExclusions[]`, ignoring conversational greetings and supporting `applyChangeOrder: true`.
3. **Vision OCR, Visual Design Cue Extraction & Graceful Degradation ([adaptionClient.ts](backend/src/services/adaptionClient.ts), [attachment.service.ts](backend/src/services/attachment.service.ts))**
   - Logs exact upstream HTTP status, model name, and body snippet on failures; retries **only** transient errors (`429`, `500`, `502`, `503`, `504`, network errors, `AbortError` timeouts) and fails fast on non-retryable `4xx` (`400`, `401`, `403`, `404`, `413`).
   - When the user's upload context mentions `"reference"`, `"inspiration"`, `"design"`, or `"style"`, `extractTextFromImage` (`gemma-4-31b-it`, `max_output_tokens: 1024`, `25s` timeout cap) returns both `extractedText` and a 2–3 sentence `visualStyleSummary`, which `continuousChat.service.ts` records under `Design style / inspiration` tagged `[Screenshot Reference]`.
   - If Vision OCR is unavailable, `extractSingleAttachment` returns `{ extractedText: '', sourceType: 'image', visionStatus: 'unverified', warning: '...' }` so chat never blocks.
4. **Real Binary `.docx` Export ([docxExport.service.ts](backend/src/services/docxExport.service.ts))**
   - Compiles `brief_data` (or `locked_snapshot`) on demand via the `docx` library (`Packer.toBuffer(doc)`) using separate `Paragraph` blocks, exporting Confirmed Scope, Definition of Done, Explicit Exclusions, Open Decisions, and Provenance / Client Receipt.
5. **Zero-Fabrication Streaming Audit & 3-Tier Quote Verifier ([auditStream.service.ts](backend/src/services/auditStream.service.ts), [substringVerifier.ts](backend/src/services/substringVerifier.ts))**
   - Streams structured LLM output (`deepseek-v4-flash`) over SSE (`POST /api/briefs/audit/stream`) across 8 categories (`DELIVERABLE`, `FEATURE`, `DESIGN`, `TECHNICAL`, `CONSTRAINT`, `DATE`, `RESPONSIBILITY`, `RISK`).
   - Normalizes quotes with `.normalize('NFC')` across `exact`, `normalized`, and `paraphrased` (Dice bigram `>= 0.65`) tiers; downgrades unverified claims to `UNCLEAR`.
6. **Guardrails v2 Rubric, Conditional Archetypes & Zero-Penalty Technical Rule ([readinessAndLinter.ts](backend/src/services/readinessAndLinter.ts))**
   - Computes fixed 6-dimension `rubricCoverage` plus applicable archetype dimensions. For `PORTFOLIO_BROCHURE`, `domain_hosting` is mandatory while `lead_form_routing` is injected **only** when a contact/inquiry form or lead capture is explicitly mentioned.
   - `TECHNICAL` `MISSING` items never penalize readiness (`effectiveItems` filter).
   - Runs `TEMPORAL_PARADOX` (`CRITICAL`, `-15%`, `79%` cap) and `UNVERIFIABLE_DONE` (`WARNING`, `-5%`) checks.
7. **Two-Step Reviewed Clarity Link (`en` / `ta` / `hi`) & Sign-Off Attestation ([clarityLink.service.ts](backend/src/services/clarityLink.service.ts), [clarity.controller.ts](backend/src/controllers/clarity.controller.ts))**
   - Translates questions and pills into `en`, `ta`, and `hi`, supports `delegatedToFreelancer` (`CLIENT_DELEGATED`), re-checks ambiguous custom notes (`needs_clarification`), and bridges `/api/clarity/:token` directly to `projects` (inserting a `clarity_sync` `system` message).
8. **iOS-Compatible Session Handling & Security Guards ([session.ts](backend/src/middleware/session.ts), [app.ts](backend/src/app.ts))**
   - Reads `br_session` cookie first and falls back to `X-BriefReady-Session` header (same HMAC-SHA256 verification). Sets both `Set-Cookie` and `X-BriefReady-Session` on active/new sessions, with CORS `allowedHeaders` and `exposedHeaders` configured.
   - Includes `saaras:v4` STT (`<= 60s`), `multer` memory upload (`<= 3` files, `5 MB` each), `8,000`/`2,000` char caps, sliding-window rate limiters, and optional Cloudflare Turnstile verification.

---

## 2. Architecture & Directory Layout

```text
backend/
├── api/index.ts                         # Vercel serverless adapter
└── src/
    ├── index.ts                         # Express bootstrap, PG health probe & File fallback
    ├── app.ts                           # createApp(): CORS (with X-BriefReady-Session), cookies, /health, /api/*
    ├── config/env.ts                    # Zod-validated env config & production checks
    ├── controllers/
    │   ├── attachments.controller.ts    # Multipart extract + optional context hint
    │   ├── briefs.controller.ts         # /api/briefs/* & SSE stream
    │   ├── clarity.controller.ts        # /api/clarity/:token GET & submit
    │   ├── projects.controller.ts       # /api/projects/* CRUD, chat, lock, clarity, .docx
    │   └── speech.controller.ts         # /api/speech/transcribe
    ├── db/
    │   ├── pool.ts / migrate.ts
    │   └── migrations/001..004_*.sql    # projects, chats, messages, clarity_links, provenance_logs
    ├── middleware/
    │   ├── errorHandler.ts              # AppError, Zod formatting & JSON error envelope
    │   ├── rateLimiter.ts               # Audit & Clarity submit rate limiters
    │   ├── securityGuard.ts             # Char caps, AI rate limiter, Turnstile guard
    │   ├── session.ts                   # Signed br_session cookie + X-BriefReady-Session header fallback
    │   └── upload.ts                    # Multer memoryStorage (max 3 files, 5MB)
    ├── routes/                          # attachments, briefs, clarity, projects, speech
    ├── schemas/                         # audit, clarity, project, speech Zod 4 schemas
    └── services/
        ├── adaptionClient.ts            # Responses API, selective retry, Vision OCR + visualStyleSummary
        ├── attachment.service.ts        # PDF / DOCX / TXT / Vision OCR with unverified fallback
        ├── auditStream.service.ts       # Streaming audit prompt, verifier & MISSING synthesis
        ├── continuousChat.service.ts    # Intent router + 3-mode brief patch / scope guard
        ├── docxExport.service.ts        # Real binary .docx generator
        ├── clarityLink.service.ts       # Question prep, vagueness check, formattedDocument & reply sync
        ├── clarityTranslation.service.ts# EN/TA/HI translation
        ├── readinessAndLinter.ts        # Rubric, conditional archetype checks, Readiness v2, cascade dedup
        ├── scopeGuard.service.ts        # Filler filter, exclusion matcher, 3-option Change-Order replies
        ├── sarvamSpeech.service.ts      # Sarvam AI saaras:v4 transcription
        ├── substringVerifier.ts         # Unicode NFC exact, normalized & paraphrased quote matcher
        └── project.repository.ts        # PostgreSQL JSONB (skips DDL when projects table exists) + File/InMemory fallback
```

---

## 3. Database Schema & Serverless Cold-Start Optimization

1. **`001_init.sql` – `004_workspace_projects.sql`:**
   - **`projects`**: `id`, `session_id`, `title`, `status ('draft'|'locked')`, `version (int)`, `output_language`, `raw_message`, `brief_data (jsonb)`, `locked_snapshot (jsonb)`, `created_at`, `updated_at`.
   - **`chats`**: `id`, `project_id REFERENCES projects ON DELETE CASCADE`, `title`, `created_at`, `updated_at`.
   - **`messages`**: `id`, `chat_id REFERENCES chats ON DELETE CASCADE`, `role ('user'|'assistant'|'system')`, `content`, `source_type ('paste'|'dictate'|'ocr'|'instruction'|'clarity_sync')`, `artifact_meta (jsonb)`, `created_at`.
   - **`clarity_links` & `provenance_logs`**: Unified `project_id` and `brief_id` foreign keys.
2. **Fast `ensureSchema`:** `PostgresProjectRepository.ensureSchema()` probes `to_regclass('public.projects')` first and skips runtime DDL when tables already exist.
3. **Dev Fallback:** When `DATABASE_URL` is absent in non-production environments, [index.ts](backend/src/index.ts) mounts `FileBriefRepository` and `FileProjectRepository`.

---

## 4. Complete REST & SSE API Reference

### Health & Multimodal Intake
- `GET /health` / `GET /api/health` -> `{ status: "ok", service: "briefready-backend", phase: 7 }`
- `POST /api/speech/transcribe` -> Multipart `audio` (`<= 60s`, `en-IN | ta-IN | hi-IN`) via Sarvam `saaras:v4`
- `POST /api/attachments/extract` -> Multipart `files` (`<= 3`, `<= 5 MB` each) + optional `context` field -> returns `{ extractedText, sourceType, visualStyleSummary?, visionStatus?, warning? }`

### Workspace Projects & Multi-Chat (`/api/projects`)

| Method & Endpoint | Middlewares | Responsibility |
|---|---|---|
| `GET /api/projects` | Session (`cookie` / `X-BriefReady-Session`) | Lists owned projects (`ProjectSummary[]`) ordered by `updatedAt DESC`. |
| `POST /api/projects` | Session (`cookie` / `X-BriefReady-Session`) | Creates a new project + empty `briefData` + initial `"Initial Request"` chat (`201`). |
| `GET /api/projects/:projectId` | Owner check | Returns full `WorkspaceProject`. |
| `PATCH /api/projects/:projectId` | Owner check | Applies inline brief edits; enforces `expectedVersion` (`409 VERSION_CONFLICT`) & `409 BASELINE_LOCKED`. |
| `DELETE /api/projects/:projectId` | Owner check | Deletes project & cascades (`204`). |
| `POST /api/projects/:projectId/chats` | Owner check | Creates an additional chat thread inside the project (`201`). |
| `GET /api/projects/:projectId/chats/:chatId/messages` | Owner check | Returns chronological `WorkspaceMessage[]`. |
| `POST /api/projects/:projectId/chats/:chatId/message` | `aiLimiter`, `turnstileGuard`, `8000` char cap, Owner check | Runs Intent Router + `chat_qa` / Mode A / B / C; persists user + assistant messages. |
| `POST /api/projects/:projectId/lock` | Owner check | Locks `lockedSnapshot`, revokes active Clarity links (`409 OPEN_CRITICAL_COLLISIONS` unless `waiveCritical: true`). |
| `POST /api/projects/:projectId/clarity/publish` | `aiLimiter`, Owner check | Saves edited questions/pills, translates into `en`/`ta`/`hi`, publishes 7-day token (`201`). |
| `GET /api/projects/:projectId/export/docx` | Owner check | Compiles and streams real Word binary `.docx` (`Packer.toBuffer`). |

### Public Clarity Link & Legacy Briefs (`/api/clarity` & `/api/briefs`)
- `/api/clarity/:token`: `GET` returns `ACTIVE` questions/translations or immutable `SUBMITTED` receipt; `POST /submit` (`submitLimiter`, `turnstileGuard`) handles `projects` and `briefs` tokens with mandatory signer attestation & vagueness re-check.
- `/api/briefs/*`: Legacy brief audit, SSE stream, Clarity draft/publish, lock, scope-check, and follow-up endpoints.

---

## 5. Environment, Run Commands & Tests

Key variables in [backend/.env.example](backend/.env.example): `NODE_ENV`, `PORT` (`4000`), `CORS_ORIGIN`, `PUBLIC_APP_URL`, `DATABASE_URL`, `ADAPTION_API_KEY`, `ADAPTION_BASE_URL` (`https://api.prod.adaptionlabs.ai/api/v1`), `ADAPTION_MODEL` (`deepseek-v4-flash`), `ADAPTION_VISION_MODEL` (`gemma-4-31b-it`), `ADAPTION_TIMEOUT_MS` (`60000`), `SARVAM_API_KEY`, `SARVAM_STT_MODEL` (`saaras:v4`), `SESSION_SECRET`, rate limit vars, and `TURNSTILE_SECRET_KEY`.

```powershell
cd d:\hackathon\briefReady\backend
npm run typecheck   # tsc --noEmit
npm run build       # Compile dist/
npm test            # Vitest suite (10 files, 27 tests passing)
npm start           # Run dist/index.js on :4000
```

- **Test Suite (`10` files / `27` tests):**
  - `phase1.test.ts` (4) — Server, CORS, Multer, rate limiter, error envelope
  - `phase2.test.ts` (4) — Sarvam STT & attachment extraction
  - `phase6_guardrails_v2.test.ts` (5) — Guardrails v2, Clarity 2-step, exclusions
  - `phase7_workspace_projects.test.ts` (2) — Multi-chat projects, continuous patching, Clarity sync, ScopeGuard, `.docx` export
  - `phase8_scopeguard_boundary.test.ts` (1) — ScopeGuard boundary checks
  - `phase9_conditional_and_boutique.test.ts` (1) — Conditional requirements & boutique phrasing
  - `phase10_intent_router.test.ts` (1) — Smart Intent Router (`chat_qa` vs `brief_update` vs `scope_guard`)
  - `phase11_upgrades.test.ts` (2) — Technical zero-penalty, Clarity closure & formatted synthesis
  - `phase11_vision_fallback.test.ts` (3) — Non-retryable `4xx`, transient `503` retry, graceful unverified OCR fallback
  - `phase12_patch_and_archetype.test.ts` (4) — Conditional `PORTFOLIO_BROCHURE` Lead Form rule, `visualStyleSummary` extraction, in-place open item patch & Q2 removal
