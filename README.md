<div align="center">

# BriefReady

**Zero-Fabrication Scoping Firewall & Live `.docx` Brief Workspace**

*Turn fragmented client messages, voice notes, and reference screenshots into verified project baselines — and defend agreed scope automatically.*

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-222222?style=flat-square&logo=express)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-JSONB-4169E1?style=flat-square&logo=postgresql)](https://www.postgresql.org/)

[Overview](#-the-project) · [Problem](#-the-problem) · [Solution](#-the-solution) · [Screenshots](#-ui-screenshots) · [Use Case](#-use-case-walkthrough) · [Flowchart](#-end-to-end-flowchart) · [Architecture](#-architecture) · [Tech Stack](#-tech-stack) · [Quick Start](#-quick-start)

</div>

---

## 📌 The Project

**BriefReady** is an evidence-backed scoping workspace built for freelancers, studios, and agencies. Instead of letting an AI invent missing project details, BriefReady enforces a **Zero-Fabrication Scoping Firewall**: every confirmed deliverable, date, or constraint must trace back to an exact client quote, while vague or missing requirements are surfaced as structured gaps and resolved through a 3-language **Client Clarity Link** (`EN / தமிழ் / हिन्दी`) before work begins.

Each project owns **one single Live Brief** (`brief_data` JSONB compiled on demand to a real Word `.docx`) and **unlimited chat threads** (*Initial Request*, *WhatsApp Follow-ups*, *Change Orders*) inside a calm, minimalist workspace with a Claude Docs-style editorial document panel.

---

## ⚠️ The Problem

Freelance and agency projects rarely fail during coding — they fail during scoping:

1. **Fragmented Client Intake:** Requirements arrive across WhatsApp messages, emails, voice notes (often in regional languages like Tamil or Hindi), and PDF/image mockups.
2. **AI Hallucination Risk:** Generic LLM summarizers silently fill in unstated deadlines, budgets, or deliverables ("5 pages, 2 revisions") as if the client agreed to them.
3. **Hidden Archetype Gaps:** A client asking for *"an online store"* often forgets payment gateways, SKU upload ownership, and shipping/tax rules until mid-project.
4. **Scope Creep Disputes:** Without a locked baseline and explicit exclusions, post-launch requests (*"Can we also add automated tax calculation?"*) turn into awkward unpaid rework.

---

## ✅ The Solution

BriefReady solves scoping from intake to post-lock defense:

| Capability | How BriefReady Works |
| :--- | :--- |
| **Smart Chat Intent Router** | Automatically routes casual greetings & brief Q&A (`chat_qa`) without mutating the brief, while running Zero-Fabrication extraction/patching (`brief_update`) or Scope Guard (`scope_guard`) only on real requirements or edits. |
| **Zero-Fabrication Quote Verifier** | Every `CONFIRMED` item is matched against the client's raw message (`exact`, `normalized`, or `paraphrased` offset). Unverified claims are downgraded to `UNCLEAR` or `MISSING`. |
| **Project-Type Mandatory Rubric** | Classifies projects (`PORTFOLIO_BROCHURE`, `ECOMMERCE`, `BOOKING_SERVICE`, `SAAS_WEB_APP`, `CONTENT_CMS`, `GENERAL`), checks universal + relevant archetype dimensions (e.g., `Lead Form` only when a form is mentioned), and gives zero readiness penalty for unrequested `TECHNICAL` items. |
| **Multimodal Intake & Visual Style Extraction** | Supports pasted text, **Sarvam STT voice dictation**, **PDF/DOCX/image OCR**, client-side screenshot compression (`1280px` JPEG), `[Visual Style Summary]` extraction for design reference screenshots, and graceful `unverified` fallback if Vision OCR is unavailable. |
| **Zero-Login Client Clarity Link** | Publishes a cryptographic `/c/[token]` micro-form translated into **English, Tamil (தமிழ்), and Hindi (हिन्दी)**. Clients pick options, dictate answers, or choose **"Leave to freelancer's discretion"** (`CLIENT_DELEGATED`), syncing live back to the workspace in 5 seconds. |
| **Baseline Lock & Scope Creep Guard** | Locking the baseline snapshots `brief_data` and switches chat into **Scope Creep Guard** mode — detecting `IN_SCOPE`, `GREY_AREA`, and `OUT_OF_SCOPE` clauses with dual-quote proof and a 3-option Change-Order reply. |
| **Real `.docx` Export & iOS-Safe Sessions** | Compiles `brief_data` into a formatted Microsoft Word `.docx` document on demand, and pairs first-party `/api` proxy cookies with a signed `X-BriefReady-Session` header fallback for iOS Safari & in-app browsers. |

---

## 🖼️ UI Screenshots

### 1. Editorial Landing & Overview (`/`)
Interactive landing experience introducing the Zero-Fabrication Firewall, Ember editorial typography, and live Scope Guard showcase.

![BriefReady Landing and Overview](./docs/screenshots/01-landing.png)

### 2. Grok-Inspired Minimalist Workspace (`/workspace/[projectId]`)
Collapsible project/chat sidebar on the left, spacious borderless chat canvas with optimistic progress stages, voice dictation, and screenshot paste/upload (`Ctrl+V`).

![Minimalist Workspace Empty State](./docs/screenshots/04-workspace-empty.png)

### 3. Claude Docs Editorial Brief Panel
Full-bleed borderless right-side document canvas with a slim top bar (`Brief`, `Questions`, `Scope Atlas`, `% ready` popover, `Editing`/`Reading`, `Clarity Link`), numbered serif sections, and a floating bottom action pill.

![Live Brief Slide-Over Panel](./docs/screenshots/05-workspace-brief-slideover.png)

### 4. Questions / Clarify Editor & Clarity Link Publisher
Review and customize prioritized questions (`option_pills`, `binary_toggle`, `date_picker`, `free_text`) and inspect open scope collisions before publishing a 7-day Clarity Link.

![Clarify Tab in Workspace](./docs/screenshots/06-workspace-clarify-tab.png)

### 5. Interactive 3D Scope Atlas (`/workflow-3d` & Slide-Over Tab)
Three.js graph visualizing confirmed requirements, open gaps, and scope collisions directly from `briefData`.

![3D Scope Atlas Tab](./docs/screenshots/07-workspace-3d-atlas-tab.png)

### 6. Zero-Login 3-Language Client Clarity Link (`/c/[token]`)
Mobile-friendly client sign-off form with `EN / தமிழ் / हिन्दी` language switching, progress tracking, and **"Leave to freelancer's discretion"** delegation.

![Client Clarity Link Form](./docs/screenshots/09-client-clarity-link.png)

### 7. Locked Baseline & Inline Scope Creep Guard
Once locked, pasting new client messages triggers automatic out-of-scope detection, exclusion matching, and a 3-option Change-Order reply card.

![Locked Baseline Scope Creep Guard](./docs/screenshots/08-workspace-locked-scopeguard.png)

---

## 🎯 Use Case Walkthrough

**Scenario:** *A client sends a short WhatsApp voice note or message: "Build a modern online bakery store, launch 2026-12-15, photos ready 2026-12-20."*

1. **Intake & Audit:** The freelancer pastes or dictates the message in `/workspace/[projectId]`. BriefReady classifies it as `ECOMMERCE`, extracts `"modern"` as `UNCLEAR`, flags the `TEMPORAL_PARADOX` (`2026-12-20` photo handoff after `2026-12-15` launch), and synthesizes missing `ECOMMERCE` requirements (*Payment Gateway*, *Catalog Ownership*, *Shipping & Tax Rules*).
2. **Design Reference Paste (`Ctrl+V`):** Pasting a reference website screenshot with *"take design inspiration from it"* compresses the image client-side, extracts `[Visual Style Summary]`, updates the existing open `Design style` item in-place (instead of duplicating it), and immediately resolves Q2.
3. **Clarify & Delegate:** The freelancer opens **Questions**, publishes a 7-day **Clarity Link**, and sends it to the client. The client opens `/c/[token]` in English, Tamil, or Hindi, resolves the date paradox, picks Stripe, and clicks **"Leave to freelancer's discretion"** on shipping/tax rules.
4. **Live Sync & Lock:** Within 5 seconds, the workspace updates with a `clarity_sync` system message and `[Client Delegated]` provenance. The freelancer adds `"Automated tax API"` to Explicit Exclusions and clicks **Lock Baseline**.
5. **Scope Creep Defense:** Two weeks later, the client messages: *"Please also include automated tax calculation in checkout."* BriefReady flags it `OUT_OF_SCOPE` against the locked exclusion and drafts a polite 3-option reply (*Phase 2*, *Scope Swap*, or *Paid Change Order*).
6. **Export:** At any stage, clicking **Download `.docx`** in the floating pill generates a clean Word contract ready for client records.

---

## 🔀 End-to-End Flowchart

```mermaid
flowchart TD
    A["Client Input (Paste / Voice / Compressed Image OCR)"] --> B{"Smart Intent Router"}
    B -- "chat_qa (Greeting / Q&A)" --> B1["Answer from Brief Context (No Mutation)"]
    B -- "brief_update" --> C["LLM Audit / Patch + 3-Tier Quote Verifier"]
    C --> D["Archetype Rubric, Cascade Dedup & Collision Linter"]
    D --> E{"Any Unclear, Missing, or Collision?"}
    E -- "Yes" --> F["Publish 3-Language Clarity Link (/c/token)"]
    F --> G["Client Answers or Clicks Leave to Discretion"]
    G --> H["5s Live Sync Patches Single Project Brief (v2+)"]
    H --> E
    E -- "No / Waived" --> I["Lock Baseline Snapshot"]
    I --> J["New Client Message in Chat"]
    B -- "scope_guard (Locked)" --> K{"Scope Creep Guard"}
    J --> K
    K -- "Conversational Filler" --> L["Answered / Ignored Cleanly"]
    K -- "In Scope" --> M["Confirmed Against Baseline"]
    K -- "Grey Area / Out of Scope" --> N["3-Option Change-Order Reply Card"]
    N -- "Apply Change Order" --> O["Append to Brief & Increment Version"]
    I --> P["Export Formatted Word (.docx)"]
    O --> P
```

---

## 🏗️ Architecture

BriefReady separates the **Single Source of Truth (`brief_data` JSONB)** from on-demand `.docx` generation so every chat turn, inline edit, and Clarity Link sync remains fast, atomic, and versioned.

```text
briefReady/
├── frontend/                              # Next.js 15 App Router UI (5 pages)
│   ├── next.config.ts                     # Same-origin /api/* proxy rewrites via BACKEND_URL
│   └── src/
│       ├── app/
│       │   ├── page.tsx                   # Landing Overview (/)
│       │   ├── workflow-3d/page.tsx       # Standalone 3D Scope Atlas (/workflow-3d)
│       │   ├── workspace/page.tsx         # Auto-create or open latest project (/workspace)
│       │   ├── workspace/[projectId]/     # Minimalist chat + Claude Docs brief panel
│       │   └── c/[token]/page.tsx         # Zero-login 3-language Client Clarity Link
│       ├── components/
│       │   ├── claude-workspace/          # WorkspaceHeader, ProjectSidebar, ChatCanvas, BriefSlideOverPanel, BriefDocxView, ClarifyEditorTab
│       │   ├── atlas/                     # LazyAtlas, AtlasViewer, AtlasCanvas, CameraRig
│       │   ├── clarity/                   # ClarityQuestionCard, ReceiptSummary, ExpiredLinkView
│       │   ├── guard/                     # ScopeDiffCard, ChangeOrderReplyCard
│       │   ├── intake/                    # VoiceInputButton, AttachmentUploader, LanguageSelector
│       │   └── landing/                   # Ember editorial sections & interactive demos
│       └── lib/
│           ├── apiClient.ts               # Same-origin /api client + X-BriefReady-Session fallback
│           └── compressImage.ts           # Client-side canvas resize (1280px JPEG) before OCR
└── backend/                               # Express 5 + TypeScript API (Vercel serverless ready)
    └── src/
        ├── routes/                        # /api/projects, /api/clarity, /api/speech, /api/attachments, /api/briefs
        ├── controllers/                   # Validation, session ownership, SSE & REST handlers
        ├── middleware/
        │   └── session.ts                 # Signed br_session cookie + X-BriefReady-Session header fallback
        └── services/
            ├── adaptionClient.ts          # Adaption Responses API, selective retry, Vision OCR + style cues
            ├── attachment.service.ts      # PDF / DOCX / TXT / Vision OCR with unverified fallback
            ├── auditStream.service.ts     # English-pivot extraction & archetype detection
            ├── substringVerifier.ts       # Exact / normalized / paraphrased quote verifier
            ├── readinessAndLinter.ts      # 6-dim + conditional archetype rubric, paradox & Done linter
            ├── continuousChat.service.ts  # Intent Router + initial_audit / draft_patch / scope_guard
            ├── scopeGuard.service.ts      # Filler filter, exclusion matcher, 3-option replies
            ├── clarityLink.service.ts     # 3-language translation & vagueness re-check
            ├── docxExport.service.ts      # Dynamic Word (.docx) compiler
            └── project.repository.ts      # PostgreSQL JSONB + local file fallback repository
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, SWR, Lucide Icons, Three.js / `@react-three/fiber` / `@react-three/drei` |
| **Backend** | Node.js, Express 5, TypeScript, Zod 4, `docx`, `pdf-parse`, `mammoth`, `multer`, `express-rate-limit` |
| **Database** | PostgreSQL (`pg` + JSONB) with automatic local JSON repository fallback for zero-setup dev |
| **AI & Multimodal** | Adaption Labs Responses API (`deepseek-v4-flash` text/JSON, `gemma-4-31b-it` Vision OCR & style summary), Sarvam AI Speech-to-Text (`saaras:v4`) |
| **Testing** | Vitest, Supertest |

---

## 🚀 Quick Start

### 1. Start the Backend (`backend/`)
```powershell
cd backend
npm install
npm run dev
```
*(Optional — run PostgreSQL migrations if `DATABASE_URL` is configured:)*
```powershell
npm run db:migrate
```

### 2. Start the Frontend (`frontend/`)
```powershell
cd frontend
npm install
npm run dev
```
Open **http://localhost:3000** in your browser.

### 3. Verification Commands
- **Backend:** `cd backend; npm run typecheck; npm test; npm run build` (`10` test files, `27` tests passing)
- **Frontend:** `cd frontend; npx tsc --noEmit; npm test; npm run build` (`22` test files, `113` tests passing)

---

## 📚 Detailed Documentation

- **Backend Reference:** [BACKEND_DOCUMENTATION.md](./BACKEND_DOCUMENTATION.md)
- **Frontend Reference:** [FRONTEND_DOCUMENTATION.md](./FRONTEND_DOCUMENTATION.md)
