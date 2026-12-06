# BriefReady Phase 5 Cross-Stack Integration Audit

**Audit Date:** 2026-12-06  
**Scope:** Cross-stack integration between `d:\hackathon\briefReady\frontend` (Next.js 15) and `d:\hackathon\briefReady\backend` (Express + PostgreSQL / File fallback)  
**Overall Verdict:** **PARTIAL / BLOCKERS PRESENT** — Core intake, SSE audit, 3D Scope Atlas, Clarity Link retrieval/submission, Baseline Lock, ScopeGuard diffing, Speech-to-Text, and Attachment OCR endpoints are wired, **but 4 concrete BLOCKER gaps and 7 WARNING gaps exist in end-to-end state sync, draft/deferral persistence, schema stripping, and proxy/cookie routing.**

---

## 1. Directory & Environment Hygiene

| Check | Status | Evidence |
|---|---|---|
| No nested `frontend/frontend/` folder | **PASS** | `Test-Path "d:\hackathon\briefReady\frontend\frontend"` returned `False`. |
| `frontend/.env.local` & `frontend/.env.example` alignment | **PASS (Dev)** / **GAP (Proxy)** | Both define `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api`, `BACKEND_URL=http://localhost:4000`, `NEXT_PUBLIC_ENABLE_VOICE_FALLBACK=true`. See §2 for proxy conflict if `NEXT_PUBLIC_API_BASE_URL=/api` is used. |
| `backend/.env` alignment | **PASS** | `PORT=4000`, `CORS_ORIGIN=http://localhost:3000,http://127.0.0.1:3000`, `PUBLIC_APP_URL=http://localhost:3000` match frontend ports and Clarity Link base URLs (`backend/src/services/brief.repository.ts:152-155`). |

---

## 2. Next.js Rewrite, CORS & Session Cookie Wiring

### Findings
- **`credentials: 'include'` on all API calls — PASS:**
  - `frontend/src/lib/apiClient.ts:126` (`request`), `:182` (`checkHealth`), `:244` (`createAuditStream`) all pass `credentials: 'include'`.
  - `backend/src/app.ts:39-44` enables `cors({ origin: ..., credentials: true })`.
  - `backend/src/middleware/session.ts:52-58` sets `br_session` as `httpOnly: true`, `sameSite: 'lax'`, `secure: env.NODE_ENV === 'production'`, `path: '/'`.

- **GAP-ENV-01 (WARNING): `NEXT_PUBLIC_API_BASE_URL` bypasses `next.config.ts` `BACKEND_URL` rewrite, and switching to `/api` breaks Express adapters in `apiClient.ts`**
  - **Files:** `frontend/.env.local:1-2`, `frontend/.env.example:2-3`, `frontend/next.config.ts:3-4,26-29`, `frontend/src/lib/apiClient.ts:17-19,174-189,201-215,223-229,340-380`.
  - **Details:** Because `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api`, the browser calls `http://localhost:4000/api/...` directly and never hits the Next.js `beforeFiles` rewrite (`/api/:path* -> ${BACKEND_URL}/api/:path*`). Conversely, if `NEXT_PUBLIC_API_BASE_URL` is changed to `/api` so that `next.config.ts` proxies requests same-origin, `IS_EXTERNAL_BACKEND` (`/^https?:\/\//i.test(API_BASE)`) becomes `false`, causing `apiClient.ts` to:
    1. Return a mocked `{ status: 'ok', service: 'nextjs-local-api', phase: 4 }` from `checkHealth()` (`:175-177`) instead of hitting Express `/health` (which also isn't under `/api/*`).
    2. Disable SSE streaming in `createAuditStream()` (`:227-229`).
    3. Forward `inputMethod: 'sample'` and `outputLanguage: 'same'` directly to Express `POST /api/briefs/audit`, failing `auditRequestSchema` (`400 VALIDATION_ERROR`).
    4. Forward `{ itemEdit: ... }` directly to Express `PATCH /api/briefs/:id`, failing `patchBriefSchema` (`400 VALIDATION_ERROR`).
  - **Cross-site Cookie Impact:** With direct `http://localhost:4000/api`, `http://localhost:3000` -> `http://localhost:4000` works in dev (`localhost` shares site across ports). However, accessing the app via `http://127.0.0.1:3000` (listed in `backend/.env:4` `CORS_ORIGIN`) or deploying frontend and backend on separate domains in production will fail session ownership (`403 FORBIDDEN_SESSION`) because `127.0.0.1` vs `localhost` (and distinct prod domains) are cross-site and `sameSite: 'lax'` (`backend/src/middleware/session.ts:54`) blocks cross-site cookies.

---

## 3. Endpoint-by-Endpoint Integration Audit

| # | Method & Path | Backend Source | Frontend Caller(s) | Status | Notes |
|---|---|---|---|---|---|
| 1 | `GET /health` | `backend/src/app.ts:48-54` | `apiClient.checkHealth()` -> `dashboard/page.tsx:55`, `ScopeAtlasSection.tsx:33` | **PASS** *(with GAP-ENV-01)* | Response `{ status, service, phase }` matches `BackendHealthResponse`. |
| 2 | `GET /api/briefs` | `briefs.routes.ts:20`, `briefs.controller.ts:149-155` | `apiClient.listBriefs()` -> `dashboard/page.tsx:67`, `brief/[id]/page.tsx:94` | **PASS** *(WARNING in File fallback)* | `PostgresBriefRepository` returns `[]` if no cookie. `FileBriefRepository` (`fileBrief.repository.ts:198`) uses `!sessionId \|\| b.sessionId === sessionId`, leaking other sessions' briefs to `/dashboard` when no cookie exists yet, which then 403 on click. |
| 3 | `POST /api/briefs/audit` | `briefs.routes.ts:21`, `briefs.controller.ts:157-185` | `apiClient.createAudit()` -> `ScopeAtlasSection.tsx:55` | **PASS** *(with GAP-TYPE-01, GAP-LANG-01)* | Normalizes `'sample' -> 'paste'` and unsupported output languages to `'en'` when `IS_EXTERNAL_BACKEND` is true. |
| 4 | `POST /api/briefs/audit/stream` | `briefs.routes.ts:22`, `briefs.controller.ts:187-238` | `apiClient.createAuditStream()` -> `dashboard/page.tsx:145`, `new/page.tsx:110` | **PASS** *(with GAP-ERR-01)* | SSE events `chunk`, `verified`, `error` match parser at `apiClient.ts:280-303`. Missing `Retry-After` parsing on HTTP 429 (`apiClient.ts:254-266`). |
| 5 | `GET /api/briefs/:id` | `briefs.routes.ts:23`, `briefs.controller.ts:240-248` | `apiClient.getBrief()` -> `useBriefSync.ts:10` -> `brief/[id]/page.tsx:79`, `guard/page.tsx:35` | **GAP (BLOCKER)** | Response omits `clarityReceipt`, and post-Clarity-Link-submit responses still contain answered `questions` (see **GAP-SYNC-01**). |
| 6 | `PATCH /api/briefs/:id` | `briefs.routes.ts:24`, `briefs.controller.ts:250-256` | `apiClient.patchBrief()` -> `brief/[id]/page.tsx:190,205,231,254,274,289` | **GAP (BLOCKER)** | Breaks Freelancer Draft provenance/tier (`GAP-DRAFT-01`), Leave Undecided deferral (`GAP-DEFER-01`), and strips `confirmationState`/`dependsOn`/`whyItMatters`/`deferred`/`isFollowUp`/`relatedItemId` (`GAP-SCHEMA-01`). |
| 7 | `DELETE /api/briefs/:id` | `briefs.routes.ts:25`, `briefs.controller.ts:258-263` | `apiClient.deleteBrief()` -> `brief/[id]/page.tsx:344` | **PASS** | Backend returns `204`; `apiClient.ts:163-165` handles `204` cleanly. |
| 8 | `POST /api/briefs/:id/clarity-link` | `briefs.routes.ts:26`, `briefs.controller.ts:265-283` | `apiClient.generateClarityLink()` -> `brief/[id]/page.tsx:317` | **PASS** *(with GAP-DRAFT-01 & Modal UX)* | Returns `{ token, url, status, expiresAt, questionCount }`. Fails with `400 NO_OPEN_QUESTIONS` if questions were deleted by `handleInterviewSave`. `ClarityLinkModal.tsx:50-67` also hides "Generate" once `status === 'SUBMITTED'`. |
| 9 | `POST /api/briefs/:id/lock` | `briefs.routes.ts:27`, `briefs.controller.ts:285-293` | `apiClient.lockBrief()` -> `brief/[id]/page.tsx:330`, `guard/page.tsx:86` | **PASS** | Returns locked `BriefDetail` with `isLocked: true`, `lockedAt`, revokes active Clarity Links. |
| 10 | `POST /api/briefs/:id/scope-check` | `briefs.routes.ts:28`, `briefs.controller.ts:295-309` | `apiClient.checkScopeCreep()` -> `guard/page.tsx:107` | **PASS** *(with GAP-HIST-01)* | Payload `{ newMessage }` and response `ScopeCheckResult` match `ScopeDiffCard` / `ChangeOrderReplyCard` / `scopeCheckToAtlas`. |
| 11 | `GET /api/briefs/:id/scope-checks` | `briefs.routes.ts:29`, `briefs.controller.ts:311-319` | `apiClient.getScopeChecks()` (`apiClient.ts:415-423`) — **no UI caller** | **GAP (ORPHAN UI CALLER)** | `apiClient.getScopeChecks` is exported and wired to `/api/briefs/:id/scope-checks`, but `guard/page.tsx:46` reads `brief.scopeChecks` from `GET /api/briefs/:id` instead; no page calls `getScopeChecks()`. |
| 12 | `POST /api/briefs/:id/followups` | `briefs.routes.ts:30`, `briefs.controller.ts:321-364` | `apiClient.requestFollowUps()` -> `brief/[id]/page.tsx:215` | **PASS** *(note `isFollowUp` stripped)* | Returns `{ questions, addedCount, engine: 'rules' }`. |
| 13 | `GET /api/clarity/:token` | `clarity.routes.ts:17`, `clarity.controller.ts:21-25` | `apiClient.getClarityLink()` -> `app/c/[token]/page.tsx:52` | **PASS** | Returns 3-language `translations`, `questions`, `status`, `receipt` (when submitted), and `404`/`410` handled by `ExpiredLinkView`. |
| 14 | `POST /api/clarity/:token/submit` | `clarity.routes.ts:18`, `clarity.controller.ts:27-33` | `apiClient.submitClarityLink()` -> `app/c/[token]/page.tsx:148` | **PASS** *(downstream sync BLOCKER in #5)* | Accepts `{ questionId, itemId, value, answer, isCustom, language }`, matches `clarityAnswerByQuestionSchema`, returns `{ status, briefId, submittedAt, updatedItemCount, receipt }`. |
| 15 | `POST /api/speech/transcribe` | `speech.routes.ts:11`, `speech.controller.ts:11-30` | `apiClient.transcribeAudio()` -> `useSpeechToText.ts:200` -> `VoiceInputButton.tsx` | **PASS** *(with Safari MIME & Next-fallback WARNING)* | Multipart `audio` + `languageCode` (`en-IN`\|`ta-IN`\|`hi-IN`). Only invoked in `fallback` mode when browser lacks Web Speech API. |
| 16 | `POST /api/attachments/extract` | `attachments.routes.ts:11`, `attachments.controller.ts:10-36` | `apiClient.extractAttachments()` -> `AttachmentUploader.tsx:75` -> `new/page.tsx:323`, `dashboard/page.tsx:286` | **PASS** | Multipart `files` (max 3, 5MB) matches `memoryUpload.any()`; response `{ extractedText, sourceType }` matches `AttachmentExtractResponse`. |

---

## 4. Detailed Blocker & Warning Findings

### Blockers (Break E2E User Flows)

1. **GAP-SYNC-01 [BLOCKER] — Clarity Link submission does not clear answered `questions` or `unsettledDecisions`, nor populate `clarityReceipt` on `BriefDetail`**
   - **Backend:** `backend/src/services/brief.repository.ts:783-843` (`PostgresBriefRepository.submitClarityAnswers`), `backend/src/services/fileBrief.repository.ts:472-493` (`FileBriefRepository.submitClarityAnswers`), `backend/src/services/brief.repository.ts:193-228` (`assembleBriefDetail`), `backend/src/schemas/audit.schema.ts:206-224` (`BriefDetail`).
   - **Frontend:** `frontend/src/hooks/useBriefSync.ts:7-32`, `frontend/src/app/brief/[id]/page.tsx:718-735`, `frontend/src/app/dashboard/page.tsx:90,108-123`, `frontend/src/lib/atlas/briefToAtlas.ts:26-29,113-132`, `frontend/src/lib/journey/steps.ts:42-46`.
   - **Impact:** After a client submits `/c/:token`, `submitClarityAnswers` updates `audit_payload.items` and `audit_payload.checklist`, **but leaves `audit_payload.questions` and `audit_payload.unsettledDecisions` untouched**. When `useBriefSync` polls `GET /api/briefs/:id` (every 5s), the workspace still displays already-answered questions in `ClarificationInterview`, `/dashboard` still counts them in `Open Decisions` and `Pending Decision Queue`, 3D Atlas still renders question nodes for confirmed items, and `JourneyRail` never marks the `Questions` step complete. Additionally, `assembleBriefDetail` never attaches `clarityReceipt` to `BriefDetail` (only `clarity_links` summary without `client_answers` is returned).

2. **GAP-DRAFT-01 [BLOCKER] — "Save Draft Answer" (`asAssumption: true`) drops `Freelancer Draft` provenance, `FREELANCER_ASSUMPTION` state, and deletes the open question needed for Clarity Link**
   - **Frontend:** `frontend/src/app/brief/[id]/page.tsx:204-228` (`handleInterviewSave`), `frontend/src/lib/apiClient.ts:340-380` (`patchBrief`), `frontend/src/components/workspace/AuditItemCard.tsx:82-85`, `frontend/src/lib/atlas/briefToAtlas.ts:12-15`.
   - **Backend:** `backend/src/services/brief.repository.ts:381-393,424-433` (`patchBrief`), `backend/src/db/migrations/001_init.sql:34-35` (`provenance_logs.source_tag` CHECK constraint).
   - **Impact:**
     1. `apiClient.ts:353-360` sets `provenance.source: 'Manual Edit'` (never `'Freelancer Draft'`) and omits `confirmationState: 'FREELANCER_ASSUMPTION'`.
     2. `brief.repository.ts:387,428` unconditionally overwrites `provenance.source` to `'Manual Edit'` and writes `'Manual Edit'` into `provenance_logs`. Moreover, `001_init.sql:34-35` restricts `provenance_logs.source_tag` to `('Original Request', 'Clarity Link', 'Manual Edit')`, excluding `'Freelancer Draft'` and `'Change Order'` (even though `sourceTagSchema` in `audit.schema.ts:19-25` includes all 5!).
     3. Consequently, `AuditItemCard.tsx:82` never renders the `"Freelancer Draft"` badge and `briefToAtlas.ts:13` never classifies drafted items as `PROPOSED`.
     4. `apiClient.ts:364-366` removes the question from `base.questions` even when `asAssumption` is `true`, so if all items are drafted and the freelancer clicks "Generate Clarity Link", `getUnresolvedQuestions` (`brief.repository.ts:563-570`) throws `400 NO_OPEN_QUESTIONS` instead of letting the client confirm the drafts.

3. **GAP-DEFER-01 [BLOCKER] — "Leave undecided" (`leaveUndecided: true`) is a silent no-op against the Express backend**
   - **Frontend:** `frontend/src/app/brief/[id]/page.tsx:230-238` (`handleLeaveUndecided`), `frontend/src/lib/apiClient.ts:347-349,364-371`.
   - **Backend:** `backend/src/schemas/audit.schema.ts:82-90` (`clarifyingQuestionSchema`), `backend/src/services/brief.repository.ts:381-433`.
   - **Impact:** When `leaveUndecided: true`, `apiClient.ts` leaves `items`, `questions`, and `unsettledDecisions` completely unchanged (`{ ...item }`, `base.questions`, `base.unsettledDecisions`) and sends them to `PATCH /api/briefs/:id`. Neither `confirmationState: 'UNDECIDED'` nor `question.deferred: true` is set, and no provenance entry is recorded—even though the UI displays `"Marked undecided and kept open in history."`.

4. **GAP-SCHEMA-01 [BLOCKER] — Backend Zod schemas strip `AuditItem`, `ClientQuestion`, and `UnsettledDecision` fields expected by the frontend**
   - **Backend:** `backend/src/schemas/audit.schema.ts:52-61,69-73,82-90,102-108` (`llmAuditItemSchema`, `unsettledDecisionSchema`, `clarifyingQuestionSchema`, `verifiedAuditItemSchema`).
   - **Frontend:** `frontend/src/types/brief.ts:52,54,69,84,88,89`.
   - **Impact:** Because Zod `z.object(...)` strips unrecognized keys on `.parse()` in `auditPayloadSchema.parse()` and `patchBriefSchema.parse()`, the following frontend fields are stripped on save/load:
     - `AuditItem.confirmationState` (`CLIENT_CONFIRMED` | `FREELANCER_ASSUMPTION` | `UNDECIDED`)
     - `AuditItem.dependsOn` (`string[]` used by `briefToAtlas.ts:104-111` for `depends_on` 3D edges)
     - `ClientQuestion.whyItMatters`, `ClientQuestion.deferred`, `ClientQuestion.isFollowUp`
     - `UnsettledDecision.relatedItemId` (used by `apiClient.ts:371` and `briefToAtlas.ts:145`)

---

### Warnings (Fragile / Incomplete Edge Cases)

1. **GAP-HIST-01 [WARNING] — `buildHistory()` hides `ScopeGuard` checks when Express `provenanceLogs` exist**
   - **Files:** `frontend/src/lib/journey/history.ts:21-50`, `frontend/src/components/journey/HistoryPanel.tsx:9-23`, `frontend/src/app/dashboard/page.tsx:125-134`.
   - **Details:** When `brief.provenanceLogs` is non-empty (all Express briefs), `buildHistory()` returns early at line 49 after adding only `provenanceLogs` and `brief.lockedAt`. `brief.scopeChecks` are never appended to the returned events, so `HistoryPanel` and `/dashboard`'s Operational Provenance Stream omit all `ScopeGuard` checks.

2. **GAP-LOCK-01 [WARNING] — Locked brief UI allows checklist toggles & question edits that trigger `409 BASELINE_LOCKED`**
   - **Files:** `frontend/src/app/brief/[id]/page.tsx:248-296,632-637,804-808`, `frontend/src/components/workspace/DeliverablesChecklist.tsx`, `frontend/src/components/workspace/PrioritizedQuestionsList.tsx`.
   - **Details:** `AuditItemCard` and `ClarificationInterview` respect `isLocked`, but `DeliverablesChecklist` and `PrioritizedQuestionsList` are not passed `isLocked` / `disabled`, allowing user edits that fail with `409 BASELINE_LOCKED` from `PATCH /api/briefs/:id`.

3. **GAP-ERR-01 [WARNING] — `createAuditStream()` drops `Retry-After` header on HTTP 429**
   - **Files:** `frontend/src/lib/apiClient.ts:254-266` vs `:138-139`, `frontend/src/app/new/page.tsx:129-134`.
   - **Details:** `new/page.tsx:130` checks `err.retryAfterSeconds` on `429`, which `request()` parses from `Retry-After`, but `createAuditStream()` passes `undefined`.

4. **GAP-LANG-01 [WARNING] — Output language choices (`same`, `es`, `fr`, `de`, `ar`) silently coerced to `'en'`**
   - **Files:** `frontend/src/lib/i18n.ts:20-23`, `frontend/src/lib/preferences.ts:36`, `frontend/src/lib/apiClient.ts:58-61`, `backend/src/schemas/audit.schema.ts:3`.
   - **Details:** `LanguageSelector` and `/start` preferences let users pick `same`, `es`, `fr`, `de`, `ar`, while the Express backend only supports `['en', 'ta', 'hi']`. `apiClient.ts` silently falls back to `'en'`. Also `auditStream.service.ts:33` only prompts the LLM for 5 categories (omitting `DESIGN` and `RISK` present in both schemas).

5. **GAP-FILE-01 [WARNING] — `FileBriefRepository.listBriefsBySession('')` returns all sessions' briefs when cookie is absent**
   - **Files:** `backend/src/services/fileBrief.repository.ts:198` vs `backend/src/services/brief.repository.ts:302`.
   - **Details:** When PostgreSQL is unavailable and the user visits `/dashboard` without a `br_session` cookie, `FileBriefRepository` returns briefs from other sessions, which then fail with `403 FORBIDDEN_SESSION` when opened.

6. **GAP-SPEECH-01 [WARNING] — Safari MediaRecorder MIME mismatch & Next.js local STT fallback field-name mismatch**
   - **Files:** `frontend/src/hooks/useSpeechToText.ts:195`, `frontend/src/lib/apiClient.ts:455`, `frontend/src/app/api/speech/transcribe/route.ts:7`.
   - **Details:** `useSpeechToText.ts:195` hardcodes `type: 'audio/webm'` instead of `recorder.mimeType`. Separately, the Next.js fallback route reads `formData.get('language')` while `apiClient.ts` sends `languageCode` (Express reads `languageCode` correctly).

7. **GAP-MODAL-01 [WARNING] — `ClarityLinkModal` cannot generate a new link if `activeClarityLink.status === 'SUBMITTED'`**
   - **Files:** `frontend/src/components/workspace/ClarityLinkModal.tsx:50-67`.
   - **Details:** When `clarityLink` is truthy (including `SUBMITTED`), the modal only shows `"Open Client Form"` and hides `"Generate 7-Day Link"`.

---

## 5. End-to-End Flow Verification Summary

| E2E Flow | Status | Break Point / Notes |
|---|---|---|
| **Flow 1: Preferences -> Intake (`/new` or `/dashboard`) -> SSE Audit (`/api/briefs/audit/stream`) -> 3D Atlas (`/brief/:id`)** | **PASS** *(with `GAP-ENV-01`, `GAP-ERR-01`)* | Text, voice (`en-IN`/`ta-IN`/`hi-IN`), and attachment extraction (`/api/attachments/extract`) wire cleanly into `createAuditStream`, set `br_session` cookie, and redirect to `/brief/:id?view=atlas`. |
| **Flow 2: Landing Prompt-to-3D (`/`) -> `POST /api/briefs/audit` -> Open Full Workspace** | **PASS** | `ScopeAtlasSection` checks `/health`, posts to `/api/briefs/audit` (normalizing `sample -> paste`), renders `briefToAtlas(brief)`, and links to `/brief/:id?view=atlas`. |
| **Flow 3: Inline Edit & Clarification Interview -> `PATCH /api/briefs/:id` + `POST /followups`** | **FAIL (BLOCKER)** | Direct inline edit (`handleEditSave`) works, **but** "Save Draft Answer" (`GAP-DRAFT-01`) and "Leave undecided" (`GAP-DEFER-01`) fail to persist draft/deferred semantics and strip fields (`GAP-SCHEMA-01`). |
| **Flow 4: Generate 3-Language Clarity Link -> Client Submit (`/c/:token`) -> Live 5s Workspace Sync** | **FAIL (BLOCKER)** | Link generation, 3-language rendering (`en`/`ta`/`hi`), and submission (`POST /api/clarity/:token/submit`) work, **but** `GET /api/briefs/:id` still returns the answered `questions` and lacks `clarityReceipt` (`GAP-SYNC-01`). |
| **Flow 5: Lock Baseline (`/api/briefs/:id/lock`) -> Scope Creep Guard (`/brief/:id/guard` -> `/scope-check`)** | **PASS** *(with `GAP-HIST-01`, `GAP-LOCK-01`)* | Locking blocks further `PATCH` (409), revokes active Clarity Links, and `/scope-check` persists dual-quote verdicts & change-order replies (`HistoryPanel` omits them due to `GAP-HIST-01`). |

---

## 6. Requirements / Category / Source Tag Parity Matrix

- **Item Categories (`7/7` match):** `DELIVERABLE`, `FEATURE`, `DESIGN`, `CONSTRAINT`, `DATE`, `RESPONSIBILITY`, `RISK` (`frontend/src/types/brief.ts:1-8` == `backend/src/schemas/audit.schema.ts:7-15`).
- **Audit Tiers (`3/3` match):** `CONFIRMED`, `UNCLEAR`, `MISSING` (`types/brief.ts:10` == `audit.schema.ts:17`).
- **Scope Verdicts (`3/3` match):** `IN_SCOPE`, `GREY_AREA`, `OUT_OF_SCOPE` (`types/brief.ts:24` == `audit.schema.ts:114`).
- **Source Tags:** Frontend & Backend Zod match (`5/5`: `Original Request`, `Clarity Link`, `Manual Edit`, `Freelancer Draft`, `Change Order`), **GAP:** PostgreSQL `001_init.sql:35` `CHECK` constraint only allows 3 (`Original Request`, `Clarity Link`, `Manual Edit`).