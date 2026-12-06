# BriefReady — Frontend Documentation, User Workflow & Visual Guide

Comprehensive documentation for the **BriefReady Next.js 15 App Router + React 19 + Three.js** frontend (`frontend/`), explaining the complete end-to-end user workflow, project features, Claude-style 3-zone workspace architecture, press-and-drag brief panel mechanics, and live Playwright screenshots of every screen.

---

## 1. Complete End-to-End User Workflow

```text
  [1] Entry & Portfolio
  Overview (/) ──▶ Onboarding (/start) ──▶ Single-Viewport Dashboard (/dashboard)
                                                    │
                                        + New Project / Open
                                                    ▼
  [2] Claude-Style 3-Zone Workspace (/workspace/[projectId])
  ┌──────────────────┬───────────────────────────────┬─────────────────────────────┐
  │ ProjectSidebar   │ ChatCanvas                    │ BriefSlideOverPanel (Drag↔) │
  │ · + New Project  │ · Paste / Voice / OCR / EN-TA │ · Tab 1: Brief (.docx)      │
  │ · Live Brief     │ · Turn 1: Initial Audit (v1)  │ · Tab 2: Clarify (N)        │
  │ · Unlimited Chats│ · Turn 2+: Patch Brief (v2+)  │ · Tab 3: 3D Scope Atlas     │
  │ · + New Chat     │ · Locked: Scope Creep Guard   │ · Download .docx | Lock     │
  └──────────────────┴───────────────────────────────┴─────────────────────────────┘
                                                    │
                                       Publish & Share Clarity Link
                                                    ▼
  [3] Client Confirmation (/c/[token])              [4] Protection & Export
  · Instant EN | தமிழ் | हिन्दी toggle            · 5s SWR auto-sync back to Chat
  · Option pills, A/B trade-offs, Date picker       · Lock Baseline (or Waiver Log)
  · Signer Name + Role + Scope Alignment Box        · Scope Creep Guard inline in Chat
  · Immutable Read-Only Receipt                     · Download formatted Word .docx
```

### Step-by-Step User Journey
1. **Overview & Preferences (`/`, `/start`):** Users start on the editorial Overview landing page (with live 3D Scope Atlas preview) and optionally set their work role, project types, and default output language (`en` / `ta` / `hi`) in `/start`.
2. **Single-Viewport Dashboard (`/dashboard`):** Displays a zero-page-scroll portfolio view with live API status, average readiness score, a quick-start bar (`New Project` / `Start Brief`), a compact 4-KPI strip, an independently scrollable **Projects** list, and a tabbed **Open Decisions | Activity** card.
3. **3-Zone Workspace (`/workspace/[projectId]`):**
   - **Left (`ProjectSidebar`):** Create projects (`+ New Project`), open the pinned **`Live Brief (.docx)`**, switch between unlimited chat threads in the same project, or start **`+ New Chat`** (e.g., *WhatsApp Follow-up*).
   - **Center (`ChatCanvas`):** Paste client requests, dictate in 3 languages (`Dictate 60s`), or upload PDF/DOCX/screenshots (`Attach OCR / PDF`). The first message generates Brief `v1` and slides open the right panel; subsequent instructions (*"Exclude tax calculation and set Maya as approver"*) or follow-ups patch the same brief live (`v2 -> v3`) and highlight updated sections in emerald.
   - **Right (`BriefSlideOverPanel`):** Hold and drag left/right on the vertical grip handle or header bar to resize (`340px`–`72vw`) or slide shut (`Esc` also closes; when closed, click or drag left on the right-edge `BRIEF` tab to reopen). Switch cleanly between **`Brief (.docx)`** (inline editing, explicit exclusions, 4-field Pass/Fail Done criteria, provenance), **`Clarify (N)`** (edit questions/pills & publish Clarity Link), and **`3D Atlas`** (live Three.js graph).
4. **Zero-Login Client Clarity Link (`/c/[token]`):** Clients switch between **English | தமிழ் | हिन्दी**, answer quick-tap pills / A/B trade-off cards / date pickers / custom notes, pass vagueness checks, and sign with **Full Name + Role + Aligned Scope Baseline**. Submission locks into a Read-Only Receipt and syncs within 5 seconds into the freelancer's active chat as a `system` update.
5. **Lock, Scope Creep Guard & `.docx` Export:** Clicking **Lock Baseline** seals `locked_snapshot` (enforcing waiver reason if open critical collisions remain). Any subsequent client message pasted into chat automatically triggers **Scope Creep Guard** inline with dual-quote proof, matched exclusions, a 3-option Change-Order reply, and 1-click **Apply as Change Order**. **Download .docx** streams a formatted Microsoft Word `.docx` file.

---

## 2. Project Features Summary

- **Warm Cream / Charcoal / Emerald Theme + Light & Dark Modes** (`globals.css`, `ThemeProvider`).
- **Zero-Fabrication Verbatim Citations:** `Verified` vs. `Paraphrased` quote match badges and hoverable source highlighting (`SourceMessagePane`).
- **Transparent Readiness v2 HUD:** Shows `score% ready` plus explicit penalty formula (`base% − 15%×Crit − 5%×Warn`, `79%` cap on open critical collisions).
- **Interactive 3D Scope Atlas (`@react-three/fiber` + Three.js):** Embedded directly inside the `3D Atlas` slide-over tab as well as `/brief/[id]?view=atlas`.
- **Conversational Greeting Tolerance:** Scope Creep Guard filters pleasantries (`"Hey quick update..."`) so only concrete scope asks trigger Change Orders.
- **3-Language Voice & OCR:** `en-IN`, `ta-IN`, `hi-IN` dictation (`useSpeechToText`) and drag-and-drop PDF/DOCX/screenshot OCR (`AttachmentUploader`).

---

## 3. Frontend Architecture & Key Files

```text
frontend/src/
├── app/
│   ├── page.tsx                         # Landing page (/)
│   ├── start/page.tsx                   # 4-step workflow onboarding (/start)
│   ├── dashboard/page.tsx               # Compact single-viewport Dashboard (/dashboard)
│   ├── workspace/page.tsx               # Auto-creates or opens latest project (/workspace)
│   ├── workspace/[projectId]/page.tsx   # Main 3-Zone Claude-style Workspace
│   ├── c/[token]/page.tsx               # Zero-login 3-lang Client Clarity Link & Receipt
│   ├── new/page.tsx                     # Legacy standalone streaming intake
│   ├── brief/[id]/page.tsx              # Legacy multi-pane brief workspace
│   └── brief/[id]/guard/page.tsx        # Legacy standalone Scope Creep Guard
├── components/
│   ├── claude-workspace/                # WorkspaceHeader, ProjectSidebar, ChatCanvas, BriefSlideOverPanel, BriefDocxView, ClarifyEditorTab
│   ├── atlas/                           # LazyAtlas, AtlasViewer, AtlasCanvas, CameraRig, ListView, TimelineView
│   ├── clarity/                         # ClarityQuestionCard, ReceiptSummary, ExpiredLinkView
│   ├── guard/                           # ScopeDiffCard, ChangeOrderReplyCard
│   ├── intake/                          # AttachmentUploader, VoiceInputButton, SamplePromptChips, LanguageSelector
│   ├── journey/                         # LockBaselineDialog, JourneyRail, ClarificationInterview, HistoryPanel
│   ├── ui/                              # AppShell, AppHeader, BrandMark, Button, Card, Modal, ProgressBar, Toast, ThemeToggle
│   └── workspace/                       # AuditItemCard, ExclusionsAndDonePanel, ScopeReadinessMeter, SourceMessagePane, ClarityLinkModal
├── hooks/
│   ├── useProjectSync.ts                # 5s SWR polling for active Clarity Link -> WorkspaceProject sync
│   ├── useBriefSync.ts                  # 5s SWR polling for legacy /brief/[id]
│   ├── useQuoteHighlight.ts
│   ├── useSpeechToText.ts
│   └── usePrefersReducedMotion.ts
├── lib/
│   ├── apiClient.ts                     # Express API + SSE + /api/projects/* + blob .docx download + workspaceProjectToBriefDetail
│   ├── readiness.ts                     # Readiness v2 calculation
│   ├── atlas/ & journey/                # Pure 3D layout & journey state helpers
└── types/brief.ts                       # Shared TypeScript contracts
```

---

## 4. Visual Screen-by-Screen Walkthrough (Playwright Captures)

### 4.1 Landing Showcase — `/`
Editorial overview introducing the Zero-Fabrication Scoping Firewall, live 3D Scope Atlas preview, trust guarantees, and FAQ.

![Landing Showcase](./docs/screenshots/01-landing.png)

---

### 4.2 Workflow Preferences Onboarding — `/start`
4-step preferences wizard configuring role, project types, request sources, and default output language.

![Onboarding Preferences](./docs/screenshots/02-onboarding-start.png)

---

### 4.3 Single-Viewport Dashboard — `/dashboard`
Compact, zero-page-scroll dashboard with inline Quick-Start (`New Project` / `Start Brief`), 4-metric KPI strip, scrollable **Projects** list (`Open` / `3D`), and tabbed **Open Decisions | Activity** card.

![Single-Viewport Dashboard](./docs/screenshots/03-dashboard.png)

---

### 4.4 Workspace Empty Starter — `/workspace/[projectId]`
Minimalist 3-zone Claude-style layout with collapsible project/chat sidebar on the left, calm prompt starter + multimodal composer in the center, and the pull-left **`BRIEF`** edge handle on the right.

![Workspace Empty Starter](./docs/screenshots/04-workspace-empty.png)

---

### 4.5 Workspace Live Chat + Draggable Brief Slide-Over — `/workspace/[projectId]`
Sending a client brief populates `Bakery_Website_Scoping_Audit_Brief.docx v1` and slides open the press-and-draggable right panel showing inline-editable Confirmed Scope items with verified quote citations, Open Decisions, Explicit Exclusions, and Definition of Done.

![Workspace Live Brief Slide-Over](./docs/screenshots/05-workspace-brief-slideover.png)

---

### 4.6 Slide-Over `Clarify` Tab — Question & Pill Editor + Active Link
Review and edit open questions, customize quick-tap pills (with date-picker clutter removed), and click **Publish & Share Clarity Link** for 1-click WhatsApp/Email sharing.

![Workspace Clarify Tab](./docs/screenshots/06-workspace-clarify-tab.png)

---

### 4.7 Slide-Over `3D Atlas` Tab — Interactive Three.js Graph
Embedded 3D Scope Atlas reading directly from the project's live `briefData`, updating automatically whenever chat messages or inline edits resolve requirements.

![Workspace 3D Atlas Tab](./docs/screenshots/07-workspace-3d-atlas-tab.png)

---

### 4.8 Locked Baseline & Inline Scope Creep Guard in Chat
Once **Lock Baseline** is confirmed, pasting a mid-project request into chat triggers **Scope Creep Guard** inline with dual-quote proof, 3-Option Change-Order Reply, and **Apply as Change Order**. Notice the right-edge `BRIEF` grip handle available for click or left-drag reopening.

![Workspace Locked Scope Creep Guard](./docs/screenshots/08-workspace-locked-scopeguard.png)

---

### 4.9 Zero-Login Client Clarity Link — `/c/[token]`
Mobile-first client form with instant **English | தமிழ் | हिन्दी** switching, **`Answered X of Y`** momentum bar, clean `1 of N` headers, option pills, date pickers, custom text fallback, and non-overlapping **Sign-Off Attestation** (`Full Name`, `Role`, `Aligned Scope Baseline` checkbox).

![Client Clarity Link Form](./docs/screenshots/09-client-clarity-link.png)

---

### 4.10 Legacy Standalone Routes (Preserved for Backward Compatibility)
The legacy intake (`/new`), standalone brief workspace (`/brief/[id]`), and standalone Scope Creep Guard (`/brief/[id]/guard`) routes remain available for older `/brief/[id]` records.

---

## 5. Build, Tests & Environment

Key variables in [frontend/.env.example](frontend/.env.example): `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api`, `BACKEND_URL=http://localhost:4000` (enables same-origin `/api/:path*` proxy in `next.config.ts`), `NEXT_PUBLIC_ENABLE_VOICE_FALLBACK=true`.

```powershell
cd d:\hackathon\briefReady\frontend
npx tsc --noEmit   # 0 errors
npm test           # Vitest: 19 test files, 101 tests passing
npm run build      # Next.js 15.5.29 production build
npm start          # Serve on http://localhost:3000
```
