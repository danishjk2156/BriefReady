<div align="center">

# BriefReady

### The Zero-Fabrication Scoping Firewall & Live `.docx` Brief Workspace

*Turn messy client messages, voice notes, and reference screenshots into evidence-backed project baselines — and defend agreed scope automatically.*

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-222222?style=flat-square&logo=express)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-JSONB-4169E1?style=flat-square&logo=postgresql)](https://www.postgresql.org/)

**Live App:** [briefready-eosin.vercel.app](https://briefready-eosin.vercel.app) · **API:** [briefready-api-pearl.vercel.app](https://briefready-api-pearl.vercel.app) · **Repo:** [github.com/danishjk2156/BriefReady](https://github.com/danishjk2156/BriefReady)

[The Problem](#-the-problem) · [The Solution](#-the-solution) · [USP & UVP](#-unique-selling-point--value-proposition) · [Use Case](#-use-case-walkthrough) · [Flowchart](#-end-to-end-flowchart) · [Architecture & Decisions](#-architecture--key-technical-decisions) · [APIs, AI & Stack](#-apis-ai-models-libraries--external-services) · [Testing Evidence](#-evidence-of-testing--qa-improvements) · [Team & Integrity](#-team-contributions--submission-integrity) · [Screenshots](#-ui-screenshots) · [Quick Start](#-quick-start)

</div>

---

## 🔗 Round 2 Submission Links

| Artifact | Link |
| :--- | :--- |
| **Deployed Web App (Frontend)** | https://briefready-eosin.vercel.app |
| **Deployed Backend API** | https://briefready-api-pearl.vercel.app |
| **Source Code Repository** | https://github.com/danishjk2156/BriefReady |
| **Detailed Backend Docs** | [BACKEND_DOCUMENTATION.md](./BACKEND_DOCUMENTATION.md) |
| **Detailed Frontend Docs** | [FRONTEND_DOCUMENTATION.md](./FRONTEND_DOCUMENTATION.md) |

---

## ⚠️ The Problem

Freelancers and small teams often receive project requests by chat or email that leave out pages, features, content ownership, deadlines, or definition of done. For example, *"Build a modern website quickly"* does not specify how many pages are needed, what the site must do, who provides content, or what *"quickly"* means.

1. **Fragmented, Multilingual Intake:** Requirements arrive across WhatsApp messages, forwarded stakeholder emails, Tamil/Hindi/English voice notes, PDFs, and UI screenshots.
2. **AI Hallucination as "Agreement":** Generic LLM summarizers silently invent unstated deadlines, page counts, or revision limits (`"5 pages, 2 rounds"`) as if the client committed to them.
3. **Hidden Archetype Gaps:** A client asking for *"an online store"* rarely remembers payment gateways, SKU upload ownership, or shipping/tax rules until mid-project.
4. **Post-Approval Scope Creep:** Without a locked baseline and explicit exclusions, mid-project asks (*"Quick question — since you're building login, Google SSO is included too, right?"*) turn into unpaid rework.

---

## ✅ The Solution

**BriefReady** enforces a **Zero-Fabrication Scoping Firewall** inside a **Single-Brief, Multi-Chat Studio**:

- **Evidence-Anchored Extraction:** Every `CONFIRMED` requirement must trace to an exact, verified client quote (`exact`, `normalized`, or `paraphrased` offset). Vague, hedged, or unstated details are downgraded to `UNCLEAR` or `MISSING` (`To be confirmed`).
- **Smart Chat Intent Router:** Separates casual greetings & brief Q&A (`chat_qa`, zero mutation) from requirement intake/edits (`brief_update`) and locked change requests (`scope_guard`) — catching polite scope-creep assumptions phrased as questions.
- **Deterministic Contradiction & Risk Linter:** Flags `TEMPORAL_PARADOX` (e.g., photo handoff after launch), `SCOPE_CONTRADICTION` (conflicting stakeholder emails), and `UNVERIFIABLE_DONE` (missing pass/fail criteria), with **zero penalty** for unrequested `TECHNICAL` specs.
- **Zero-Login 3-Language Clarity Link (`/c/[token]`):** Publishes open questions to clients in **English, தமிழ் (Tamil), and हिन्दी (Hindi)** with quick-tap pills, vagueness re-checks, and **"Leave to freelancer's discretion"** delegation (`CLIENT_DELEGATED`), syncing live back to the workspace in 5 seconds.
- **Locked Baseline & Scope Creep Guard:** Locking snapshots `brief_data` and evaluates post-lock requests clause-by-clause (`IN_SCOPE`, `GREY_AREA`, `OUT_OF_SCOPE`) with dual-quote proof and a 3-option Change-Order reply.
- **Live Editorial Brief + Real `.docx` Export:** All project chat threads read and patch **one canonical `brief_data` JSONB** rendered in a Claude Docs-style editorial panel and compiled on demand into a real Microsoft Word `.docx`.

---

## 💎 Unique Selling Point & Value Proposition

### Unique Selling Point (USP)
> **BriefReady is the only AI scoping workspace that refuses to guess.**  
> Rather than hallucinating a complete-looking summary, BriefReady pairs LLM extraction with **deterministic quote verification**, **reference-intent isolation** (extracting visual style cues from screenshots without promoting unseen features), and a **zero-login 3-language Client Clarity Link** that locks scope with cryptographic provenance.

### Unique Value Proposition (UVP)

| Who It's For | Core Value Delivered |
| :--- | :--- |
| **Freelancers & Small Studios** | Turn fragmented chat messages, voice notes, and screenshots into an editable, client-signed `.docx` baseline in minutes — with zero silent assumptions. |
| **Agencies & Product Leads** | Catch stakeholder contradictions, date paradoxes, and missing archetype requirements *before* quoting, and defend margins with dual-quote **Scope Creep Guard** replies. |
| **Clients (Non-Technical)** | Review and confirm open scope decisions in under 2 minutes on mobile in **English, Tamil, or Hindi** — with no login and a 1-click **"Leave to freelancer's discretion"** option. |

---

## 🎯 Use Case Walkthrough

**Scenario:** *A bakery founder sends: "We need a modern, sleek online bakery store for Crumb & Co., 12 product pages, fast checkout. Launch Dec 20, 2026; photographer sends photos Dec 28, 2026."*

1. **Zero-Fabrication Audit (`v1`):** BriefReady classifies the project as `ECOMMERCE`, anchors `"12 product pages"` and `"Dec 20, 2026"` to verbatim quotes, flags `"modern, sleek"` as `UNCLEAR`, triggers a `CRITICAL` **`TEMPORAL_PARADOX`** (Dec 28 photos > Dec 20 launch), and synthesizes missing e-commerce gaps (*Payment Gateway*, *Catalog Ownership*, *Shipping & Tax Rules*).
2. **Multi-Chat Follow-Up & Screenshot Reference (`v2` → `v3`):** In a second chat thread (*WhatsApp Follow-ups*), the freelancer pastes *"Photographer moved handoff to Dec 12; using Stripe; client uploads 12 SKUs"* and pastes (`Ctrl+V`) a design reference screenshot. BriefReady updates open items **in place** (no duplicates), clears the paradox, compresses the image client-side (`1280px` JPEG), extracts `[Visual Style Summary]`, and records it under `Design style` tagged `[Screenshot Reference]` without adding unseen UI widgets.
3. **3-Language Client Clarity Link (`/c/[token]`):** Remaining open questions are published to a 7-day Clarity Link. The client opens it on mobile in **English, தமிழ், or हिन्दी**, picks options, delegates visual polish (`CLIENT_DELEGATED`), and signs off with Name + Role. The workspace auto-syncs within 5 seconds.
4. **Lock Baseline & Defend Scope (`v4` → `v5`):** The freelancer adds `"Automated GST/tax calculation API"` to **Explicit Exclusions** and clicks **Lock Baseline**. Weeks later, when the client asks *"Please also add automated GST/tax calculation at checkout"*, **Scope Creep Guard** flags it `OUT_OF_SCOPE` against the locked exclusion and drafts a 3-option Change-Order reply (*Phase 2*, *Scope Swap*, or *Paid Change Order*).
5. **Export `.docx`:** Clicking **Download `.docx`** streams a formatted Word contract containing Confirmed Scope, `[Client Delegated]` provenance, Definition of Done, Explicit Exclusions, and the signed Client Receipt.

---

## 🔀 End-to-End Flowchart

```mermaid
flowchart TD
    A["Multimodal Input (Paste / Sarvam Voice / PDF-DOCX / Compressed Screenshot)"] --> B{"Smart Intent Router"}
    B -- "chat_qa (Greeting / Brief Q&A)" --> B1["Answer from Brief Context (Zero Mutation)"]
    B -- "brief_update (Draft)" --> C["LLM Audit / Patch + 3-Tier Quote Verifier"]
    C --> D["Conditional Archetype Rubric, Dedup & Collision Linter"]
    D --> E{"Open Gaps or CRITICAL Collisions?"}
    E -- "Yes" --> F["Publish 3-Language Clarity Link (/c/token)"]
    F --> G["Client Answers or Delegates (EN / தமிழ் / हिन्दी)"]
    G --> H["5s SWR Sync Patches Canonical Brief (v2+)"]
    H --> E
    E -- "Resolved / Waived" --> I["Lock Baseline Snapshot"]
    I --> J["New Client Message or Polite Assumption"]
    B -- "scope_guard (Locked)" --> K{"Scope Creep Guard"}
    J --> K
    K -- "Pure Filler" --> L["Conversational Reply (No False Alert)"]
    K -- "In Scope" --> M["Verified Against Locked Baseline"]
    K -- "Grey Area / Out of Scope" --> N["Dual-Quote Proof + 3-Option Change-Order Card"]
    N -- "Apply Change Order" --> O["Append to Brief & Increment Version"]
    I --> P["Export Real Binary Word (.docx)"]
    O --> P
```

---

## 🏗️ Architecture & Key Technical Decisions

```text
briefReady/
├── frontend/                              # Next.js 15 App Router + React 19 (5 pages)
│   ├── next.config.ts                     # Same-origin /api/:path* proxy rewrites (BACKEND_URL)
│   └── src/
│       ├── app/
│       │   ├── page.tsx                   # Editorial Landing & Scope Guard showcase (/)
│       │   ├── workflow-3d/page.tsx       # Interactive 3D Scope Atlas walkthrough (/workflow-3d)
│       │   ├── workspace/page.tsx         # Workspace portfolio overview (/workspace)
│       │   ├── workspace/[projectId]/     # Grok-style Chat + Claude Docs Brief Studio
│       │   └── c/[token]/page.tsx         # Zero-login 3-language Client Clarity Link
│       ├── components/
│       │   ├── claude-workspace/          # WorkspaceHeader, ProjectSidebar, ChatCanvas, BriefSlideOverPanel, BriefDocxView, ClarifyEditorTab
│       │   ├── atlas/                     # Three.js 3D Scope Atlas (LazyAtlas, AtlasCanvas, CameraRig)
│       │   ├── clarity/                   # ClarityQuestionCard, ReceiptSummary, ExpiredLinkView
│       │   ├── guard/                     # ScopeDiffCard, ChangeOrderReplyCard
│       │   └── intake/                    # VoiceInputButton, AttachmentUploader, LanguageSelector
│       └── lib/
│           ├── apiClient.ts               # First-party /api client + X-BriefReady-Session fallback
│           └── compressImage.ts           # Client-side canvas resize (1280px JPEG) before OCR
└── backend/                               # Express 5 + TypeScript API (Vercel serverless ready)
    └── src/
        ├── routes/                        # /api/projects, /api/clarity, /api/speech, /api/attachments, /api/briefs
        ├── middleware/
        │   ├── session.ts                 # Signed br_session cookie + X-BriefReady-Session header fallback
        │   └── securityGuard.ts           # 8k/2k char caps, sliding-window rate limits, Turnstile guard
        └── services/
            ├── adaptionClient.ts          # Adaption Responses API, selective retry, Vision OCR + visualStyleSummary
            ├── attachment.service.ts      # PDF / DOCX / TXT / Vision OCR with graceful unverified fallback
            ├── auditStream.service.ts     # English-pivot extraction, referenceIntent & contradiction rules
            ├── substringVerifier.ts       # Unicode NFC exact / normalized / paraphrased quote verifier
            ├── readinessAndLinter.ts      # Universal + conditional rubric, TEMPORAL_PARADOX, SCOPE_CONTRADICTION, cascade dedup
            ├── continuousChat.service.ts  # Intent Router + initial_audit / draft_patch / scope_guard + pivot guards
            ├── scopeGuard.service.ts      # Filler filter, exclusion matcher, 3-option Change-Order replies
            ├── clarityLink.service.ts     # 3-language translation, vagueness re-check & formatted brief synthesis
            ├── docxExport.service.ts      # Real binary Word (.docx) compiler
            └── project.repository.ts      # PostgreSQL JSONB + local JSON file fallback repository
```

### Main Technical Decisions & Why We Made Them

1. **Single Canonical `brief_data` JSONB + Optimistic Concurrency (`expectedVersion`):** Rather than deriving state from chat history on every render, every project owns one `brief_data` JSONB document with `chats` and `messages` referencing it. Inline edits, chat patches, and Clarity Link submissions enforce `expectedVersion` (`409 VERSION_CONFLICT`), preventing race conditions.
2. **Deterministic Verification Layer After Every LLM Call:** LLMs are never trusted as the final authority. Outputs pass through `substringVerifier.ts` (Unicode NFC exact/normalized/paraphrased quote matching), `readinessAndLinter.ts` (temporal paradox, scope contradiction, and readiness math), and post-LLM `resolve_item_ids` guards (blocking placeholder or ungrounded promotions during pivots).
3. **Smart Intent Router (`chat_qa` vs `brief_update` vs `scope_guard`):** Prevents greetings and read-only questions from mutating the brief, while detecting polite locked-scope assumptions (`"Quick question — I assume Google SSO is included, right?"`) so Scope Creep Guard triggers reliably.
4. **First-Party `/api` Proxy + Signed `X-BriefReady-Session` Fallback:** Cross-origin cookies are blocked by iOS Safari ITP and WhatsApp in-app WebViews. Routing `/api/*` through `next.config.ts` rewrites keeps cookies first-party, and `session.ts` + `apiClient.ts` pair HMAC-SHA256 cookies with an `X-BriefReady-Session` header stored in `localStorage`.
5. **Client-Side Image Compression + Graceful Vision Fallback:** Pasted screenshots are resized client-side on `<canvas>` (`1280px`, JPEG `0.8`) before upload to prevent `413` payload errors and speed up OCR; if upstream Vision OCR is unavailable, `attachment.service.ts` degrades to `visionStatus: 'unverified'` so chat never blocks.
6. **On-Demand `.docx` Compilation:** `GET /api/projects/:projectId/export/docx` compiles `brief_data` into a Word document dynamically via `docx` instead of storing binary blobs per version.

---

## 🛠️ APIs, AI Models, Libraries & External Services

| Category | Component / Service | Purpose |
| :--- | :--- | :--- |
| **LLM (Text & Structured JSON)** | **Adaption Labs Responses API** (`deepseek-v4-flash`) | Initial scoping audit, Intent Router fallback, Mode B `draft_patch`, Scope Guard analysis, and 3-language Clarity translations (`en` / `ta` / `hi`). |
| **Vision OCR & Style Extraction** | **Adaption Labs Responses API** (`gemma-4-31b-it`) | Transcribes screenshot text (`[Extracted Text]`), visual style cues (`[Visual Style Summary]`), and visible UI components (`[Observed UI & Actions]`). |
| **Speech-to-Text (Multilingual)** | **Sarvam AI** (`saaras:v4`) | Converts client/freelancer voice dictation (`<= 60s`) across `en-IN`, `ta-IN`, and `hi-IN`. |
| **Frontend Framework & UI** | Next.js 15, React 19, TypeScript 5, Tailwind CSS, SWR, Lucide Icons | App Router UI, optimistic chat updates, 5s SWR Clarity Link live sync, and theme tokens. |
| **3D Visualization** | Three.js, `@react-three/fiber`, `@react-three/drei` | Interactive **3D Scope Atlas** (`/workflow-3d` and slide-over tab) showing confirmed items, open gaps, and collisions. |
| **Backend & Document Parsing** | Express 5, Zod 4, `docx`, `pdf-parse`, `mammoth`, `multer`, `express-rate-limit` | REST/SSE APIs, schema validation, binary `.docx` generation, PDF/DOCX extraction, and sliding-window rate limits. |
| **Database & Hosting** | PostgreSQL (`pg` + JSONB), Vercel (`briefready` & `briefready-api`) | Relational + JSONB persistence (with local JSON repository fallback) and serverless deployment. |
| **Testing** | Vitest, Supertest, Playwright | Automated unit/integration tests and end-to-end headless browser QA. |

---

## 🧪 Evidence of Testing & QA Improvements

### Automated Test Suites (100% Passing)
- **Backend (`cd backend; npm run typecheck && npm test && npm run build`):** **`12` test files, `36` tests passing** covering rate limits, Sarvam STT, attachment OCR fallback, Guardrails v2, multi-chat patching, `.docx` binary export, Smart Intent Router, conditional `PORTFOLIO_BROCHURE` rules, reference-intent routing, and adversarial fixes.
- **Frontend (`cd frontend; npx tsc --noEmit && npm test && npm run build`):** **`22` test files, `113` tests passing** covering Readiness v2 math, quote verification, 3D Scope Atlas layout/camera/navigation, workspace metrics, and API lifecycle.

### Live End-to-End & Adversarial Browser QA (18-Test Playwright Suite)
We ran an 18-test manual + Playwright E2E and adversarial QA suite against the running frontend and backend (`Crumb & Co.` e-commerce workflow, 3-language incognito Clarity Link, `.docx` export, `PORTFOLIO_BROCHURE`, `403` session isolation, `>8000` char security guard, non-software coffee festival, Tanglish code-mixing, prompt injection, and nonsense input). Key bugs caught and fixed during testing:
1. **Mid-Project Pivot Guard (Test 15):** Blocked LLM `resolve_item_ids` from falsely promoting untouched `Budget`/`Timeline`/`Content ownership` items during a store-to-menu pivot and pruned obsolete e-commerce items.
2. **Polite Scope-Creep Routing (Test 17):** Updated `classifyMessageIntent` so locked-project questions like *"Quick question — I assume Google SSO is included, right?"* route to `scope_guard` instead of `chat_qa`.
3. **Multi-Stakeholder Contradiction Detection (Test 14):** Added `SCOPE_CONTRADICTION` (`CRITICAL`) detection and `llmCollisionSchema` defaults so conflicting stakeholder asks flag a critical collision.
4. **In-Place Confirmed Item Edits (Test 12):** Passed `confirmedItems` into Mode B `draft_patch` so explicit reductions (*"drop iOS support, Android only"*) update deliverables and record exclusions cleanly.
5. **iOS WebKit Sessions & UI Polish:** Added `X-BriefReady-Session` header fallback, client-side `<canvas>` screenshot compression, formatted Markdown in `ChatCanvas`, and `icon.svg`/`favicon.ico` (zero console 404s, zero broken images on `/`).

---

## 👥 Team Contributions & Submission Integrity

### Team Member Contributions

| Team Member | Role & Focus | Key Contributions |
| :--- | :--- | :--- |
| **Muhammad Danish** | Backend Architecture, AI Pipeline & Full-Stack Integration | Built the Express 5 + TypeScript backend (Phases 1–4, 3-language Clarity Link, PostgreSQL/Supabase JSONB + File fallback, Vercel serverless deployment, `X-BriefReady-Session` iOS WebKit header fallback), Smart Chat Intent Router, Grok-style workspace + Claude Docs Brief panel, Vision OCR resilience & client-side image compression, adversarial QA fixes (`SCOPE_CONTRADICTION`, `resolve_item_ids`/pivot guards), 18-test Playwright E2E verification, and documentation. |
| **Sayeedur Rahman** | Design System, 3D Scope Atlas & Editorial UI | Designed and built the Ember editorial typography & UI system, asymmetrical Hero landing page, scroll-scrubbed Cinematic Scope Flow, interactive Three.js **3D Scope Atlas**, Editorial Project Studio workspace, PostgreSQL serverless auto-bootstrap, and workspace precision/conditional firewall refinements. |
| **Mubashir Raza** | Multimodal Reference Routing & Brief Synthesis | Implemented generalized `referenceIntent` classification (`design_visual`, `specific_feature_or_action`, `layout_or_structure`, `content_or_tone`, `open_ended_etc`, `vague_reference`), 3-block Vision OCR (`[Extracted Text]`, `[Visual Style Summary]`, `[Observed UI & Actions]`), `Formatted Brief` synthesis, Clarity closure handling, and `phase13_reference_routing` tests. |
| **Mohammed Nafir** | Frontend MVP, Design System & Multimodal Intake | Built the Next.js 15 BriefReady frontend foundation, component design system, isolated `apiClient`, ChatGPT/Claude-style chat + live document pane layout, `EN / தமிழ் / हिन्दी` voice intake wiring, and baseline/provenance views. |

### Submission Integrity Disclosure
In accordance with the event's **Submission Integrity** guidelines, we disclose all external services, open-source libraries, and AI assistance used:
- **External APIs & Models:** Adaption Labs Responses API (`deepseek-v4-flash` for text/JSON extraction and `gemma-4-31b-it` for Vision OCR), Sarvam AI (`saaras:v4` for multilingual speech-to-text), and Vercel / PostgreSQL for hosting and persistence.
- **Open-Source Frameworks & Libraries:** Next.js, React, Express, TypeScript, Tailwind CSS, Zod, `docx`, `pdf-parse`, `mammoth`, `multer`, `pg`, Three.js / `@react-three/fiber`, SWR, Lucide Icons, Vitest, Supertest, and Playwright.
- **AI Coding Assistance:** AI coding assistants were used during the build window to accelerate boilerplate, refactoring, test generation, and QA verification; all architecture, deterministic guardrails, and product decisions were reviewed, tested, and verified by the team.

---

## 🖼️ UI Screenshots

### 1. Editorial Landing & Overview (`/`)
![BriefReady Landing and Overview](./docs/screenshots/01-landing.png)

### 2. Grok-Inspired Minimalist Workspace (`/workspace/[projectId]`)
![Minimalist Workspace Empty State](./docs/screenshots/04-workspace-empty.png)

### 3. Claude Docs Editorial Brief Panel
![Live Brief Slide-Over Panel](./docs/screenshots/05-workspace-brief-slideover.png)

### 4. Questions Studio & Clarity Link Publisher
![Clarify Tab in Workspace](./docs/screenshots/06-workspace-clarify-tab.png)

### 5. Interactive 3D Scope Atlas (`/workflow-3d` & Slide-Over Tab)
![3D Scope Atlas Tab](./docs/screenshots/07-workspace-3d-atlas-tab.png)

### 6. Zero-Login 3-Language Client Clarity Link (`/c/[token]`)
![Client Clarity Link Form](./docs/screenshots/09-client-clarity-link.png)

### 7. Locked Baseline & Inline Scope Creep Guard
![Locked Baseline Scope Creep Guard](./docs/screenshots/08-workspace-locked-scopeguard.png)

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
- **Backend:** `cd backend; npm run typecheck; npm test; npm run build` (`12` test files, `36` tests passing)
- **Frontend:** `cd frontend; npx tsc --noEmit; npm test; npm run build` (`22` test files, `113` tests passing)
