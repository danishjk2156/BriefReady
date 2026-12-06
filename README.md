<div align="center">

# BriefReady

**Zero-Fabrication Scoping Firewall & Live `.docx` Brief Workspace**

*Turn fragmented client messages, voice notes, and screenshots into verified project baselines — and defend agreed scope automatically.*

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-222222?style=flat-square&logo=express)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-JSONB-4169E1?style=flat-square&logo=postgresql)](https://www.postgresql.org/)

[Overview](#-the-project) · [Problem](#-the-problem) · [Solution](#-the-solution) · [Screenshots](#-ui-screenshots) · [Use Case](#-use-case-walkthrough) · [Flowchart](#-end-to-end-flowchart) · [Architecture](#-architecture) · [Tech Stack](#-tech-stack) · [Implementation Plan](#-technical-implementation-plan) · [Quick Start](#-quick-start)

</div>

---

## 📌 The Project

**BriefReady** is an evidence-backed scoping workspace built for freelancers, studios, and agencies. Instead of letting an AI invent missing project details, BriefReady enforces a **Zero-Fabrication Scoping Firewall**: every confirmed deliverable, date, or constraint must trace back to an exact client quote, while vague or missing requirements are surfaced as structured gaps and resolved through a 3-language **Client Clarity Link** (`EN / தமிழ் / हिन्दी`) before work begins.

Each project owns **one single Live Brief** (`brief_data` JSONB compiled on demand to a real Word `.docx`) and **unlimited chat threads** (*Initial Request*, *WhatsApp Follow-ups*, *Change Orders*) inside a calm, minimalist workspace.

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
| **Zero-Fabrication Quote Verifier** | Every `CONFIRMED` item is matched against the client's raw message (`exact`, `normalized`, or `paraphrased` offset). Unverified claims are downgraded to `UNCLEAR` or `MISSING`. |
| **Project-Type Mandatory Rubric** | Automatically classifies projects (`PORTFOLIO_BROCHURE`, `ECOMMERCE`, `BOOKING_SERVICE`, `SAAS_WEB_APP`, `CONTENT_CMS`, `GENERAL`) and flags missing archetype-specific requirements alongside the 6 universal rubric dimensions. |
| **Multimodal & 3-Language Intake** | Supports pasted text, **Sarvam STT voice dictation**, and **PDF/DOCX/image OCR** extraction with English-pivot auditing across **English, Tamil (தமிழ்), and Hindi (हिन्दी)**. |
| **Zero-Login Client Clarity Link** | Publishes a cryptographic `/c/[token]` micro-form translated into all 3 languages. Clients pick options, dictate answers, or choose **"Leave to freelancer's discretion"** (`CLIENT_DELEGATED`), syncing live back to the workspace in 5 seconds. |
| **Baseline Lock & Scope Creep Guard** | Locking the baseline snapshots `brief_data` and switches the chat into **Scope Creep Guard** mode—detecting `IN_SCOPE`, `GREY_AREA`, and `OUT_OF_SCOPE` clauses with dual-quote proof and a 3-option Change-Order reply. |
| **Real `.docx` Export** | Compiles the structured `brief_data` into a formatted Microsoft Word `.docx` document with confirmed items, `[Client Delegated]` provenance, Definition of Done criteria, and explicit exclusions. |

---

## 🖼️ UI Screenshots

### 1. Overview & 3D Scope Atlas (`/`)
Interactive landing experience introducing the Zero-Fabrication Firewall and live 3D Scope Atlas visualization.

![BriefReady Overview and 3D Scope Atlas](./docs/screenshots/01-landing.png)

### 2. Minimalist Workspace & Multimodal Intake (`/workspace/[projectId]`)
Claude-style calm chat canvas with sample prompts, voice dictation, and attachment/OCR upload.

![Minimalist Workspace Empty State](./docs/screenshots/04-workspace-empty.png)

### 3. Live `.docx` Brief Slide-Over Panel
Draggable right-hand document view showing confirmed items, verbatim client quotes, archetype selector, and readiness breakdown.

![Live Brief Slide-Over Panel](./docs/screenshots/05-workspace-brief-slideover.png)

### 4. Clarify Tab & Clarity Link Publisher
Review and customize prioritized questions (`option_pills`, `binary_toggle`, `date_picker`, `text`) before publishing a 7-day Clarity Link.

![Clarify Tab in Workspace](./docs/screenshots/06-workspace-clarify-tab.png)

### 5. Zero-Login 3-Language Client Clarity Link (`/c/[token]`)
Mobile-friendly client sign-off form with `EN / தமிழ் / हिन्दी` language switching, progress tracking, and **"Leave to freelancer's discretion"** delegation.

![Client Clarity Link Form](./docs/screenshots/09-client-clarity-link.png)

### 6. Locked Baseline & Inline Scope Creep Guard
Once locked, pasting new client messages triggers automatic out-of-scope detection, exclusion matching, and a 3-option Change-Order reply card.

![Locked Baseline Scope Creep Guard](./docs/screenshots/08-workspace-locked-scopeguard.png)

---

## 🎯 Use Case Walkthrough

**Scenario:** *A client sends a short WhatsApp voice note or message: "Build a modern online bakery store, launch 2026-12-15, photos ready 2026-12-20."*

1. **Intake & Audit:** The freelancer pastes or dictates the message in `/workspace/[projectId]`. BriefReady classifies it as `ECOMMERCE`, extracts `"modern"` as `UNCLEAR`, flags the `TEMPORAL_PARADOX` (`2026-12-20` photo handoff after `2026-12-15` launch), and synthesizes missing `ECOMMERCE` requirements (*Payment Gateway*, *Catalog Ownership*, *Shipping & Tax Rules*).
2. **Clarify & Delegate:** The freelancer opens the **Clarify** tab, publishes a 7-day **Clarity Link**, and sends it to the client. The client opens `/c/[token]` in English, Tamil, or Hindi, resolves the date paradox, picks Stripe, and clicks **"Leave to freelancer's discretion"** on shipping/tax rules.
3. **Live Sync & Lock:** Within 5 seconds, the workspace updates with a `clarity_sync` system message and `[Client Delegated]` provenance. The freelancer adds `"Automated tax API"` to Explicit Exclusions and clicks **Lock Baseline**.
4. **Scope Creep Defense:** Two weeks later, the client messages: *"Please also include automated tax calculation in checkout."* BriefReady flags it `OUT_OF_SCOPE` against the locked exclusion and drafts a polite 3-option reply (*Phase 2*, *Scope Swap*, or *Paid Change Order*).
5. **Export:** At any stage, clicking **Download `.docx`** generates a clean Word contract ready for client records.

---

## 🔀 End-to-End Flowchart

```mermaid
flowchart TD
    A["Client Input (Paste / Sarvam STT Voice / PDF-Image OCR)"] --> B["LLM Audit + 3-Tier Quote Verifier"]
    B --> C["Project-Type Rubric & Collision Linter"]
    C --> D{"Any Unclear, Missing, or Collision?"}
    D -- "Yes" --> E["Publish 3-Language Clarity Link (/c/token)"]
    E --> F["Client Answers or Clicks Leave to Discretion"]
    F --> G["5s Live Sync Patches Single Project Brief (v2+)"]
    G --> D
    D -- "No / Waived" --> H["Lock Baseline Snapshot"]
    H --> I["New Client Message in Chat"]
    I --> J{"Scope Creep Guard"}
    J -- "Conversational Filler" --> K["Ignored Cleanly"]
    J -- "In Scope" --> L["Confirmed Against Baseline"]
    J -- "Grey Area / Out of Scope" --> M["3-Option Change-Order Reply Card"]
    M -- "Apply Change Order" --> N["Append to Brief & Increment Version"]
    H --> O["Export Formatted Word (.docx)"]
    N --> O
```

---

## 🏗️ Architecture

BriefReady separates the **Single Source of Truth (`brief_data` JSONB)** from on-demand `.docx` generation so every chat turn, inline edit, and Clarity Link sync remains fast, atomic, and versioned.

```text
briefReady/
├── frontend/                         # Next.js 15 App Router UI
│   └── src/
│       ├── app/
│       │   ├── page.tsx              # Overview + 3D Scope Atlas
│       │   ├── workspace/[projectId] # Minimalist chat + slide-over brief workspace
│       │   ├── c/[token]/            # Zero-login 3-language Client Clarity Link
│       │   └── api/                  # Speech STT proxy & local dev routes
│       ├── components/
│       │   ├── claude-workspace/     # ProjectSidebar, ChatCanvas, BriefSlideOverPanel, BriefDocxView, ClarifyEditorTab
│       │   ├── clarity/              # ClarityQuestionCard (with Delegation), ReceiptSummary
│       │   ├── guard/                # ScopeDiffCard, ChangeOrderReplyCard
│       │   ├── intake/               # VoiceInputButton, AttachmentUploader, LanguageSelector
│       │   └── landing/              # 3D Scope Atlas & Overview sections
│       └── lib/apiClient.ts          # Typed API client & project adapters
└── backend/                          # Express 5 + TypeScript API
    └── src/
        ├── routes/                   # /api/projects, /api/clarity, /api/speech, /api/attachments
        ├── controllers/              # Request validation, session ownership, SSE & REST handlers
        ├── services/
        │   ├── auditStream.service.ts        # English-pivot extraction & archetype detection
        │   ├── substringVerifier.ts          # Exact / normalized / paraphrased quote verifier
        │   ├── readinessAndLinter.ts         # 6-dim + archetype rubric, paradox & Done linter
        │   ├── continuousChat.service.ts     # Draft patching + locked Scope Creep Guard
        │   ├── scopeGuard.service.ts         # Filler filter, exclusion matcher, 3-option replies
        │   ├── clarityLink.service.ts        # 3-language translation & vagueness re-check
        │   ├── docxExport.service.ts         # Dynamic Word (.docx) compiler
        │   └── project.repository.ts         # PostgreSQL JSONB + local file fallback repository
        └── schemas/                  # Zod 4 contracts (audit, project, clarity)
```

### Core PostgreSQL Tables
- **`projects`:** Stores `id`, `title`, `status` (`draft` | `locked`), `version`, `brief_data` (JSONB), and `locked_snapshot` (JSONB).
- **`chats`:** Unlimited conversation threads scoped to a single `project_id`.
- **`messages`:** Full chat history with `source_type` (`paste`, `dictate`, `ocr`, `instruction`, `clarity_sync`) and `artifact_meta` (changed item IDs, Scope Guard verdicts).
- **`clarity_links`:** Cryptographic `token`, 3-language translations (`en`, `ta`, `hi`), client answers (`delegatedToFreelancer` supported), and read-only signed receipt.

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, SWR, Lucide Icons, Three.js / `@react-three/fiber` / `@react-three/drei` |
| **Backend** | Node.js, Express 5, TypeScript, Zod 4, `docx`, `pdf-parse`, `mammoth`, `multer`, `express-rate-limit` |
| **Database** | PostgreSQL (`pg` + JSONB) with automatic local JSON repository fallback for zero-setup dev |
| **AI & Multimodal** | Adaption / Gemini structured JSON extraction & 3-language translation, Sarvam AI Speech-to-Text (`saaras:v3`) |
| **Testing** | Vitest, Supertest |

---

## 🧩 Technical Implementation Plan

1. **Single-Brief Multi-Chat State (`projects` + `chats` + `messages`):** Every chat thread reads and patches the same `projects.brief_data` JSONB document with optimistic `expectedVersion` concurrency control, incrementing `v1 -> v2 -> v3` on every verified mutation.
2. **Deterministic Guardrail Layer:** LLM outputs pass through `substringVerifier.ts` (3-tier quote anchor verification) and `readinessAndLinter.ts` (universal + `ARCHETYPE_MANDATORY_DIMENSIONS`, `TEMPORAL_PARADOX`, `UNVERIFIABLE_DONE`, and readiness penalty math).
3. **3-Language Clarity Link & Delegation:** `clarityTranslation.service.ts` pre-translates questions and pills into `en`, `ta`, and `hi`. On `/c/[token]`, clients can answer directly or toggle `delegatedToFreelancer`, upgrading the item to `CLIENT_DELEGATED` with full provenance logging.
4. **Post-Lock Scope Creep Guard:** Once `status === 'locked'`, `continuousChat.service.ts` routes new messages through `scopeGuard.service.ts`, ignoring conversational greetings and checking substantive clauses against `lockedSnapshot` and `explicitExclusions`.
5. **On-Demand `.docx` Compilation:** `GET /api/projects/:projectId/export/docx` compiles `brief_data` into a clean Word document via `docxExport.service.ts` without storing binary blobs per turn.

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
- **Backend:** `cd backend; npm run typecheck; npm test; npm run build`
- **Frontend:** `cd frontend; npx tsc --noEmit; npm test; npm run build`

---

## 📚 Detailed Documentation

- **Backend Reference:** [BACKEND_DOCUMENTATION.md](./BACKEND_DOCUMENTATION.md)
- **Frontend Reference:** [FRONTEND_DOCUMENTATION.md](./FRONTEND_DOCUMENTATION.md)
