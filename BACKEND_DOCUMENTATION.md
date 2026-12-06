# BriefReady — Backend Documentation & Feature Reference

Comprehensive technical documentation for the **BriefReady Express 5 + TypeScript + PostgreSQL 16** backend (`backend/`), covering system architecture, project features, the Milestone v2.0 multi-chat continuous brief engine, `.docx` export, database schema, security controls, REST/SSE APIs, and automated verification tests.

---

## 1. Project Feature List (End-to-End Backend Capabilities)

1. **Multi-Chat Workspace Projects & Single Live Brief (`projects`, `chats`, `messages`)**
   - Each project owns **one canonical `brief_data` JSONB document** with optimistic `version` concurrency (`409 VERSION_CONFLICT`), `locked_snapshot`, and **unlimited chat threads** (`Initial Request`, `WhatsApp Follow-ups`, etc.) reading from and updating that same brief.
2. **3-Mode Continuous Chat-to-Brief Engine ([continuousChat.service.ts](backend/src/services/continuousChat.service.ts))**
   - **Mode A (`initial_audit`):** Extracts initial verified requirements, collisions, and rubric coverage from the first client brief.
   - **Mode B (`draft_patch`):** Classifies follow-up replies, freelancer instructions, exclusions, or approver updates (`draftPatchOutputSchema` via `z.toJSONSchema()` + deterministic fallback), applies non-destructive updates, preserves prior values in `provenance_logs`, re-runs `evaluateRubricAndLint`, increments `version`, and returns `changedIds[]`.
   - **Mode C (`locked_scope_guard`):** Once locked, automatically diffs new chat messages against `locked_snapshot` & `explicitExclusions[]`, ignoring conversational greetings (`isConversationalFiller`) and supporting `applyChangeOrder: true`.
3. **Real Binary `.docx` Export ([docxExport.service.ts](backend/src/services/docxExport.service.ts))**
   - Compiles `brief_data` (or `locked_snapshot`) on demand via the `docx` library (`Packer.toBuffer(doc)`) using separate `Paragraph` blocks (no raw `\n` inside `TextRun`), exporting structured tables for Confirmed Scope, Definition of Done, Explicit Exclusions, Open Decisions, and Provenance / Client Receipt.
4. **Zero-Fabrication Streaming Audit & Short-Prompt Synthesis ([auditStream.service.ts](backend/src/services/auditStream.service.ts))**
   - Streams structured LLM output (`deepseek-v4-flash`) over SSE (`POST /api/briefs/audit/stream`) across 7 categories (`DELIVERABLE`, `FEATURE`, `DESIGN`, `CONSTRAINT`, `DATE`, `RESPONSIBILITY`, `RISK`).
   - Materializes explicit `MISSING` items when short 1-sentence prompts emit only `CONFIRMED` item(s) alongside open clarifying questions (`normalizeItemsAndOrphanQuestions`).
5. **3-Tier Deterministic Unicode Substring Quote Verifier ([substringVerifier.ts](backend/src/services/substringVerifier.ts))**
   - Normalizes quotes with `.normalize('NFC')` (preserving Tamil & Hindi diacritics) across `exact`, `normalized`, and `paraphrased` (Dice bigram `>= 0.65`) tiers; ensures `CONFIRMED` items never retain `"To be confirmed"` values and downgrades unverified claims to `UNCLEAR`.
6. **Guardrails v2 Rubric Coverage, Linter & Readiness Engine ([readinessAndLinter.ts](backend/src/services/readinessAndLinter.ts))**
   - Computes fixed 6-dimension `rubricCoverage` (`deliverables`, `features_pages`, `content_ownership`, `timeline`, `budget_revisions`, `definition_of_done`), deterministic `CRITICAL TEMPORAL_PARADOX` and `WARNING UNVERIFIABLE_DONE` checks, and `readinessBreakdown` (`C/(C+U+M)*100 - 15*Crit - 5*Warn`, capped at `79` when `openCriticalCount > 0`).
7. **Two-Step Reviewed Clarity Link (`en` / `ta` / `hi`) & Project Bridge**
   - Scopes questions via `selectOpenQuestionsForBrief` + Forced A/B Trade-Off cards, translates into English, Tamil (`தமிழ்`), and Hindi (`हिन्दी`) while preserving exact English options ([clarityTranslation.service.ts](backend/src/services/clarityTranslation.service.ts)), and bridges `/api/clarity/:token` directly to both `briefs` and `projects` (inserting a `clarity_sync` `system` message into the project's latest chat on client submission).
8. **Client Sign-Off Attestation & Ambiguity Re-Check ([clarity.controller.ts](backend/src/controllers/clarity.controller.ts))**
   - Validates `signerName`, `signerRole`, and `acknowledged === true`, re-checks custom text notes (`TBD`, `ASAP`, LLM check) returning `needs_clarification` without locking the link when ambiguous, and seals immutable Read-Only Receipts.
9. **Baseline Locking with Waiver Audit Trail & Exclusion-First Scope Creep Guard**
   - Blocks lock with `409 OPEN_CRITICAL_COLLISIONS` unless `waiveCritical: true` (`[Manual Waiver]` provenance), ignores conversational greetings (`"Hey quick update"`), matches `explicitExclusions[]` first, and generates 3-option Change-Order replies across `collaborative`, `concise`, and `formal` tones.
10. **Multimodal Intake (Sarvam AI STT + PDF/DOCX/TXT + Vision OCR) & Security Guards**
    - `saaras:v4` STT (`en-IN`, `ta-IN`, `hi-IN`, `<= 60s`), `pdf-parse` / `mammoth` / `gemma-4-31b-it` OCR (`<= 3` files, `5 MB` each), `8,000` / `2,000` char caps, sliding-window rate limiters (`ipKeyGenerator`), optional Cloudflare Turnstile verification, and HMAC-SHA256 signed `br_session` HTTP-only cookies.

---

## 2. Architecture & Directory Layout

```text
backend/
├── api/index.ts                         # Vercel serverless adapter
├── src/
│   ├── index.ts                         # Express bootstrap, PG health probe & FileBrief/FileProject fallback
│   ├── app.ts                           # createApp(): CORS, cookies, /health, /api/{speech,attachments,briefs,projects,clarity}
│   ├── config/env.ts                    # Zod-validated env config & production checks
│   ├── controllers/
│   │   ├── attachments.controller.ts
│   │   ├── briefs.controller.ts         # Legacy /api/briefs/*, SSE stream, evaluateScopeDiff & greeting filter
│   │   ├── clarity.controller.ts        # /api/clarity/:token GET & submit (bridges projects + briefs)
│   │   ├── projects.controller.ts       # /api/projects/* CRUD, multi-chat, continuous message, lock, clarity, .docx
│   │   └── speech.controller.ts
│   ├── db/
│   │   ├── pool.ts / migrate.ts
│   │   └── migrations/
│   │       ├── 001_init.sql             # briefs, clarity_links, provenance_logs
│   │       ├── 002_production_parity.sql# Freelancer Draft & Change Order source tags
│   │       ├── 003_guardrails_v2.sql    # Manual Waiver, Superseded via Clarity Link, Chat Reply Sync tags
│   │       └── 004_workspace_projects.sql # projects, chats, messages + project_id on clarity_links & provenance_logs
│   ├── middleware/
│   │   ├── errorHandler.ts              # AppError, Zod formatting & standard error JSON envelope
│   │   ├── rateLimiter.ts               # Audit & Clarity submit rate limiters
│   │   ├── securityGuard.ts             # 8k/2k char caps, AI rate limiter (60/10m), Turnstile guard
│   │   ├── session.ts                   # Signed br_session HTTP-only cookie & session owner assertions
│   │   └── upload.ts                    # Multer memoryStorage (max 3 files, 5MB)
│   ├── routes/
│   │   ├── attachments.routes.ts
│   │   ├── briefs.routes.ts
│   │   ├── clarity.routes.ts
│   │   ├── projects.routes.ts
│   │   └── speech.routes.ts
│   ├── schemas/
│   │   ├── audit.schema.ts              # Audit items, rubric, collisions, exclusions, acceptance, ScopeGuard schemas
│   │   ├── clarity.schema.ts            # Submission answers, sign-off attestation & translations
│   │   ├── project.schema.ts            # WorkspaceProject, Chat, Message, PatchProjectBody, SendProjectMessageBody
│   │   └── speech.schema.ts
│   └── services/
│       ├── adaptionClient.ts            # Adaption Labs Responses API, SSE streaming, Vision OCR, buildFlatJsonSchema
│       ├── attachment.service.ts        # PDF / DOCX / TXT / image OCR extraction
│       ├── auditStream.service.ts       # Streaming audit prompt, verifier & orphan-question MISSING synthesis
│       ├── brief.repository.ts          # BriefRepository interface & PostgresBriefRepository
│       ├── fileBrief.repository.ts      # Dev fallback (.briefready-backend-store.json)
│       ├── project.repository.ts        # ProjectRepository, PostgresProjectRepository, FileProjectRepository, InMemoryProjectRepository
│       ├── continuousChat.service.ts    # 3-Mode Chat-to-Brief Engine (initial_audit | draft_patch | locked_scope_guard)
│       ├── docxExport.service.ts        # Real binary .docx generator (docx Packer.toBuffer)
│       ├── clarityLink.service.ts       # Question preparation, custom vagueness check, reply sync
│       ├── clarityTranslation.service.ts# EN/TA/HI translation + option-preserving reconciliation
│       ├── readinessAndLinter.ts        # 6-dim rubric, Readiness v2, TEMPORAL_PARADOX, UNVERIFIABLE_DONE, selectOpenQuestionsForBrief
│       ├── sarvamSpeech.service.ts      # Sarvam AI saaras:v4 transcription + 60s duration guard
│       └── substringVerifier.ts         # Unicode NFC exact, normalized & paraphrased quote matcher
└── tests/
    ├── helpers/inMemoryRepo.ts
    ├── phase1.test.ts ... phase6_guardrails_v2.test.ts
    └── phase7_workspace_projects.test.ts
```

---

## 3. Database Schema & Migrations

1. **`001_init.sql` – `003_guardrails_v2.sql`:** Core `briefs`, `clarity_links`, and `provenance_logs` tables (expanding `source_tag` CHECK to `'Original Request'`, `'Clarity Link'`, `'Manual Edit'`, `'Freelancer Draft'`, `'Change Order'`, `'Manual Waiver'`, `'Superseded via Clarity Link'`, `'Chat Reply Sync'`).
2. **`004_workspace_projects.sql`:**
   - **`projects`**: `id`, `session_id`, `title`, `status ('draft'|'locked')`, `version (int)`, `output_language`, `raw_message`, `brief_data (jsonb)`, `locked_snapshot (jsonb)`, `created_at`, `updated_at`.
   - **`chats`**: `id`, `project_id REFERENCES projects ON DELETE CASCADE`, `title`, `created_at`, `updated_at`.
   - **`messages`**: `id`, `chat_id REFERENCES chats ON DELETE CASCADE`, `role ('user'|'assistant'|'system')`, `content`, `source_type ('paste'|'dictate'|'ocr'|'instruction'|'clarity_sync')`, `artifact_meta (jsonb)`, `created_at`.
   - **`clarity_links` & `provenance_logs`:** `brief_id` made nullable and `project_id REFERENCES projects ON DELETE CASCADE` added for unified token/provenance lookup.
3. **Dev Fallback Parity:** When PostgreSQL is offline in non-production environments, [index.ts](backend/src/index.ts) mounts `FileBriefRepository` (`.briefready-backend-store.json`) and `FileProjectRepository` (`.briefready-projects-store.json`).

---

## 4. Complete REST & SSE API Reference

### Health & Multimodal Intake
- `GET /health` -> `{ status: "ok", service: "briefready-backend", phase: 4 }`
- `POST /api/speech/transcribe` -> Multipart `audio` (`<= 60s`, `en-IN | ta-IN | hi-IN`) via Sarvam `saaras:v4`
- `POST /api/attachments/extract` -> Multipart `files` (`<= 3`, `<= 5 MB` each) `.pdf`, `.docx`, `.txt`, `.png/.jpg/.webp`

### Workspace Projects & Multi-Chat (`/api/projects`)

| Method & Endpoint | Middlewares | Responsibility |
|---|---|---|
| `GET /api/projects` | Session cookie | Lists all owned projects (`ProjectSummary[]`) ordered by `updatedAt DESC`. |
| `POST /api/projects` | Session cookie | Creates a new project + empty `briefData` + initial `"Initial Request"` chat (`201`). |
| `GET /api/projects/:projectId` | Owner check | Returns full `WorkspaceProject` (including `briefData`, `chats`, `provenanceLogs`, `activeClarityLink`, `clarityReceipt`). |
| `PATCH /api/projects/:projectId` | Owner check | Applies inline brief edits; enforces `expectedVersion` (`409 VERSION_CONFLICT` with `latestProject`) & `409 BASELINE_LOCKED`. |
| `DELETE /api/projects/:projectId` | Owner check | Deletes project & cascades chats, messages, links, provenance (`204`). |
| `POST /api/projects/:projectId/chats` | Owner check | Creates an additional chat thread inside the project (`201`). |
| `GET /api/projects/:projectId/chats/:chatId/messages` | Owner check | Returns chronological `WorkspaceMessage[]` for the chat. |
| `POST /api/projects/:projectId/chats/:chatId/message` | `aiLimiter`, `turnstileGuard`, `8000` char cap, Owner check | Runs Mode A / B / C continuous engine; updates `briefData`, increments `version`, persists user + assistant messages, returns `{ userMessage, assistantMessage, project, briefData, version, changedIds }`. |
| `POST /api/projects/:projectId/lock` | Owner check | Locks `lockedSnapshot`, revokes active Clarity links, posts system chat message (`409 OPEN_CRITICAL_COLLISIONS` unless `waiveCritical: true`). |
| `POST /api/projects/:projectId/clarity/publish` | `aiLimiter`, Owner check | Saves edited questions/pills, translates into `en`/`ta`/`hi`, publishes 7-day token (`201`). |
| `GET /api/projects/:projectId/export/docx` | Owner check | Compiles and streams real Word binary `.docx` (`Packer.toBuffer`). |

### Legacy Briefs & Public Clarity Link (`/api/briefs` & `/api/clarity`)
- `/api/briefs`: `GET /`, `POST /audit`, `POST /audit/stream` (SSE), `GET /:id`, `PATCH /:id`, `DELETE /:id`, `POST /:id/clarity/draft` (exempt from `aiLimiter`), `PATCH /:id/clarity/publish`, `POST /:id/clarity-link`, `POST /:id/sync-reply`, `POST /:id/lock`, `POST /:id/scope-check` (`/scope-creep`), `GET /:id/scope-checks`, `POST /:id/followups`.
- `/api/clarity/:token`: `GET` returns `ACTIVE` questions/translations or immutable `SUBMITTED` receipt; `POST /submit` (`submitLimiter`, `turnstileGuard`) handles both legacy `briefs` and `projects` tokens with mandatory signer attestation & vagueness re-check.

---

## 5. Environment, Run Commands & Tests

Key variables in [backend/.env.example](backend/.env.example): `NODE_ENV`, `PORT` (`4000`), `CORS_ORIGIN`, `PUBLIC_APP_URL`, `DATABASE_URL`, `ADAPTION_API_KEY`, `ADAPTION_MODEL` (`deepseek-v4-flash`), `ADAPTION_VISION_MODEL` (`gemma-4-31b-it`), `SARVAM_API_KEY`, `SESSION_SECRET`, `AUDIT_RATE_LIMIT_MAX` (`10`), `AI_RATE_LIMIT_MAX` (`60`), `CLARITY_SUBMIT_RATE_LIMIT_MAX` (`15`), `TURNSTILE_SECRET_KEY`.

```powershell
cd d:\hackathon\briefReady\backend
npm run typecheck   # tsc --noEmit
npm run build       # Compile dist/
npm test            # Vitest suite (7 files, 21 tests passing)
npm start           # Run dist/index.js on :4000
```

- **Test Suite (`7` files / `21` tests):** `phase1.test.ts` (4), `phase2.test.ts` (4), `phase3.test.ts` (4), `phase4.test.ts` (2), `phase5_production_routes.test.ts` (1), `phase6_guardrails_v2.test.ts` (5), `phase7_workspace_projects.test.ts` (1 full multi-chat + Clarity sync + ScopeGuard + `.docx` binary test).
