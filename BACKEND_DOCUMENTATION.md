# BriefReady — Backend Documentation & Feature Reference

Comprehensive technical documentation for the **BriefReady Express 5 + TypeScript + PostgreSQL** backend (`backend/`), covering system architecture, the Smart Intent Router, the continuous chat-to-brief engine, SSRF-safe URL reference reading, Vision OCR + fallback, `.docx` export + Change-Order addendums, version history/diff/rollback, cross-device accounts & collaborators, real-time SSE sync, database schema (`001`–`009`), REST/SSE APIs, and automated verification tests.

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
8. **Multi-Round Clarity Link History & Client-Signed Change-Order Links ([clarityLink.service.ts](backend/src/services/clarityLink.service.ts), [clarity.controller.ts](backend/src/controllers/clarity.controller.ts))**
   - Supports 1-to-many Clarity Links per project (`#1`, `#2`, ...) with `ACTIVE`, `SUBMITTED`, `REVOKED`, and computed `EXPIRED` statuses, plus manual link revocation (`POST /api/projects/:projectId/clarity/:linkId/revoke`).
   - Supports `link_type: 'change_order'` links (`POST /api/projects/:projectId/change-orders/publish`) translated into `en`/`ta`/`hi`; client submission appends `CO-N` to `locked_snapshot` / `brief_data.changeOrders[]`, logs a chat system message, and renders **Section 6: Change-Order Addendum** in `.docx` exports.
9. **Live Website URL Reference Reader ([urlReference.service.ts](backend/src/services/urlReference.service.ts))**
   - Detects `http(s)://` URLs in chat messages, enforces SSRF protection (blocks `localhost`, `127.0.0.0/8`, `::1`, private RFC1918/link-local CIDRs, and non-HTTP protocols), bounds redirects (`<= 3`), timeout (`5s`), and payload (`150 KB`), and feeds observed sections into unconfirmed Clarity Link pills without ever auto-confirming scraped content.
10. **Brief Version History, Diff & Rollback ([versionHistory.service.ts](backend/src/services/versionHistory.service.ts))**
    - Records `brief_versions` snapshots on mutations; exposes list (`GET /versions`), structured item/exclusion/readiness diff (`GET /versions/compare`), and draft-only rollback (`POST /versions/:version/rollback`, `409 BASELINE_LOCKED` if locked).
11. **Cross-Device Accounts, Collaborators, Shared Chat & Real-Time SSE ([auth.service.ts](backend/src/services/auth.service.ts), [sseHub.service.ts](backend/src/services/sseHub.service.ts), [session.ts](backend/src/middleware/session.ts))**
    - `/api/auth/{register,login,logout,me}` with `crypto.scrypt` hashing and HMAC-signed `br_auth` cookie + `X-BriefReady-Auth` header; automatically migrates guest `br_session` projects on sign-in.
    - Team invites (`POST /api/projects/:projectId/invites`, `POST /api/projects/join/:token`), collaborator management (`GET /collaborators`, `DELETE /collaborators/:userId`), strict `401 AUTH_REQUIRED` / `403 FORBIDDEN_COLLABORATOR` enforcement on owned projects, and `sender_user_id` / `sender_name` message attribution.
    - Real-time SSE (`GET /api/projects/:projectId/events`) broadcasting `project_updated`, `brief_updated`, `chat_created`, `message_created`, and `collaborators_updated` events.
12. **iOS-Compatible Session Handling & Security Guards ([session.ts](backend/src/middleware/session.ts), [app.ts](backend/src/app.ts))**
    - Reads `br_session` cookie first and falls back to `X-BriefReady-Session` header (same HMAC-SHA256 verification). Sets both `Set-Cookie` and `X-BriefReady-Session` on active/new sessions, with CORS `allowedHeaders` and `exposedHeaders` configured.
    - Includes `saaras:v4` STT (`<= 60s`), `multer` memory upload (`<= 3` files, `5 MB` each), `8,000`/`2,000` char caps, sliding-window rate limiters, optional `ADAPTION_VISION_FALLBACK_MODEL`, and optional Cloudflare Turnstile verification.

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
    │   └── migrations/001..009_*.sql    # users, projects, collaborators, invites, chats, messages, brief_versions, clarity_links, provenance_logs
    ├── middleware/
    │   ├── errorHandler.ts              # AppError, Zod formatting & JSON error envelope
    │   ├── rateLimiter.ts               # Audit & Clarity submit rate limiters
    │   ├── securityGuard.ts             # Char caps, AI rate limiter, Turnstile guard
    │   ├── session.ts                   # Signed br_session/br_auth cookies + X-BriefReady-Session/Auth header fallbacks
    │   └── upload.ts                    # Multer memoryStorage (max 3 files, 5MB)
    ├── routes/                          # attachments, auth, briefs, clarity, projects, speech
    ├── schemas/                         # audit, clarity, project, speech Zod 4 schemas
    └── services/
        ├── adaptionClient.ts            # Responses API, selective retry, Vision OCR + fallback model
        ├── attachment.service.ts        # PDF / DOCX / TXT / Vision OCR with unverified fallback
        ├── auditStream.service.ts       # Streaming audit prompt, verifier & MISSING synthesis
        ├── auth.service.ts              # scrypt registration/login, guest project migration
        ├── continuousChat.service.ts    # Context-aware intent router (incl. version/diff chat_qa), 3-mode brief patch (with recent URL scan forwarding & stale formattedDocument invalidation) & scope guard
        ├── docxExport.service.ts        # Real binary .docx generator + Change-Order Addendum
        ├── clarityLink.service.ts       # Multi-round Clarity & Change-Order prep, history & sync
        ├── clarityTranslation.service.ts# EN/TA/HI translation
        ├── readinessAndLinter.ts        # Rubric, conditional archetype checks, Readiness v2, cascade dedup
        ├── scopeGuard.service.ts        # Filler filter, exclusion matcher, 3-option Change-Order replies
        ├── sarvamSpeech.service.ts      # Sarvam AI saaras:v4 transcription
        ├── sseHub.service.ts            # Real-time SSE project event broadcaster
        ├── substringVerifier.ts         # Unicode NFC exact, normalized & paraphrased quote matcher
        ├── urlReader.service.ts         # Objective-driven URL pipeline: Firecrawl v2 (/v2/scrape, /v2/search) + Vision + cheerio/CSS fallback, SSRF gate, bare www. normalization & 24h cache
        ├── urlReference.service.ts      # SSRF-safe live URL reader & bare www. URL extractor for unconfirmed reference pills
        ├── versionHistory.service.ts    # Brief version snapshots, structured diff & draft rollback
        └── project.repository.ts        # PostgreSQL JSONB (idempotent schema checks) + File/InMemory fallback
```

---

## 3. Database Schema & Serverless Cold-Start Optimization

1. **`001_init.sql` – `011_url_reference_cache.sql`:**
   - **`users`**: `id`, `email (UNIQUE)`, `password_hash`, `name`, `created_at`.
   - **`projects`**: `id`, `session_id`, `user_id (nullable REFERENCES users)`, `title`, `status ('draft'|'locked')`, `version (int)`, `output_language`, `raw_message`, `brief_data (jsonb)`, `locked_snapshot (jsonb)`, `created_at`, `updated_at`.
   - **`project_collaborators` & `project_invites`**: `(project_id, user_id, role)` and 7-day invite tokens (`token`, `project_id`, `created_by`, `expires_at`).
   - **`chats` & `messages`**: `messages` includes `sender_user_id (nullable REFERENCES users)`, `sender_name`, `source_type ('paste'|'dictate'|'ocr'|'instruction'|'clarity_sync')`, and `artifact_meta (jsonb)`.
   - **`brief_versions`**: `id`, `project_id`, `version`, `brief_data (jsonb)`, `summary`, `created_at`.
   - **`clarity_links` & `provenance_logs`**: Multi-round `clarity_links` (`link_type 'clarity'|'change_order'`, `round_number`, `title`, `revoked_at`, `change_order_payload`) and `provenance_logs` (`007_fix_provenance_source_tag.sql` supporting `CLIENT_DELEGATED`, `SCREENSHOT_REFERENCE`, `URL_REFERENCE`, etc.).
   - **`rate_limit_buckets`, `idempotency_keys` & `url_reference_cache` (`010`–`011`)**: Persistent rate-limit/idempotency tables plus 24-hour `url_reference_cache` (`url_hash`, `payload`, `expires_at`, `created_at`).
2. **Idempotent `ensureSchema`:** `PostgresProjectRepository.ensureSchema()` checks `to_regclass('public.projects')` and runs lightweight `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` / `CREATE TABLE IF NOT EXISTS` guards for Round 3 columns when upgrading existing databases.
3. **Dev Fallback:** When `DATABASE_URL` is absent in non-production environments, [index.ts](backend/src/index.ts) mounts `FileBriefRepository` and `FileProjectRepository`.

---

## 4. Complete REST & SSE API Reference

### Health & Multimodal Intake
- `GET /health` / `GET /api/health` -> `{ status: "ok", service: "briefready-backend", phase: 7 }`
- `POST /api/speech/transcribe` -> Multipart `audio` (`<= 60s`, `en-IN | ta-IN | hi-IN`) via Sarvam `saaras:v4`
- `POST /api/attachments/extract` -> Multipart `files` (`<= 3`, `<= 5 MB` each) + optional `context` field -> returns `{ extractedText, sourceType, visualStyleSummary?, visionStatus?, warning? }`

### Auth & Session (`/api/auth`)
- `POST /api/auth/register` -> Creates account (`scrypt`), sets `br_auth` cookie + `X-BriefReady-Auth`, and migrates guest `br_session` projects (`201`).
- `POST /api/auth/login` -> Verifies credentials, sets `br_auth` + `X-BriefReady-Auth`, and migrates guest `br_session` projects (`200`).
- `POST /api/auth/logout` -> Clears `br_auth` cookie (`200`).
- `GET /api/auth/me` -> Returns `{ user: { id, email, name } | null }`.

### Workspace Projects, Multi-Chat, Versions & Collaboration (`/api/projects`)

| Method & Endpoint | Middlewares | Responsibility |
|---|---|---|
| `GET /api/projects` | Session / Auth | Lists accessible projects (owned + collaborated) ordered by `updatedAt DESC`. |
| `POST /api/projects` | Session / Auth | Creates a new project + empty `briefData` + initial `"Initial Request"` chat (`201`). |
| `GET /api/projects/:projectId` | Access check (`401`/`403`) | Returns full `WorkspaceProject` (for owned projects, requires signed-in owner or collaborator). |
| `PATCH /api/projects/:projectId` | Access check (`401`/`403`) | Applies inline brief edits; enforces `expectedVersion` (`409 VERSION_CONFLICT`) & `409 BASELINE_LOCKED`; emits `brief_updated`. |
| `DELETE /api/projects/:projectId` | Owner check | Deletes project & cascades (`204`). |
| `POST /api/projects/:projectId/chats` | Access check (`401`/`403`) | Creates an additional chat thread inside the project (`201`); emits `chat_created`. |
| `GET /api/projects/:projectId/chats/:chatId/messages` | Access check (`401`/`403`) | Returns chronological `WorkspaceMessage[]` with `senderUserId` and `senderName`. |
| `POST /api/projects/:projectId/chats/:chatId/message` | `aiLimiter`, `turnstileGuard`, `8000` char cap, Access check | Runs Intent Router + `chat_qa` / Mode A / B / C + SSRF-safe URL reader; emits `message_created` & `brief_updated`. |
| `POST /api/projects/:projectId/lock` | Owner/Access check | Locks `lockedSnapshot`, revokes active Clarity links (`409 OPEN_CRITICAL_COLLISIONS` unless `waiveCritical: true`). |
| `POST /api/projects/:projectId/clarity/publish` | `aiLimiter`, Access check | Saves edited questions/pills, translates into `en`/`ta`/`hi`, publishes 7-day token (`201`). |
| `GET /api/projects/:projectId/clarity/links` | Access check | Lists all Clarity Links for the project (`#1, #2...` with status, signer, and receipt URL). |
| `POST /api/projects/:projectId/clarity/:linkId/revoke` | Access check | Revokes an active Clarity Link without affecting submitted links. |
| `POST /api/projects/:projectId/change-orders/publish` | `aiLimiter`, Access check | Publishes a 3-language client-signed Change-Order link (`link_type: 'change_order'`). |
| `GET /api/projects/:projectId/versions` | Access check | Lists saved `brief_versions` snapshots (`version`, `summary`, `readinessScore`). |
| `GET /api/projects/:projectId/versions/compare` | Access check | Compares `?from=v1&to=v2` (`addedItems`, `removedItems`, `modifiedItems`, `addedExclusions`, `readinessDelta`). |
| `POST /api/projects/:projectId/versions/:version/rollback` | Access check | Restores `brief_data` from snapshot when `status === 'draft'` (`409 BASELINE_LOCKED` if locked). |
| `GET /api/projects/:projectId/events` | Access check | Real-time SSE stream (`project_updated`, `brief_updated`, `chat_created`, `message_created`, `collaborators_updated`). |
| `POST /api/projects/:projectId/invites` | Owner check | Generates a 7-day `/workspace/join/[token]` collaborator invite (`201`). |
| `POST /api/projects/join/:token` | Auth required (`401`) | Idempotently adds signed-in user to `project_collaborators`, emits `collaborators_updated`, returns `{ projectId }`. |
| `GET /api/projects/:projectId/collaborators` | Access check | Lists Owner + Editors (`canManage`, `isGuestProject`). |
| `DELETE /api/projects/:projectId/collaborators/:userId` | Owner check | Removes an editor (`204`) and emits `collaborators_updated`. |
| `GET /api/projects/:projectId/export/docx` | Access check | Compiles and streams Word binary `.docx` (including Section 6 Change-Order Addendum). |

### Public Clarity Link & Legacy Briefs (`/api/clarity` & `/api/briefs`)
- `/api/clarity/:token`: `GET` returns `ACTIVE` questions/translations or immutable `SUBMITTED` receipt; `POST /submit` (`submitLimiter`, `turnstileGuard`) handles `projects` and `briefs` tokens with mandatory signer attestation & vagueness re-check.
- `/api/briefs/*`: Legacy brief audit, SSE stream, Clarity draft/publish, lock, scope-check, and follow-up endpoints.

---

## 5. Environment, Run Commands & Tests

Key variables in [backend/.env.example](backend/.env.example) and [backend/src/config/env.ts](backend/src/config/env.ts): `NODE_ENV`, `PORT` (`4000`), `CORS_ORIGIN`, `PUBLIC_APP_URL`, `DATABASE_URL`, `ADAPTION_API_KEY`, `ADAPTION_BASE_URL` (`https://api.prod.adaptionlabs.ai/api/v1`), `ADAPTION_MODEL` (`deepseek-v4-flash`), `ADAPTION_VISION_MODEL` (`gemma-4-31b-it`), `ADAPTION_VISION_FALLBACK_MODEL` (optional fallback), `ADAPTION_TIMEOUT_MS` (`60000`), `FIRECRAWL_API_KEY` (optional, enables `/v2/scrape` + `/v2/search`), `FIRECRAWL_BASE_URL` (`https://api.firecrawl.dev`), `SARVAM_API_KEY`, `SARVAM_STT_MODEL` (`saaras:v4`), `SESSION_SECRET`, rate limit vars, and `TURNSTILE_SECRET_KEY`.

```powershell
cd d:\hackathon\briefReady\backend
npm run typecheck   # tsc --noEmit (0 errors)
npm run build       # Compile dist/
npm test            # Vitest suite (21 files, 83 tests passing)
npm start           # Run dist/index.js on :4000
```

- **Test Suite (`21` files / `83` tests):**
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
  - `phase13_adversarial_fixes.test.ts` (5) — Pivot `resolve_item_ids` guard, locked polite scope-creep routing, multi-stakeholder `SCOPE_CONTRADICTION`, confirmed item edits
  - `phase13_reference_routing.test.ts` (3) — Reference intent classification & unverified reference routing
  - `phase14_clarity_history.test.ts` (2) — Multi-round Clarity Link history, revocation & lock behavior
  - `phase14_url_reference.test.ts` (3) — SSRF protection, bounded URL fetch & unconfirmed pill extraction
  - `phase15_collaborators.test.ts` (4) — Collaborator list, idempotent join, owner-only removal & `403` revocation
  - `phase15_round3_backend.test.ts` (1) — Version diff/rollback, Change-Order sign-off + `.docx` addendum, auth + guest migration, SSE
  - `phase16_production_upgrades.test.ts` (3) — Collaborator invites, `409` conflict + SSE, Vision fallback, SSRF
  - `phase16_shared_chat_sync.test.ts` (1) — Shared chat attribution, auth gate & SSE sync
  - `phase17_concurrency_and_idempotency.test.ts` (5) — Idempotency-Key replay, concurrent chat/Clarity merge & lock race
  - `phase18_round3_comprehensive.test.ts` (5) — Version snapshots/restore, Change-Order approve/decline & cross-device SSE
  - `phase19_objective_url_extraction.test.ts` (18) — Objective-Driven URL Pipeline (SSRF gate, Firecrawl `/v2/scrape` + `/v2/search`, `cheerio`/CSS fallback, bare `www.` & unlinked brand triggers, 24h cache & Clarity/Brief parity)
  - `phase16_shared_chat_sync.test.ts` (3) — Auth-gated project/chat reads (`401`/`403`), shared chat `senderName` attribution & SSE events
