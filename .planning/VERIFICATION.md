---
phase: 05-production-frontend-and-scope-guard-integration
verified: 2026-12-06T03:00:00Z
status: human_needed
score: 12/12 code-level integration checks verified (2 runtime/env checks require non-sandbox execution)
re_verification: true
previous_status: gaps_found
gaps_closed:
  - "GAP-SYNC-01: Clarity Link submission now clears answered questions/unsettledDecisions and populates clarityReceipt on BriefDetail"
  - "GAP-DRAFT-01: Freelancer Draft provenance, FREELANCER_ASSUMPTION state, open question retention, and 002_production_parity.sql CHECK constraint"
  - "GAP-DEFER-01: Leave undecided persists confirmationState: UNDECIDED and question.deferred: true with provenance logging"
  - "GAP-SCHEMA-01: Backend Zod schemas preserve confirmationState, dependsOn, relatedItemId, whyItMatters, deferred, and isFollowUp"
  - "GAP-HIST-01: buildHistory() includes ScopeGuard scopeChecks alongside Express provenanceLogs"
  - "GAP-LOCK-01: DeliverablesChecklist and PrioritizedQuestionsList enforce isLocked state"
  - "Orphaned API caller: guard/page.tsx calls apiClient.getScopeChecks(briefId)"
  - "GAP-ERR-01: createAuditStream() parses Retry-After header on HTTP 429"
  - "GAP-FILE-01: FileBriefRepository.listBriefsBySession('') returns [] when session cookie is absent"
  - "GAP-SPEECH-01: useSpeechToText uses recorder.mimeType and Next fallback route reads languageCode"
  - "GAP-MODAL-01: ClarityLinkModal permits generating a new 7-day link when status !== 'ACTIVE' and openQuestionsCount > 0"
  - "GAP-LANG-01 (partial): auditStream.service.ts LLM prompt now includes all 7 categories (DESIGN & RISK included)"
gaps: []
advisory:
  - finding: "GAP-ENV-01: Switching NEXT_PUBLIC_API_BASE_URL from http://localhost:4000/api to /api (to use next.config.ts BACKEND_URL rewrite) would set IS_EXTERNAL_BACKEND=false in frontend/src/lib/apiClient.ts:18, disabling SSE streaming and Express payload adapters."
    category: architectural
    reason: "Current .env.local and .env.example intentionally point directly to http://localhost:4000/api for local dev; same-origin proxy deployments would require decoupling IS_EXTERNAL_BACKEND from URL protocol."
    evidence_status: "verified by code inspection (frontend/src/lib/apiClient.ts:17-19,174-189,227-229,348; frontend/next.config.ts:26-29)"
  - finding: "GAP-LANG-01 (UI language coercion): Frontend OUTPUT_LANGUAGES (i18n.ts:20-23) and BRIEF_LANGUAGES (preferences.ts:36) expose same/es/fr/de/ar which apiClient.ts:58-61 silently coerces to 'en' because the Express backend supports ['en', 'ta', 'hi']."
    category: other
    reason: "Intentional 3-language Clarity Link scope; noted for clarity."
    evidence_status: "verified by code inspection"
  - finding: "CORS Retry-After exposure & narrow BackendProvenanceEntry.sourceTag TS union: backend/src/app.ts:39-44 does not set exposedHeaders: ['Retry-After'], and frontend/src/types/brief.ts:110 omits 'Freelancer Draft' | 'Change Order' from BackendProvenanceEntry.sourceTag (no runtime or tsc impact)."
    category: other
    reason: "Non-blocking polish items."
    evidence_status: "verified by code inspection"
human_verification:
  - test: "Run frontend Vitest suite and Next.js production build outside the Windows sandbox"
    expected: "npm test (19 files, 101 tests) and npm run build succeed without sandbox EPERM / SWC OS error 5 on realpath/canonicalize."
    why_human: "Sandbox filesystem restrictions caused EPERM on realpath(vitest/dist/spy.js) during frontend vitest and Access Denied (os error 5) during SWC canonicalize in next build."
  - test: "Apply backend/src/db/migrations/002_production_parity.sql against live PostgreSQL and run full-stack E2E walkthrough"
    expected: "Freelancer Draft / Change Order inserts succeed against PostgreSQL, Clarity Link submission clears questions and displays Receipt on workspace sync, and ScopeGuard checks appear in History."
    why_human: "Requires live PostgreSQL instance, Adaption Labs / Sarvam credentials, and browser verification."
---

# Phase 5: Production Frontend & Scope Creep Guard Verification Report

**Phase Goal:** Verify Phase 5 cross-stack integration fixes between `d:\hackathon\briefReady\frontend` and `d:\hackathon\briefReady\backend` since `.planning/INTEGRATION-AUDIT.md`.
**Verified:** 2026-12-06T03:00:00Z
**Status:** `human_needed` (All code-level integration checks **PASS**; frontend `vitest`/`next build` and live PostgreSQL E2E require non-sandbox execution)
**Re-verification:** Yes — after integration fixes following `INTEGRATION-AUDIT.md`

---

## 1. Directory & Environment Hygiene

| Check | Status | Evidence |
|---|---|---|
| `frontend/` placement (no nested `frontend/frontend/`) | **PASS** | `Test-Path "d:\hackathon\briefReady\frontend\frontend"` returned `False`. Root contains clean `frontend/` and `backend/`. |
| `.env.example` & `.env.local` alignment | **PASS** *(with `GAP-ENV-01` advisory)* | `frontend/.env.example` and `frontend/.env.local` both define `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api`, `BACKEND_URL=http://localhost:4000`, `NEXT_PUBLIC_ENABLE_VOICE_FALLBACK=true`. `backend/.env.example` defines matching `PORT=4000`, `CORS_ORIGIN=http://localhost:3000`, `PUBLIC_APP_URL=http://localhost:3000`. |
| `.gitignore` hygiene (`frontend/.gitignore`, `backend/.gitignore`) | **PASS** | `git check-ignore -v` confirmed `frontend/.env.local`, `frontend/.env`, `backend/.env`, `backend/.env.local` are ignored (`frontend/.gitignore:4,9`, `backend/.gitignore:3-4`). `git ls-files "*env*"` tracks only `backend/.env.example`, `backend/src/config/env.ts`, and `frontend/.env.example`. Both local `.briefready*-store.json` files are also gitignored. |
| Debt markers (`TBD`, `FIXME`, `XXX`) | **PASS** | PowerShell scan across `backend/src/**/*.ts` and `frontend/src/**/*.{ts,tsx}` returned 0 matches. |

---

## 2. Integration Fixes Verification (PASS / GAP Table)

### Blocker Fixes

| ID | Check | Status | Code Evidence |
|---|---|---|---|
| **GAP-SYNC-01** | Clarity Link submission clears answered `questions` & `unsettledDecisions`, and attaches `clarityReceipt` on `GET /api/briefs/:id` | **PASS** | `backend/src/schemas/audit.schema.ts:218-227, 243` defines `ClarityReceiptEntryBrief` & `BriefDetail.clarityReceipt`. `backend/src/services/brief.repository.ts:199-207, 222` (`assembleBriefDetail`) populates `clarityReceipt` when `link.status === 'SUBMITTED'`; `submitClarityAnswers` (`:809-835, 857-863`) sets `confirmationState: 'CLIENT_CONFIRMED'`, removes resolved `questions` and `unsettledDecisions`, and persists `nextPayload`. `backend/src/services/fileBrief.repository.ts:139-146, 172, 494-544` implements matching behavior. |
| **GAP-DRAFT-01** | "Save Draft Answer" (`asAssumption: true`) preserves `Freelancer Draft` provenance, `FREELANCER_ASSUMPTION` state, open questions, and DB `CHECK` constraint | **PASS** | `frontend/src/lib/apiClient.ts:365-376, 394-401` sets `tier: 'UNCLEAR'`, `confirmationState: 'FREELANCER_ASSUMPTION'`, `provenance.source: 'Freelancer Draft'`, and retains `base.questions` & `base.unsettledDecisions`. `backend/src/services/brief.repository.ts:397-410, 450-458` & `fileBrief.repository.ts:250-269` detect `confirmationState` changes and preserve `'Freelancer Draft'` / `'Change Order'` in payload & `provenance_logs`. `backend/src/db/migrations/002_production_parity.sql:1-13` expands `provenance_logs_source_tag_check` to all 5 tags. Tested in `backend/tests/phase5_production_routes.test.ts:81-109`. |
| **GAP-DEFER-01** | "Leave undecided" (`leaveUndecided: true`) persists `UNDECIDED` state and `question.deferred: true` | **PASS** | `frontend/src/lib/apiClient.ts:355-364, 392-393, 398-401` sets `confirmationState: 'UNDECIDED'` on the item and `deferred: true` on matching `questions`. `backend/src/schemas/audit.schema.ts:100` allows `deferred`. `brief.repository.ts:397, 450` and `fileBrief.repository.ts:250` persist the `confirmationState` change and write provenance. |
| **GAP-SCHEMA-01** | Backend Zod schemas preserve frontend fields on `AuditItem`, `ClientQuestion`, and `UnsettledDecision` | **PASS** | `backend/src/schemas/audit.schema.ts:19-23, 67-68, 81, 99-101, 114` includes `confirmationState`, `dependsOn` (`llmAuditItemSchema` & `verifiedAuditItemSchema`), `relatedItemId` (`unsettledDecisionSchema`), and `whyItMatters`, `deferred`, `isFollowUp` (`clarifyingQuestionSchema`). |

### Warning & Wiring Fixes

| ID | Check | Status | Code Evidence |
|---|---|---|---|
| **GAP-HIST-01** | `buildHistory()` includes `ScopeGuard` checks when Express `provenanceLogs` exist | **PASS** | `frontend/src/lib/journey/history.ts:49-58` iterates `brief.scopeChecks ?? []`, pushes `source: 'ScopeGuard'` events, and sorts chronologically descending (`:59`). |
| **GAP-LOCK-01** | Locked brief UI disables checklist edits and question edits | **PASS** | `frontend/src/app/brief/[id]/page.tsx:634, 807` passes `isLocked={Boolean(brief.isLocked)}`. `DeliverablesChecklist.tsx:14, 22, 58, 86` disables checkboxes and hides the add form when `isLocked`. `PrioritizedQuestionsList.tsx:13, 26, 75` hides the edit button when `isLocked`. |
| **Orphaned Caller** | `GET /api/briefs/:id/scope-checks` wired to ScopeGuard UI | **PASS** | `frontend/src/app/brief/[id]/guard/page.tsx:52-68` calls `apiClient.getScopeChecks(briefId)` and hydrates `scopeHistory`. |
| **GAP-ERR-01** | `createAuditStream()` parses `Retry-After` on HTTP 429 | **PASS** *(Client)* | `frontend/src/lib/apiClient.ts:265-273` reads `response.headers.get('Retry-After')` and passes `retryAfterSeconds` to `ApiError`. *(Advisory: `backend/src/app.ts:39-44` `cors()` does not list `exposedHeaders: ['Retry-After']` for cross-origin browsers.)* |
| **GAP-FILE-01** | `FileBriefRepository.listBriefsBySession('')` prevents cross-session leaks | **PASS** | `backend/src/services/fileBrief.repository.ts:207-214` returns `[]` if `!sessionId` and filters strictly by `b.sessionId === sessionId`. |
| **GAP-SPEECH-01** | Safari `MediaRecorder` MIME & Next fallback field-name parity | **PASS** | `frontend/src/hooks/useSpeechToText.ts:195-196` uses `recorder.mimeType || 'audio/webm'`. `frontend/src/app/api/speech/transcribe/route.ts:7-9` reads `formData.get('languageCode') ?? formData.get('language') ?? 'en-US'`. |
| **GAP-MODAL-01** | `ClarityLinkModal` allows generating a new link after `SUBMITTED` | **PASS** | `frontend/src/components/workspace/ClarityLinkModal.tsx:52-61` renders `"Generate New 7-Day Link"` whenever `clarityLink.status !== 'ACTIVE' && openQuestionsCount > 0`. |
| **GAP-LANG-01** | 7-category LLM prompt parity & output language handling | **PASS** *(Prompt)* / **ADVISORY** *(UI)* | `backend/src/services/auditStream.service.ts:33, 50` prompts for all 7 categories (`DELIVERABLE, FEATURE, DESIGN, CONSTRAINT, DATE, RESPONSIBILITY, RISK`). Frontend UI still offers `same`/`es`/`fr`/`de`/`ar` (`i18n.ts:20-23`, `preferences.ts:36`), which `apiClient.ts:58-61` safely coerces to `'en'` for the 3-language (`en`/`ta`/`hi`) backend. |
| **GAP-ENV-01** | Direct Express URL vs Next.js `/api` rewrite proxy | **ADVISORY** | Local dev uses `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api`, so `IS_EXTERNAL_BACKEND` is `true` and Express SSE + adapters work directly on `localhost:3000` <-> `localhost:4000`. Switching to `/api` (for `next.config.ts` proxy) would set `IS_EXTERNAL_BACKEND=false` in `apiClient.ts:18`. |
| **TS Annotation** | `BackendProvenanceEntry.sourceTag` union in `frontend/src/types/brief.ts:110` | **INFO** | Lists `'Original Request' | 'Clarity Link' | 'Manual Edit'` (omits `'Freelancer Draft' | 'Change Order'`), though `tsc --noEmit` passes and `history.ts` handles all 5 at runtime. |

---

## 3. Build, Typecheck & Test Execution Results

| Check | Command | Result | Details |
|---|---|---|---|
| Backend Tests | `cd backend && npm test` | **PASS** | `vitest run --configLoader native`: 5 test files, 15 tests passed (`phase1`, `phase2`, `phase3`, `phase4`, `phase5_production_routes`). |
| Backend Typecheck | `cd backend && npm run typecheck` | **PASS** | `tsc --noEmit` exited with code 0. |
| Backend Build | `cd backend && npm run build` | **PASS** | `tsc` exited with code 0. |
| Frontend Typecheck | `cd frontend && npx tsc --noEmit` | **PASS** | Exited with code 0. |
| Frontend Tests | `cd frontend && npm test` | **ENV BLOCKED** | Sandbox restricted `fs.realpath` (`EPERM: operation not permitted, realpath '.../vitest/dist/spy.js'`) across all 19 files; requires non-sandbox run. |
| Frontend Prod Build | `cd frontend && npm run build` | **ENV BLOCKED** | SWC panicked under Windows sandbox (`Access is denied. (os error 5)` on `canonicalize jsc.baseUrl`); requires non-sandbox run. |

---

## 4. Human / Non-Sandbox Verification Required

1. **Run Frontend Vitest & Next.js Build outside sandbox:** Execute `cd frontend && npm test && npm run build` in an unrestricted shell to confirm the 19 Vitest files and production Next.js bundle pass without Windows sandbox `EPERM`/`os error 5`.
2. **Apply Migration `002_production_parity.sql` & Live E2E Walkthrough:** Ensure `cd backend && npm run db:migrate` is applied against PostgreSQL so `Freelancer Draft` and `Change Order` provenance inserts succeed in production, and confirm the live Clarity Link submit -> 5s sync -> Lock -> ScopeGuard flow in a browser.
