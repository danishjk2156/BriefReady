# BriefReady — Implementation Walkthrough, UI Constraints & Limitations

This document explains how the recent **Wave 1 Production Hardening**, **Slide-Over Header Responsive Fix**, and **State-Driven First-Time User Flow & Progressive Disclosure** were implemented, analyzes the UI layout constraints involved, and lists current technical and product limitations.

---

## 1. Implementation Walkthrough

### 1.1 Wave 1 — Serverless State, Transactional Concurrency & Idempotency
- **Database Migration ([010_hardening_state.sql](file:///d:/hackathon/briefReady/backend/src/db/migrations/010_hardening_state.sql)):**
  - Added `rate_limit_buckets` for atomic shared rate-limit counters across Vercel serverless instances.
  - Added `idempotency_keys` (`PRIMARY KEY (idempotency_key, scope)`) with `IN_PROGRESS` / `COMPLETED` state and 24-hour TTL.
  - Added normalized `change_orders` with `UNIQUE (project_id, co_number)` for collision-free `CO-1`, `CO-2` numbering.
- **Conditional Sync-Cursor Polling ([projects.controller.ts](file:///d:/hackathon/briefReady/backend/src/controllers/projects.controller.ts), [useProjectSync.ts](file:///d:/hackathon/briefReady/frontend/src/hooks/useProjectSync.ts), [sseHub.service.ts](file:///d:/hackathon/briefReady/backend/src/services/sseHub.service.ts)):**
  - Added `GET /api/projects/:projectId/sync-cursor` returning `{ version, status, updatedAt, latestMessageId, collaboratorCount, activeClarityCount }` with a deterministic SHA-256 `ETag` and `304 Not Modified` support when `If-None-Match` matches.
  - Disabled persistent SSE streams on Vercel (`VERCEL=1` returns `410 SSE_DISABLED`).
  - Updated `useProjectSync.ts` to poll `/sync-cursor` every `3000ms` only when the tab is visible, pausing when `document.hidden` and revalidating immediately on `focus` / `visibilitychange`.
- **Shared Rate Limiting & Idempotency ([rateLimiter.ts](file:///d:/hackathon/briefReady/backend/src/middleware/rateLimiter.ts), [idempotency.ts](file:///d:/hackathon/briefReady/backend/src/middleware/idempotency.ts), [apiClient.ts](file:///d:/hackathon/briefReady/frontend/src/lib/apiClient.ts)):**
  - `createPersistentRateLimiter` executes atomic PostgreSQL `INSERT ... ON CONFLICT DO UPDATE` upserts on `rate_limit_buckets` in production/Postgres mode (falling back to in-memory only in `NODE_ENV=test` or when no DB is configured).
  - `createIdempotencyMiddleware` guards `POST /chats/:chatId/message`, `POST /clarity/publish`, `POST /change-orders/publish`, and `POST /api/clarity/:token/submit`, replaying cached responses on identical `Idempotency-Key` + payload hash, returning `409 REQUEST_IN_PROGRESS` while in-flight, and `422 IDEMPOTENCY_KEY_REUSED` on payload mismatch.
- **Row-Locked Transactions & Atomic Clarity Claim ([project.repository.ts](file:///d:/hackathon/briefReady/backend/src/services/project.repository.ts)):**
  - External LLM calls run outside any database transaction; commits run inside `SELECT ... FROM projects WHERE id = $1 FOR UPDATE`.
  - `appendMessagesAndUpdateBrief` re-verifies `status === 'draft'` (throwing `409 BASELINE_LOCKED` on mid-flight lock races) and merges concurrent updates via `mergeConcurrentBriefData()` so Clarity confirmations are never overwritten by stale chat patches.
  - `submitClarityAnswers` atomically claims `clarity_links` (`UPDATE ... WHERE token = $1 AND status = 'ACTIVE' AND revoked_at IS NULL AND expires_at > NOW()`) before running side effects.

### 1.2 Slide-Over Header Responsive Fix
- **Root Cause ([BriefSlideOverPanel.tsx](file:///d:/hackathon/briefReady/frontend/src/components/claude-workspace/BriefSlideOverPanel.tsx), [CollaboratorsPopover.tsx](file:///d:/hackathon/briefReady/frontend/src/components/claude-workspace/CollaboratorsPopover.tsx)):**
  - The single `h-11` header previously relied on viewport breakpoints (`sm:`, `md:`) which stayed active on desktop even when the user dragged the panel narrow (`340px`–`600px`), causing labels to wrap and right-side buttons to overlap/clip.
- **Implementation:**
  - Attached a `ResizeObserver` to `#brief-artifact-panel` (`measuredWidthPx`, clamped `340px` to `72vw`).
  - Applied `shrink-0 whitespace-nowrap` to all header tabs, pills, and action buttons.
  - Below `740px`, the header splits into a 2-row layout (`Row 1`: tabs + `% ready` + `×`; `Row 2`: `Editing/Reading` + `Clarity Link` + `Team` + `History`), and below `440px` (`isUltraCompact`) switches to compact padding/labels (`0%`, `Clarity`, icon+count `Team`, icon-only `History`). At `740px+`, it renders on a single clean row.
  - Anchored the `% ready` popover `right-0` in 2-row mode (`left-0` in single-row mode) with `max-w-[calc(100vw-24px)]` so popovers never clip.

### 1.3 State-Driven First-Time User Flow & Progressive Disclosure
- **Stage Derivation ([workspaceStages.ts](file:///d:/hackathon/briefReady/frontend/src/lib/journey/workspaceStages.ts)):**
  - Purely derives `1. Intake` → `2. Clarify` → `3. Lock` → `4. Guard` from existing `project.briefData`, `project.status`, `activeClarityLink`, and `scopeChecks` with zero new backend endpoints.
- **Persistent Stepper ([JourneyStepper.tsx](file:///d:/hackathon/briefReady/frontend/src/components/claude-workspace/JourneyStepper.tsx)):**
  - Slim 4-stage bar at the top of `ChatCanvas` that focuses/opens the target surface on click, collapsing to a single `1/4 · Next: ...` pill on `< 640px`.
- **Outcome-First Empty State & Guided Demo ([ChatCanvas.tsx](file:///d:/hackathon/briefReady/frontend/src/components/claude-workspace/ChatCanvas.tsx), [NextStepBanner.tsx](file:///d:/hackathon/briefReady/frontend/src/components/claude-workspace/NextStepBanner.tsx)):**
  - Empty projects display the outcome headline, 3-pill flow strip, **`Try 60-Second Guided Demo`** CTA (submitting a realistic *Crumb & Co. Bakery* brief with vague terms, a timeline paradox, and an explicit exclusion), and 3 quick-focus chips (`Paste WhatsApp thread`, `Upload reference screenshot`, `Dictate client call`).
  - `NextStepBanner` adapts to each stage (`review_clarity`, `clarity_live`, `ready_to_lock`, `test_scope_guard`) and persists dismissal via `br_onboarding_dismissed` in `localStorage`.
- **Progressive Disclosure & Auto-Open ([BriefSlideOverPanel.tsx](file:///d:/hackathon/briefReady/frontend/src/components/claude-workspace/BriefSlideOverPanel.tsx), [page.tsx](file:///d:/hackathon/briefReady/frontend/src/app/workspace/[projectId]/page.tsx)):**
  - While `items.length === 0`, the right panel starts closed and hides `Scope Atlas`, `Team`, `History`, `Download .docx`, and `Lock Baseline`, showing an informative Empty Brief Card if opened manually.
  - On desktop (`>= 1024px`), the panel auto-opens once to `Brief` when a project transitions from `0` items to `>= 1` item.

---

## 2. UI Constraints Analysis

1. **Container-Width vs. Viewport-Width Mismatch:**
   - In a 3-pane resizable workspace (`ProjectSidebar` + `ChatCanvas` + `BriefSlideOverPanel`), Tailwind viewport classes (`sm:`, `md:`, `lg:`) evaluate the browser window (`1440px`), not the `340px` slide-over panel. Any multi-pane control bar must key off `ResizeObserver` width (or CSS `@container` queries) rather than viewport media queries.
2. **Tight Horizontal Budget at `340px`:**
   - At `340px`, 3 tabs (`Brief`, `Questions (1)`, `Scope Atlas`) + readiness pill + close button leave minimal slack. Without `isUltraCompact` (`px-1.5` and `0%` instead of `0% ready`), Row 1 overflows by ~20px and pushes `Scope Atlas` into the readiness pill.
3. **Popover Layering vs. Scrollable Ancestors:**
   - Adding `overflow-x-auto` or `overflow-hidden` to a header container clips `position: absolute` popovers (`% ready` and `CollaboratorsPopover`). Popover triggers must sit outside scrollable `<nav>` containers and flip horizontal alignment (`right-0` vs `left-0`) based on which side of the panel they occupy.
4. **Mobile Overlay Disruption:**
   - Below `1024px`, `BriefSlideOverPanel` renders as a full-width `fixed` overlay. Auto-opening it on every extraction on mobile would hide the chat reply the user just triggered, so auto-open is constrained to `window.innerWidth >= 1024` (and only once on the `0 -> >=1` transition).
5. **Theme & Token Parity:**
   - All stepper pills, banners, and empty cards strictly reuse `--bg-canvas`, `--bg-surface`, `--bg-subtle`, `--brand`, `--on-brand`, and `--border` so light and dark Ember themes remain consistent without hardcoded hex colors.

---

## 3. Current Limitations & Pending Gaps

1. **Waves 2–4 Security Hardening Still Pending:**
   - `br_auth_token` / `X-BriefReady-Auth` `localStorage` fallback (Wave 2.1), explicit guest-project claiming (Wave 2.2), strict `OWNER_REQUIRED` RBAC on lock/rollback/revoke/invites (Wave 2.3), hashed Clarity tokens (Wave 2.4), SSRF DNS pinning / OOXML control-char stripping / shadow `/api` removal (Wave 3), and cursor pagination / `attestation_receipts` / WebGL `webglcontextlost` fallback (Wave 4) have not been executed yet.
2. **In-Memory vs. Live PostgreSQL Test Coverage:**
   - Automated Vitest suites (`19` backend files / `53` tests, `23` frontend files / `116` tests) run against `InMemoryProjectRepository`. Live PostgreSQL verification of `010_hardening_state.sql`, `FOR UPDATE` row locks, and `rate_limit_buckets` atomic upserts still needs to be run against staging Postgres.
3. **Session-Scoped Guided State:**
   - `isDemoGuided` is in-memory React state (resets on full page refresh), and `br_onboarding_dismissed` is stored per-browser in `localStorage` rather than synced to user accounts.
4. **Header Ultra-Narrow Edge Cases:**
   - Single-row mode activates at `740px+` (panels between `600px` and `739px` use the 2-row header to guarantee zero collisions). At `340px` with multi-digit question counts (e.g., `Questions (99+)`), Row 1 horizontal slack remains tight.
5. **Conditional Polling Latency:**
   - Replacing persistent SSE with 3-second visibility-aware `/sync-cursor` polling eliminates Vercel 120s stream drops and cross-instance state drift, at the trade-off of up to ~3 seconds of sync latency when a teammate or client submits while the workspace tab is open.
