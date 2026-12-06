# Product Journey (Prompt 2)

One guided path through the existing screens:
start → input → understanding → Atlas → clarification → review → brief → save → Clarity Link → baseline approval → ScopeGuard → history.

Everything runs on data the backend already returns. Where the backend cannot do something, the UI says so. Nothing is simulated.

## Journey rail

`src/components/journey/JourneyRail.tsx`, state from `src/lib/journey/steps.ts` (`deriveJourney`, `currentStepId`).
Shown on `/new`, `/brief/[id]` and `/brief/[id]/guard`. 14 steps in 5 phases. Each pill is a real link or a state derived from the brief. Nothing is stored for the rail.

| Phase | Step | Derived from |
|---|---|---|
| Start | Preferences | link to `/start` |
| Start | Client message | link to `/new`; done once a brief exists |
| Understand | Audit | brief exists |
| Understand | Scope Atlas | link to `?view=atlas` |
| Understand | Evidence | "x of y quotes verified": quoted items whose backend `verifiedOffset` is set |
| Clarify | Questions | `questions.length`; links to `#interview` |
| Clarify | Clarity Link (optional) | `activeClarityLink.status` |
| Clarify | Client answered (optional) | status `SUBMITTED` |
| Approve | Gaps resolved | no UNCLEAR or MISSING items |
| Approve | Brief | links to `#brief` |
| Approve | Saved | brief id from the backend |
| Approve | Baseline approved | `isLocked` |
| Protect | ScopeGuard | links to `/guard` |
| Protect | History | links to `#history` |

The current step is the first non-optional step that is not done. Pills carry `aria-current="step"` and screen-reader text for done, current and optional. On phones the rail scrolls inside itself; it wraps at `md` and up.

## Flow changes

- `/new` routes to `/brief/[id]?view=atlas` after a successful audit. A failed audit keeps the message and shows a retry.
- The brief page reads the view from the URL (`?view=atlas|list|timeline`) and switches with `router.replace`, so reload restores it.
- `UnderstandingNote` shows once per brief per browser (`localStorage` key `briefready.understanding.<id>`), is skippable, and adds no animation. The Atlas keeps its own intro from Prompt 1.

## Clarification interview

`ClarificationInterview.tsx`, shown beside the Atlas in the sticky left column (and in the mobile "Questions" tab).

- Uses `brief.questions`, ordered HIGH → MEDIUM → LOW (follow-ups prioritized, deferred pushed last).
- One question at a time, using `ClarityQuestionCard` with `whyItMatters`, voice dictation support, and control matching `inputType`.
- Choosing a question focuses its Atlas node (`focusRequest` prop on `AtlasViewer`).
- Save Draft Answer sends `PATCH /api/briefs/:id` with `asAssumption: true`. The backend keeps freelancer drafts distinct (`PROPOSED` / `Freelancer Draft`) — never falsely marking them client-confirmed — logs previous → new values in `events[]`, and calls `POST /api/briefs/:id/followups` to surface contextual follow-up questions.
- Leave undecided records an explicit `DEFERRED` event without fabricating an answer. Skip, Prev, Ask client via Clarity Link and Copy question are always available. When locked, answering and Ask client are disabled.
- Save failure shows an inline alert, keeps the typed answer, and retry is the same button. After a save, focus moves to the panel so keyboard use continues.

## Saved indicator

`SavedIndicator.tsx`: brief id plus a Copy URL button (`/brief/<id>`). The tooltip states there are no accounts and no cloud sync. Copy Brief Markdown is unchanged.

## Lock Baseline dialog

`LockBaselineDialog.tsx`, opened from the brief page and the ScopeGuard page. Wording comes from probes against the running API:

| Behaviour | Verified |
|---|---|
| Sets `isLocked` and `lockedAt` | yes |
| Revokes an ACTIVE Clarity Link | yes (a SUBMITTED link stays SUBMITTED) |
| UI hides edits and new links after lock | yes |
| API refuses edits or new links after lock | **yes**. `PATCH` and `clarity-link POST` return `409 Conflict` |
| Unlock | **none** |
| ScopeGuard after lock | works and persists results to `brief.scopeChecks` |

## History panel

`HistoryPanel.tsx`, built by `src/lib/journey/history.ts` (`buildHistory`), newest first. Uses append-only `brief.events[]` (preserving previous → new values, freelancer drafts, undecided deferrals, client Clarity Link answers, baseline locks, and ScopeGuard checks), falling back to timestamp reconstruction for older briefs.

## ScopeGuard Atlas view

`/brief/[id]/guard` keeps the verdict cards, adds a Cards / Scope Atlas toggle, and restores persisted `scopeChecks` across reloads. `src/lib/journey/scopeGuardGraph.ts` (`scopeCheckToAtlas`) adds one scope-change node per real verdict to the brief graph. A `concerns` edge to a requirement is drawn only when the verdict's `baselineQuote` equals that item's `verbatimQuote` exactly. The suggested impact is shown as impact text, never as a provenance source. The reply stays a draft and is never sent.

A failed scope check shows an inline alert, keeps the pasted message, and retries with the same button.

## Remaining Backend Gaps (not faked)

| Gap | Effect in the UI | Suggested contract |
|---|---|---|
| Unlock / re-baseline | Dialog says there is no unlock | `POST /api/briefs/:id/unlock` with a reason, recorded in history |
| Multi-receipt batch archive | Single active receipt list on brief | Receipts array per Clarity Link |
| `Change Order` provenance | Never produced, so never shown | Set it when a scope change is accepted |

## Tests

`src/lib/journey/*.test.ts`: steps, questions, history, scopeGuardGraph (26 tests). The whole suite has 90 tests in 15 files. Coverage is not measured because `@vitest/coverage-v8` is not installed.

## Related: Atlas rendering (Prompt 1)

Cards are plain DOM, not drei `Html`. One `CardProjector` inside the canvas projects each card's anchor through the camera each frame and hands the result to `useCardProjection`, which writes `transform`, `visibility` and `z-index` straight to the elements. No React render per frame. `AtlasCardLayer` renders the cards; `AtlasCanvas` draws the grid, connection lines and status markers. The intro is a CSS class with `introState.played` so it plays once per page load. `CameraRig` refits on resize until the user moves the camera.
