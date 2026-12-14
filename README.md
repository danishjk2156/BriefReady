<div align="center">

# BriefReady

### Zero-Fabrication AI Scoping & Client Sign-Off Workspace for Freelancers

*Drop messy client WhatsApp threads, voice notes, URLs, and screenshots — get a quote-verified `.docx` scope baseline, a 3-language zero-login Client Clarity Link, and automatic Scope Creep Defense.*

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-222222?style=flat-square&logo=express)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_17-3ECF8E?style=flat-square&logo=supabase)](https://supabase.com/)

**Live App:** [briefready-eosin.vercel.app](https://briefready-eosin.vercel.app) · **Backend API:** [briefready-api-pearl.vercel.app](https://briefready-api-pearl.vercel.app) · **Source Repo:** [github.com/danishjk2156/BriefReady](https://github.com/danishjk2156/BriefReady)

[Problem & Use Case](#1-the-problem--use-case) · [Solution & Flowchart](#2-the-solution--workflow-flowchart) · [Architecture & Tech Stack](#3-architecture--tech-stack) · [Onboarding Experience](#4-guided-onboarding--live-simulator) · [Go-To-Market](#5-go-to-market-strategy) · [Judge Test Prompts](#6-judge-test-prompts--how-to-interact) · [Setup & Testing](#7-local-setup-repo--testing)

</div>

---

## 1. The Problem & Use Case

### The Real-World Freelancer Use Case
Every freelance project starts in chaos: a client forwards a 20-message WhatsApp thread, sends a voice note in Tanglish or Hinglish, drops a link (*"make it look like Stripe"*), and attaches a screenshot—followed by *"launch next Friday, budget is flexible."*

### Why Generic AI Tools (like ChatGPT) Make It Worse
When you paste messy client messages into a normal AI chatbot and ask for a project brief:
1. **Silent Fabrication:** The AI fills in missing details (*"5 pages, React + Tailwind, 2 rounds of revisions"*) as if the client actually agreed to them.
2. **Hidden Contradictions:** It misses impossible traps (e.g., *"Launch Dec 20"* when *"Photographer sends product photos Dec 28"*).
3. **Zero Client Sign-Off:** You still have to chase the client over WhatsApp to confirm gaps.
4. **No Post-Lock Defense:** Two weeks later, when the client says *"Quick question — loyalty rewards are included, right?"*, you have no proof-backed baseline or Change-Order workflow.

### BriefReady's Zero-Fabrication Firewall
BriefReady flips the model: **no requirement enters `Confirmed Scope` unless it is anchored to an exact client quote** (verified by a deterministic 3-tier Unicode substring verifier) **or formally signed off by the client via a Clarity Link**. Vague phrases (*"modern"*, *"ASAP"*), contradictory asks, and impossible dates stay quarantined in **Open Decisions** until resolved.

![BriefReady Three-Pane Workspace](./docs/screenshots/05-workspace-brief-slideover.png)

---

## 2. The Solution & Workflow Flowchart

BriefReady turns one-sided guesswork into a closed-loop **4-stage scoping firewall**:

```mermaid
flowchart LR
    A["1. Messy Intake<br/>WhatsApp, Voice, URL, Ctrl+V"] --> B["Semantic Intent Router<br/>chitchat / brief_qa / intake / edit / guard"]
    B --> C["2. Zero-Fabrication Audit<br/>Quote Verifier + Paradox Linter"]
    C --> D{"Open Gaps?"}
    D -- "Yes" --> E["3. Client Clarity Link (/c/token)<br/>Zero-login · EN / தமிழ் / हिन्दी"]
    E -- "Client Signs & Syncs (SSE)" --> F["Confirmed Scope + Readiness ≥ 80%"]
    D -- "No" --> F
    F --> G["4. Lock .docx Baseline<br/>Scope Creep Guard Armed"]
    G -- "New Client Ask" --> H["Out-of-Scope Diff + 3-Option<br/>Change-Order Reply & CO Link"]
```

### What Makes It Different
| Capability | Generic AI Chat | BriefReady |
| :--- | :--- | :--- |
| **Missing deadlines / pages** | Silently invents defaults | Quarantines in **Open Decisions** |
| **Date paradoxes (`Dec 28 > Dec 20`)** | Ignored | Flagged as `CRITICAL TEMPORAL_PARADOX` blocking lock |
| **Website links (`stripe.com`)** | Hallucinates features | SSRF-guarded Firecrawl + Vision scan; logs unconfirmed findings safely |
| **Client confirmation** | Copy-paste back into WhatsApp | Zero-login **Clarity Link** in **English, தமிழ், हिन्दी** with live sync |
| **Mid-project extra asks** | Overwrites chat context | **Scope Creep Guard** diffs against locked baseline + drafts Change Order |

---

## 3. Architecture & Tech Stack

```mermaid
flowchart TD
    FE["Next.js 15 + React 19 (Vercel)<br/>Three-Pane Studio · 3D Scope Atlas · Live Phone Simulator"]
    PROXY["/api/* Same-Origin Rewrite<br/>HMAC Cookies + X-BriefReady-Session / Auth Headers"]
    API["Express 5 + TypeScript API (Vercel)<br/>RBAC Middleware (owner / editor / viewer) · Rate Limit · Idempotency"]

    FE --> PROXY --> API

    API --> ROUTER["LLM-First Semantic Intent Router<br/>Tier 0 Fast-Path → Tier 1 LLM → Tier 2 Fallback"]
    API --> AUDIT["Audit, Patch & Quote Verifier<br/>Adaption API (deepseek-v4-flash)"]
    API --> VISION["Vision OCR & Objective URL Reader<br/>gemma-4-31b-it + Firecrawl v2 / cheerio"]
    API --> VOICE["Chunked Speech-to-Text<br/>Sarvam AI (saaras:v4 · en/ta/hi)"]
    API --> SSE["Real-Time SSE Hub & .docx Compiler<br/>Live Sync · Version Diffs · CO Addendums"]
    API --> DB[("Supabase PostgreSQL 17 (JSONB)<br/>Migrations 001–012 + Local JSON Fallback")]
```

### Tech Stack
| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, SWR, Lucide Icons, Three.js / `@react-three/fiber` |
| **Backend** | Node.js, Express 5, TypeScript, Zod 4, `cheerio`, `pdf-parse`, `mammoth`, `multer`, `express-rate-limit` |
| **AI, Vision & Voice** | Adaption Labs Responses API (`deepseek-v4-flash`, `gemma-4-31b-it` + fallback model), Firecrawl v2 (`/v2/scrape`, `/v2/search`) + `cheerio`/CSS fallback, Sarvam AI STT (`saaras:v4`) |
| **Auth, Sync & Docs** | `scrypt` + expiring revocable HMAC-SHA256 sessions (`auth_sessions`, `token_version`), RBAC (`owner` / `editor` / `viewer`), SSE (`sseHub.service.ts`), `docx` Word compiler |
| **Database & Hosting** | Supabase PostgreSQL 17 (`pg` + JSONB, migrations `001`–`012`) with local JSON fallback for offline dev, Vercel (`briefready` & `briefready-api`) |

---

## 4. Guided Onboarding & Live Simulator

BriefReady is designed so a first-time user—or hackathon judge—understands the entire two-party workflow in **60 seconds**:

1. **4-Tab Visual Story Modal (`WelcomeSetupModal`):**
   Opens once on a fresh workspace (`How BriefReady works`) comparing generic AI prompting against BriefReady's 4-step firewall (`1. Messy Intake`, `2. Zero-Fabrication Brief`, `3. Client Clarity Link`, `4. Lock & Scope Guard`), with a one-click default language selector (`EN · தமிழ் · हिन्दी`).
2. **6-Stop Anchored Spotlight Tour (`GuidedTourOverlay`):**
   Attaches an SVG spotlight directly to live UI controls with **What it is** + **Why it matters** cards:
   - *Stop 1:* **Evidence Intake Box** (runs the Crumb & Co. bakery demo)
   - *Stop 2:* **Verbatim Quote Proof** (highlights exact client quotes in `2. Confirmed Scope`)
   - *Stop 3:* **The Fabrication Firewall** (highlights quarantined vague phrases & `CRITICAL` Timeline Paradox)
   - *Stop 4:* **Zero-Login Client Clarity Link** (`Publish & Preview in Phone Simulator →`)
   - *Stop 5:* **3D Scope Atlas** (interactive Three.js scope & gap graph)
   - *Stop 6:* **Lock Baseline & Scope Creep Guard** (locks the `.docx` contract and tests an out-of-scope ask)
3. **Side-by-Side Client Phone Simulator (`ClientPhoneSimulator`):**
   Opens a live mobile frame (`/c/[token]`) right beside the Live Brief on the same screen—switch between `EN / தமிழ் / हिन्दी`, tap answers, sign off as the client, and watch the Freelancer brief update in real time.
4. **On-Demand `?` Explain Mode & Sidebar Checklist (`ExplainScreenOverlay`, `OnboardingChecklistWidget`):**
   Click `?` → **Explain this screen (X-Ray pins)** to overlay interactive `?` glossary pins over every control on screen, plus a compact sidebar-docked `Getting started · X/4` checklist.

---

## 5. Go-To-Market Strategy

1. **Beachhead Wedge (Multilingual Freelancers & Boutique Studios):**
   Target independent web/app freelancers and 2–10 person agencies—starting in high-volume WhatsApp-first markets (India & global remote studios) where English + regional language (`தமிழ்`, `हिन्दी`) client threads cause daily scope friction.
2. **Product-Led Viral Loop (Every Client Link Is Distribution):**
   Every **Clarity Link (`/c/[token]`)** and **Change-Order Link** is sent directly to a paying client with zero sign-up required. Clients experience clean, multi-language sign-off and ask their other vendors/agencies to use the same link—turning every scoped project into organic acquisition.
3. **Tiered Monetization:**
   - **Free Solo Tier:** Instant guest workspace, 60-second demo, quote-verified `.docx` export, and Clarity Links.
   - **Pro Freelancer (\$15/mo):** Unlimited locked baselines, Scope Creep Guard Change-Order links, Firecrawl reference scanning, and full version history.
   - **Studio / Agency (\$49/mo):** Multi-seat RBAC (`owner` / `editor` / `viewer`), shared team chat attribution, custom domain Clarity Links, and audit logs.

---

## 6. Judge Test Prompts & How to Interact

Open **[briefready-eosin.vercel.app](https://briefready-eosin.vercel.app)** → click **Open Workspace**.

### Option A: One-Click 60-Second Guided Tour
When the **How BriefReady works** modal opens, click **Start 60-Second Guided Tour** to watch all 6 stops, the live **Client Phone Simulator**, and **Scope Creep Guard** run end-to-end.

### Option B: Manual Test Prompts (Copy & Paste into Chat)

1. **Messy Intake + Paradox Detection (Empty Project):**
   > `We need a modern, sleek online bakery store built quickly for Crumb & Co. 12 product pages, Instagram gallery feed, and a fast checkout flow. Target launch: December 20, 2026. Our photographer will send all product photos and menu copy by December 28, 2026. Do not include automated GST/tax calculation. Make sure it converts really well and feels premium.`
   - *What happens:* Confirmed items cite verbatim quotes; `"modern, sleek"` and `"built quickly"` stay in **Open Decisions**; `Dec 28 > Dec 20` is flagged as a `CRITICAL` **Timeline Paradox**; `"Automated GST/tax calculation"` is logged under **4. Exclusions**.

2. **Website & Brand Reference Reading (SSRF-Safe Firecrawl + Vision):**
   > `Make a clean SaaS landing page inspired by https://stripe.com with pricing and FAQ.`
   - *What happens:* Inspects `stripe.com` safely, attaches a collapsible **URL Scan Chip** (`Scanned stripe.com · ...`), and keeps unconfirmed reference details out of Confirmed Scope until approved.

3. **Conversational Q&A vs. Clarity Drafting (Semantic Intent Router):**
   > `How are you?` *(replied to conversationally, brief untouched)*
   > `What's still missing from the brief?` *(read-only brief summary)*
   > `Generate a clarity link for the open blockers` *(stages clarifying questions)*

4. **Two-Party Client Sign-Off (`Preview as Client`):**
   Open **Questions** → **Publish Clarity Link** → click **Preview as Client** to open the **Phone Simulator** right beside your brief. Toggle **EN / தமிழ் / हिन्दी**, select answers (or *"Leave to freelancer's discretion"*), sign, and submit.

5. **Lock Baseline & Scope Creep Guard:**
   Click **Lock & Defend Scope** → confirm lock → paste into chat:
   > `Quick question — can we also add a loyalty rewards portal and automated GST tax calculation before launch?`
   - *What happens:* **Scope Creep Guard** flags `OUT_OF_SCOPE` against your locked exclusion and generates an editable 3-option Change-Order reply + **Create Change-Order Link**.

---

## 7. Local Setup, Repo & Testing

### Prerequisites & Local Run
- **Node.js `v20+`** and **`npm`**
- **`ADAPTION_API_KEY`** (required for LLM extraction & Vision OCR)
- *(Optional)* `SARVAM_API_KEY` (voice STT), `FIRECRAWL_API_KEY` (website scraping/search), and `DATABASE_URL` (PostgreSQL; automatically falls back to local JSON storage if unavailable)

```powershell
# 1. Backend (http://localhost:4000)
cd backend
npm install
copy .env.example .env
npm run dev

# 2. Frontend (http://localhost:3000)
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

### Repository Structure
```text
briefReady/
├── frontend/
│   ├── DESIGN_ONBOARDING.md                 # Onboarding tokens, geometry & motion spec
│   ├── next.config.ts                       # /api/:path* same-origin rewrites
│   └── src/
│       ├── app/                             # /, /workflow-3d, /workspace, /workspace/[projectId], /c/[token], /login, /register
│       ├── components/auth/                 # AuthProvider, AuthModal
│       ├── components/claude-workspace/     # ProjectSidebar, ChatCanvas, BriefSlideOverPanel, BriefDocxView, ClarifyEditorTab, CollaboratorsPopover, VersionDiffDrawer
│       ├── components/onboarding/           # WelcomeSetupModal, GuidedTourOverlay, ClientPhoneSimulator, ExplainScreenOverlay, OnboardingChecklistWidget
│       └── lib/                             # apiClient, onboardingState, preferences, compressImage, readiness
└── backend/
    ├── src/
    │   ├── db/migrations/                   # 001_init.sql .. 012_auth_hardening_rbac.sql
    │   ├── middleware/                      # auth.middleware (RBAC), session, idempotency, securityGuard, errorHandler
    │   ├── services/                        # intentRouter, continuousChat, adaptionClient, urlReader, clarityLink, docxExport, scopeGuard, sseHub, auth
    │   └── controllers/ & routes/           # /api/auth, /api/projects, /api/clarity, /api/attachments, /api/speech
    └── tests/                               # phase1..phase20 Vitest + Supertest suites
```

### Verification Commands
```powershell
# Backend (typecheck, Vitest + Supertest suites, build)
cd backend; npm run typecheck; npm test; npm run build

# Frontend (typecheck, 27 test files / 133 tests, Next.js production build)
cd frontend; npx tsc --noEmit; npm test; npm run build
```

---

## 8. Team, Integrity & License

| Team Member | Focus |
| :--- | :--- |
| **Muhammad Danish** | Backend Architecture, AI Pipeline, Semantic Intent Router, Auth/RBAC, Onboarding & Full-Stack Integration |
| **Sayeedur Rahman** | Ember Design System, 3D Scope Atlas, Editorial UI & Firewall Refinements |
| **Mubashir Raza** | Multimodal Reference Routing, Vision OCR 3-Block Extraction & Brief Synthesis |
| **Mohammed Nafir** | Frontend Foundation, Isolated `apiClient`, Multilingual Voice Intake & Provenance Views |

- **External APIs:** Adaption Labs Responses API (`deepseek-v4-flash`, `gemma-4-31b-it`), Firecrawl v2, Sarvam AI (`saaras:v4`), Supabase PostgreSQL, Vercel.
- **License:** Released under the **MIT License**.
