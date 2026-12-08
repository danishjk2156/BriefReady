# BriefReady — Frontend Documentation, User Workflow & Visual Guide

Comprehensive documentation for the **BriefReady Next.js 15 App Router + React 19 + Three.js** frontend (`frontend/`), covering the 5-page application structure, Grok-inspired minimalist workspace, Claude Docs editorial brief panel, client-side image compression, iOS-safe session handling, and visual screen captures.

---

## 1. Complete End-to-End User Workflow (5-Page Architecture)

```text
  [1] Entry & Exploration
  Landing Overview (/) ──▶ Interactive 3D Scope Atlas (/workflow-3d)
         │
         ▼
  [2] Workspace Entry (/workspace) ──▶ Auto-opens latest project or creates new
         │
         ▼
  [3] Minimalist Chat + Editorial Brief Studio (/workspace/[projectId])
  ┌──────────────────┬───────────────────────────────┬─────────────────────────────────┐
  │ ProjectSidebar   │ ChatCanvas                    │ BriefSlideOverPanel (Drag↔)     │
  │ (Collapsible)    │ · Grok-style borderless feed  │ · Slim top bar (h-11)           │
  │ · + New Project  │ · Optimistic 3-stage progress │ · Brief | Questions | Scope Atlas│
  │ · Flat projects  │ · Paste / Voice / Compressed  │ · % ready popover + Archetype   │
  │ · Live Brief     │   Screenshot (1280px JPEG)    │ · Editing / Reading toggle      │
  │ · Active chats   │ · Intent-routed Q&A / Patch / │ · Floating bottom action pill:  │
  │ · + New Chat     │   Locked Scope Creep Guard    │   Download | Lock | Questions | Ask│
  └──────────────────┴───────────────────────────────┴─────────────────────────────────┘
                                                     │
                                        Publish & Share Clarity Link
                                                     ▼
  [4] Client Confirmation (/c/[token])              [5] Protection & Export
  · Instant EN | தமிழ் | हिन्दी toggle            · 5s SWR auto-sync back to Chat
  · Option pills, A/B trade-offs, Date picker       · Lock Baseline (or Waiver Log)
  · Signer Name + Role + Scope Alignment Box        · Scope Creep Guard inline in Chat
  · Immutable Read-Only Receipt                     · Download formatted Word .docx
```

### Step-by-Step User Journey
1. **Landing Overview (`/`) & 3D Scope Atlas (`/workflow-3d`):** Users start on the Ember-themed Overview page (`/`) or explore the standalone 3D Scope Atlas workflow (`/workflow-3d`).
2. **Workspace Entry (`/workspace`):** Automatically loads the user's latest project or creates a fresh project workspace and routes to `/workspace/[projectId]`.
3. **Minimalist Workspace (`/workspace/[projectId]`):**
   - **Collapsible Left Sidebar (`ProjectSidebar`):** Toggled by a single top-left button in `WorkspaceHeader`. Shows `+ New Project`, flat project rows with readiness `%` / `Locked` status and hover `⋮` (**Rename**, **Delete**), and expands **only the active project** to show its pinned `Live Brief (.docx)` link, chat threads, and `+ New Chat`.
   - **Center Chat Canvas (`ChatCanvas`):** Borderless, spacious layout with a floating capsule composer (`Enter` to send, `Shift+Enter` for newline), voice dictation (`VoiceInputButton`), attachment/screenshot paste (`Ctrl+V`), and optimistic message append with staged progress (`Reading request...` -> `Auditing...` -> `Updating Live Brief...`). Casual greetings and Q&A (`chat_qa`) answer cleanly without showing a `Brief.docx · vN` pill.
   - **Claude Docs Editorial Brief Panel (`BriefSlideOverPanel` + `BriefDocxView`):** Draggable right-hand panel (`340px`–`72vw`) featuring:
     - **Single slim top bar (`h-11`):** `Brief` / `Questions (N)` / `Scope Atlas` switcher + `% ready` pill (opening a popover with `Scope Readiness` breakdown & `Archetype` selector) on the left; `Editing`/`Reading` toggle, `Clarity Link`, and `×` close on the right.
     - **Full-bleed editorial canvas (`BriefDocxView`):** Sits directly on `--bg-canvas` (`max-w-[660px]`) with `font-editorial` serif headings (`1. Project Objective`, `2. Confirmed Scope`, `3. Open Decisions`, `4. Exclusions`), inline muted quote citations, and hover-only edit/delete controls in `Editing` mode.
     - **Floating centered bottom pill:** `Download .docx`, `Lock Baseline`, `Questions (N)`, and `Ask BriefReady` (focuses `[data-chat-composer="true"]`).
4. **Zero-Login Client Clarity Link (`/c/[token]`):** Clients switch between **English | தமிழ் | हिन्दी**, answer quick-tap pills / A/B trade-off cards / date pickers / custom notes, or click **"Leave to freelancer's discretion"**, then sign with **Full Name + Role + Aligned Scope Baseline**.
5. **Lock, Scope Creep Guard & `.docx` Export:** Locking snapshots `briefData` and switches chat into **Scope Creep Guard** mode, surfacing dual-quote proof and a 3-option Change-Order reply card (`ScopeDiffCard`, `ChangeOrderReplyCard`).

---

## 2. Key Frontend Features & Reliability Safeguards

- **Same-Origin Proxy & iOS WebKit Session Fallback ([apiClient.ts](frontend/src/lib/apiClient.ts), [next.config.ts](frontend/next.config.ts)):**
  - `API_BASE` defaults to `'/api'` so Vercel requests route through Next.js `beforeFiles` rewrites (`BACKEND_URL`) and stay first-party.
  - Every `fetch` request reads `localStorage.getItem('br_session_token')` (guarded for private mode) into the `X-BriefReady-Session` header alongside `credentials: 'include'`, and persists any returned `X-BriefReady-Session` response header.
  - Cross-device `403 FORBIDDEN_SESSION` errors on `/workspace/[projectId]` show a clear message directing users to **Clarity Link** for cross-device sharing or **Start a New Project**.
- **Client-Side Screenshot Compression ([compressImage.ts](frontend/src/lib/compressImage.ts)):**
  - Before uploading pasted (`Ctrl+V`) or selected images (`.png`, `.jpg`, `.jpeg`, `.webp`) to `/api/attachments/extract`, resizes on an HTML `<canvas>` to max `1280px` and re-encodes as `image/jpeg` (`0.8` quality), preventing `413` payload rejections and speeding up Vision OCR.
  - Forwards optional message context (e.g., *"take design inspiration from it"*) so backend Vision OCR returns both `extractedText` and `visualStyleSummary`, while gracefully handling `visionStatus: 'unverified'` without blocking chat.
- **Ember Warm-Charcoal & Terracotta Theme:** Preserves `--bg-canvas`, `--bg-surface`, `--bg-subtle`, `--brand`, and `--border` tokens across light and dark modes (`globals.css`, `ThemeProvider`).

---

## 3. Frontend Architecture & Key Files

```text
frontend/
├── next.config.ts                           # /api/:path* rewrites when BACKEND_URL is set
└── src/
    ├── app/
    │   ├── page.tsx                         # Landing Overview (/)
    │   ├── workflow-3d/page.tsx             # 3D Scope Atlas walkthrough (/workflow-3d)
    │   ├── workspace/page.tsx               # Auto-creates or opens latest project (/workspace)
    │   ├── workspace/[projectId]/page.tsx   # Main 3-Zone Workspace
    │   └── c/[token]/page.tsx               # Zero-login 3-lang Client Clarity Link & Receipt
    ├── components/
    │   ├── claude-workspace/                # WorkspaceHeader, ProjectSidebar, ChatCanvas, BriefSlideOverPanel, BriefDocxView, ClarifyEditorTab
    │   ├── atlas/                           # LazyAtlas, AtlasViewer, AtlasCanvas, CameraRig, ListView, TimelineView
    │   ├── clarity/                         # ClarityQuestionCard, ReceiptSummary, ExpiredLinkView
    │   ├── guard/                           # ScopeDiffCard, ChangeOrderReplyCard
    │   ├── intake/                          # AttachmentUploader, VoiceInputButton, SamplePromptChips, LanguageSelector
    │   ├── journey/                         # LockBaselineDialog, JourneyRail, ClarificationInterview
    │   ├── landing/                         # Overview sections & interactive Scope Guard demos
    │   └── ui/                              # AppShell, AppHeader, BrandMark, Button, Card, Modal, Toast, ThemeToggle
    ├── hooks/
    │   ├── useProjectSync.ts                # 5s SWR polling for active Clarity Link -> WorkspaceProject sync
    │   ├── useQuoteHighlight.ts
    │   ├── useSpeechToText.ts
    │   └── usePrefersReducedMotion.ts
    ├── lib/
    │   ├── apiClient.ts                     # Same-origin /api client, SSE, .docx download, X-BriefReady-Session fallback
    │   ├── compressImage.ts                 # Client-side canvas image resize & JPEG compression
    │   ├── readiness.ts                     # Readiness v2 calculation
    │   └── atlas/ & journey/                # Pure 3D layout & journey state helpers
    └── types/brief.ts                       # Shared TypeScript contracts
```

---

## 4. Visual Screen-by-Screen Walkthrough

### 4.1 Landing Overview — `/`
Editorial overview introducing the Zero-Fabrication Scoping Firewall, trust guarantees, and Scope Guard showcase.

![Landing Showcase](./docs/screenshots/01-landing.png)

### 4.2 Minimalist Workspace Starter — `/workspace/[projectId]`
Collapsible project/chat sidebar on the left, calm prompt starter + floating capsule composer in the center, and right-edge `BRIEF` handle.

![Workspace Empty Starter](./docs/screenshots/04-workspace-empty.png)

### 4.3 Live Brief Slide-Over Panel — `/workspace/[projectId]`
Editorial brief document showing Confirmed Scope items with verified quote citations, Open Decisions, Explicit Exclusions, and Definition of Done.

![Workspace Live Brief Slide-Over](./docs/screenshots/05-workspace-brief-slideover.png)

### 4.4 `Questions` / Clarify Editor — `/workspace/[projectId]`
Review and edit open questions, customize quick-tap pills, inspect open scope collisions, and publish a 7-day Clarity Link.

![Workspace Clarify Tab](./docs/screenshots/06-workspace-clarify-tab.png)

### 4.5 `Scope Atlas` (3D Graph) — `/workspace/[projectId]` & `/workflow-3d`
Interactive Three.js graph reading directly from the project's live `briefData`, updating automatically whenever chat messages or inline edits resolve requirements.

![Workspace 3D Atlas Tab](./docs/screenshots/07-workspace-3d-atlas-tab.png)

### 4.6 Locked Baseline & Inline Scope Creep Guard
Once **Lock Baseline** is confirmed, pasting a mid-project request into chat triggers **Scope Creep Guard** inline with dual-quote proof, 3-Option Change-Order Reply, and **Apply as Change Order**.

![Workspace Locked Scope Creep Guard](./docs/screenshots/08-workspace-locked-scopeguard.png)

### 4.7 Zero-Login Client Clarity Link — `/c/[token]`
Mobile-first client form with instant **English | தமிழ் | हिन्दी** switching, option pills, date pickers, **"Leave to freelancer's discretion"** delegation, and signed attestation receipt.

![Client Clarity Link Form](./docs/screenshots/09-client-clarity-link.png)

---

## 5. Build, Tests & Environment

Key variables in [frontend/.env.example](frontend/.env.example) (and Vercel Environment Variables):
- `NEXT_PUBLIC_API_BASE_URL=/api` (recommended for production/Vercel so requests stay first-party)
- `BACKEND_URL=https://<your-backend-url>` (enables `/api/:path*` rewrites in `next.config.ts`)
- `NEXT_PUBLIC_ENABLE_VOICE_FALLBACK=true`

```powershell
cd d:\hackathon\briefReady\frontend
npx tsc --noEmit   # 0 errors
npm test           # Vitest: 22 test files, 113 tests passing
npm run build      # Next.js 15.5.29 production build
npm start          # Serve on http://localhost:3000
```
