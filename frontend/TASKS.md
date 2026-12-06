# BriefReady — Frontend Build Checklist (Cursor Execution Plan)

Work through one task at a time in sequence. Verify TypeScript (`npm run build`) at the end of each phase.

## Phase 1: Project Foundation & Design Tokens
- [ ] **Task 1.1:** Initialize Next.js App Router + TypeScript + Tailwind CSS; configure `Inter` and `JetBrains Mono` in `src/app/layout.tsx`.
- [ ] **Task 1.2:** Implement Light & Dark CSS variables and tier color tokens from `DESIGN.md` in `src/app/globals.css`.
- [ ] **Task 1.3:** Create `src/types/brief.ts` and `src/lib/apiClient.ts` matching `API.md`.
- [ ] **Task 1.4:** Build core UI primitives (`Button`, `Card`, `Modal`, `StatusBadge`, `Toast`) with keyboard accessibility and focus rings.

## Phase 2: Intake Page, Speech-to-Text & Multi-Language
- [ ] **Task 2.1:** Build `/` landing intake page with `dir="auto"` textarea, character counter (`10–10,000`), and 3 sample messy client prompt chips.
- [ ] **Task 2.2:** Implement `useSpeechToText` hook + `VoiceInputButton` with pulsing recording indicator, 60s cap, and optional fallback upload.
- [ ] **Task 2.3:** Build `LanguageSelector` (Auto, EN, TA, HI, ES, FR, DE, AR) for source & output language selection.
- [ ] **Task 2.4:** Wire `POST /api/briefs/audit` with multi-step skeleton loader, timeout retry recovery card, and redirect to `/brief/[id]`.

## Phase 3: Split-Pane Audit Workspace & Fact-Only Outputs
- [ ] **Task 3.1:** Build sticky `SourceMessagePane` (left pane) with safe character-offset quote highlighting on hover.
- [ ] **Task 3.2:** Build `AuditItemCard` list grouped/filterable across all 5 categories (`DELIVERABLE`, `FEATURE`, `CONSTRAINT`, `DATE`, `RESPONSIBILITY`) and 3 tiers (`CONFIRMED`, `UNCLEAR`, `MISSING`).
- [ ] **Task 3.3:** Build `UnsettledDecisionsPanel` showing flagged vague terms (`modern`, `simple`, `ASAP`) and open decisions.
- [ ] **Task 3.4:** Build editable `DeliverablesChecklist` (marking unresolved items `To be confirmed`) and `PrioritizedQuestionsList` (`HIGH`/`MEDIUM`/`LOW`) with one-click copy.
- [ ] **Task 3.5:** Implement `ScopeReadinessMeter`, timestamped Provenance badges, and `PATCH /api/briefs/:id` inline editing.

## Phase 4: Interactive Clarity Link (`/c/[token]`) & Live Sync
- [ ] **Task 4.1:** Build `ClarityLinkModal` in workspace (`POST /api/briefs/:id/clarity-link`) with copyable URL and 7-day expiry badge.
- [ ] **Task 4.2:** Build mobile-first `/c/[token]` page (`GET /api/clarity/:token`) rendering only Unclear & Missing items via `ClarityQuestionCard` (date picker, option pills, binary toggle + mandatory custom text fallback).
- [ ] **Task 4.3:** Wire `POST /api/clarity/:token/submit`, post-submit **Read-Only Receipt** view, and `410` Expired Link screen.
- [ ] **Task 4.4:** Implement `useBriefSync` (5-second SWR polling) on `/brief/[id]` so client answers update the brief and Readiness % live.

## Phase 5: Round 2 QA & Round 3 Prep
- [ ] **Task 5.1:** Test end-to-end flow on 10+ messy prompts (including non-English, RTL, and voice-dictated messages).
- [ ] **Task 5.2:** Verify mobile responsiveness (`375px`), Light/Dark contrast, and keyboard navigation across all routes.
- [ ] **Task 5.3 (Round 3):** Wire `POST /api/briefs/:id/lock` Baseline Lock button and build `/brief/[id]/guard` Scope Creep Guard UI.
