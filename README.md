<div align="center">

# BriefReady

### Zero-Fabrication AI Scoping & Client Sign-Off Workspace for Freelancers

*Drop messy client WhatsApp threads, voice notes, URLs, and screenshots — get a quote-verified `.docx` project baseline, a 3-language zero-login Client Clarity Link, and automatic Scope Creep Defense.*

[![Live App](https://img.shields.io/badge/Live-getbriefready.cv-B8422B?style=flat-square)](https://getbriefready.cv)
[![Tests](https://img.shields.io/badge/Tests-225_Passing-1F4E38?style=flat-square)](#8-testing-repo-structure--setup)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-222222?style=flat-square&logo=express)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_17-3ECF8E?style=flat-square&logo=supabase)](https://supabase.com/)

**Primary Live App:** [https://getbriefready.cv](https://getbriefready.cv) *(Vercel fallback: [briefready-eosin.vercel.app](https://briefready-eosin.vercel.app))*  
**Backend API:** [briefready-api-pearl.vercel.app](https://briefready-api-pearl.vercel.app) · **Repo:** [github.com/danishjk2156/BriefReady](https://github.com/danishjk2156/BriefReady)  
**Docs:** [BACKEND_DOCUMENTATION.md](./BACKEND_DOCUMENTATION.md) · [FRONTEND_DOCUMENTATION.md](./FRONTEND_DOCUMENTATION.md) · [DESIGN_ONBOARDING.md](./frontend/DESIGN_ONBOARDING.md)

[Problem & Use Case](#1-the-problem--use-case) · [Round 3 Improvements](#2-round-3-delivered-improvements) · [Solution & Flowchart](#3-the-solution--workflow-flowchart) · [Architecture & Security](#4-architecture-tech-stack--security-hardening) · [Onboarding & Gallery](#5-guided-onboarding--visual-walkthrough) · [Go-To-Market](#6-go-to-market-strategy) · [Judge Test Prompts](#7-judge-test-prompts--how-to-interact) · [Testing & Setup](#8-testing-repo-structure--setup)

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

---

## 2. Round 3 Delivered Improvements

All three Round 3 improvements have been implemented, deployed to `https://getbriefready.cv`, and verified end-to-end:

1. **Improvement 1 — Live Website URL Reading, SSRF Gate & Zero-Fabrication (`urlReader.service.ts`):**
   - Objective-driven URL & brand reference extraction using **Firecrawl v2** (`/v2/scrape` with screenshot → Vision + `/v2/search` unlinked brand lookup) and automatic **`cheerio`/CSS fallback**.
   - Strict SSRF gate blocking `localhost`, private IPv4/IPv6 ranges, non-HTTP schemes, and private `3xx` redirects, plus bare `www.` normalization, noise-path filtering, 24h `url_reference_cache`, and collapsible **URL Scan Chips** that never auto-promote unconfirmed scope.
2. **Improvement 2 — Version Snapshots, Diffs, Rollback & Signed Change-Order `.docx` Addendums (`brief_versions`, `change_orders`):**
   - Automatic `v1, v2...` brief snapshots, side-by-side visual diffing (`VersionDiffDrawer`), and `409`-guarded draft restore (blocked once locked).
   - Client-signed **Change-Order Links** (`CO-1` approve / decline) that emit live SSE updates and append **Section 6 Change-Order Addendums** to the exported `.docx`.
3. **Improvement 3 — Cross-Device Accounts, Guest Migration, RBAC & Real-Time SSE Sync (`/login`, `/register`, `/workspace/join/[token]`):**
   - Cross-device accounts with automatic guest-project migration, expiring/revocable `auth_sessions` + `token_version`, **`owner` / `editor` / `viewer` RBAC** (`project_collaborators`, `project_invites`), shared chat attribution (`senderName`), and real-time **SSE** (`sseHub.service.ts` + `/sync-cursor`).

---

## 3. The Solution & Workflow Flowchart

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

| Capability | Generic AI Chat | BriefReady |
| :--- | :--- | :--- |
| **Missing deadlines / pages** | Silently invents defaults | Quarantines in **Open Decisions** |
| **Date paradoxes (`Dec 28 > Dec 20`)** | Ignored | Flagged as `CRITICAL TEMPORAL_PARADOX` blocking lock |
| **Website links (`stripe.com`)** | Hallucinates features | SSRF-guarded Firecrawl + Vision scan; logs unconfirmed findings safely |
| **Client confirmation** | Copy-paste back into WhatsApp | Zero-login **Clarity Link** in **English, தமிழ், हिन्दी** with live sync |
| **Mid-project extra asks** | Overwrites chat context | **Scope Creep Guard** diffs against locked baseline + drafts Change Order |

---

## 4. Architecture, Tech Stack & Security Hardening

```mermaid
flowchart TD
    FE["Next.js 15 + React 19 (Vercel · getbriefready.cv)<br/>Three-Pane Studio · 3D Scope Atlas · Live Phone Simulator"]
    PROXY["/api/* Same-Origin Rewrite<br/>HMAC Cookies + X-BriefReady-Session / Auth Headers"]
    API["Express 5 + TypeScript API (Vercel)<br/>RBAC Middleware (owner / editor / viewer) · Rate Limit · Idempotency"]

    FE --> PROXY --> API

    API --> ROUTER["LLM-First Semantic Intent Router<br/>Tier 0 Fast-Path → Tier 1 LLM → Tier 2 Fallback"]
    API --> AUDIT["Audit, Patch & Quote Verifier<br/>Adaption API (deepseek-v4-flash)"]
    API --> VISION["Vision OCR & Objective URL Reader<br/>gemma-4-31b-it + Firecrawl v2 / cheerio"]
    API --> VOICE["Chunked Speech-to-Text<br/>Sarvam AI (saaras:v4 · en/ta/hi)"]
    API --> SSE["Real-Time SSE Hub & .docx Compiler<br/>Live Sync · Version Diffs · CO Addendums"]
    API --> DB[("Supabase PostgreSQL 17 (JSONB)<br/>Migrations 001–013 + Local JSON Fallback")]
```

### Tech Stack
| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router, 8 routes), React 19, TypeScript, Tailwind CSS, SWR, Lucide Icons, Three.js / `@react-three/fiber` |
| **Backend** | Node.js, Express 5, TypeScript, Zod 4, `cheerio`, `pdf-parse`, `mammoth`, `multer`, `express-rate-limit` |
| **AI, Vision & Voice** | Adaption Labs Responses API (`deepseek-v4-flash`, `gemma-4-31b-it` + fallback model), Firecrawl v2 (`/v2/scrape`, `/v2/search`) + `cheerio`/CSS fallback, Sarvam AI STT (`saaras:v4`) |
| **Auth, Sync & Docs** | `scrypt` + expiring revocable HMAC-SHA256 sessions (`auth_sessions`, `token_version`), RBAC (`owner`/`editor`/`viewer`), SSE (`sseHub.service.ts`), `docx` Word compiler |
| **Database & Hosting** | Supabase PostgreSQL 17 (`pg` + JSONB, migrations `001`–`013`) with local JSON fallback for offline dev, Vercel (`briefready` & `briefready-api`, custom domain `getbriefready.cv`) |

### Security & Production Hardening
- **SSRF Defense ([urlReader.service.ts](file:///d:/hackathon/briefReady/backend/src/services/urlReader.service.ts)):** Blocks `localhost`, loopback/private IPv4 & IPv6 ranges (`10.x`, `172.16.x`, `192.168.x`, `169.254.x`, `::1`), non-HTTP schemes (`file://`, `ftp://`), and private `3xx` redirects before Firecrawl or direct fetch.
- **Session, Auth & RBAC Hardening ([session.ts](file:///d:/hackathon/briefReady/backend/src/middleware/session.ts), [auth.middleware.ts](file:///d:/hackathon/briefReady/backend/src/middleware/auth.middleware.ts), [safeRedirect.ts](file:///d:/hackathon/briefReady/frontend/src/lib/safeRedirect.ts)):** Expiring revocable HMAC-SHA256 tokens (`{ uid, sid, tv, exp }`), global `token_version` sign-out across devices, `?next=` open-redirect validation, strict account-isolation cleanup on logout/account switch, and iOS Safari/WebView header fallbacks (`X-BriefReady-Auth`, `X-BriefReady-Session`).
- **Concurrency, Rate Limits & Resilience ([idempotency.ts](file:///d:/hackathon/briefReady/backend/src/middleware/idempotency.ts), [rateLimiter.ts](file:///d:/hackathon/briefReady/backend/src/middleware/rateLimiter.ts), [project.repository.ts](file:///d:/hackathon/briefReady/backend/src/services/project.repository.ts)):** `Idempotency-Key` deduplication (`idempotency_keys` with in-memory fallback), PostgreSQL sliding-window rate limits (`rate_limit_buckets`), `42501`-safe `ensureSchema()` checks, and `prefers-reduced-motion` accessibility support.

---

## 5. Guided Onboarding & Visual Walkthrough

First-time users and judges can experience the full two-party workflow in **60 seconds**:
1. **4-Tab Visual Story Modal (`WelcomeSetupModal`):** Compares generic AI prompting against BriefReady's 4-step firewall (`1. Messy Intake`, `2. Zero-Fabrication Brief`, `3. Client Clarity Link`, `4. Lock & Scope Guard`) with a default Clarity language toggle (`EN · தமிழ் · हिन्दी`).
2. **6-Stop Anchored Spotlight Tour (`GuidedTourOverlay`):** Attaches an SVG spotlight directly to live controls (`Evidence Intake Box` → `Verbatim Quote Proof` → `The Fabrication Firewall` → `Zero-Login Client Clarity Link` → `3D Scope Atlas` → `Lock Baseline & Scope Creep Guard`).
3. **Side-by-Side Client Phone Simulator (`ClientPhoneSimulator`):** Opens a live `/c/[token]` mobile frame right beside the Live Brief—toggle `EN / தமிழ் / हिन्दी`, sign off as the client, and watch the brief sync on one screen.
4. **On-Demand `?` Explain Mode & Sidebar Checklist (`ExplainScreenOverlay`, `OnboardingChecklistWidget`):** Toggle `?` → **Explain this screen (X-Ray pins)** for interactive glossary pins over any control, alongside a sidebar-docked `Getting started · 4/4` checklist.

### Visual Walkthrough Gallery (Production — `https://getbriefready.cv`)

| Landing & Editorial Hero | 4-Tab Welcome Story Modal |
| :---: | :---: |
| ![Landing Page](./docs/screenshots/01_landing.png) | ![Welcome Story Modal](./docs/screenshots/02_welcome_modal.png) |

| Side-by-Side Client Phone Simulator | 3D Scope Atlas (Three.js) |
| :---: | :---: |
| ![Client Phone Simulator](./docs/screenshots/04_phone_simulator.png) | ![3D Scope Atlas](./docs/screenshots/05_scope_atlas_stop5.png) |

| Locked Baseline & Scope Creep Guard | Explain Mode (`?` X-Ray Pins) & Checklist `4/4` |
| :---: | :---: |
| ![Locked Baseline & Scope Guard](./docs/screenshots/06_locked_scope_guard.png) | ![Explain Mode & Checklist](./docs/screenshots/07_explain_mode_checklist_4of4.png) |

---

## 6. Go-To-Market Strategy

1. **Beachhead Wedge (Multilingual Freelancers & Boutique Studios):**
   Target independent web/app freelancers and 2–10 person agencies—starting in high-volume WhatsApp-first markets (India & global remote studios) where English + regional language (`தமிழ்`, `हिन्दी`) client threads cause daily scope friction.
2. **Product-Led Viral Loop (Every Client Link Is Distribution):**
   Every **Clarity Link (`/c/[token]`)** and **Change-Order Link** is sent directly to a paying client with zero sign-up required. Clients experience clean, multi-language sign-off and ask their other vendors/agencies to use the same link—turning every scoped project into organic acquisition.
3. **Tiered Monetization:**
   - **Free Solo Tier:** Instant guest workspace, 60-second demo, quote-verified `.docx` export, and Clarity Links.
   - **Pro Freelancer (\$15/mo):** Unlimited locked baselines, Scope Creep Guard Change-Order links, Firecrawl reference scanning, and full version history.
   - **Studio / Agency (\$49/mo):** Multi-seat RBAC (`owner` / `editor` / `viewer`), shared team chat attribution, custom domain Clarity Links, and audit logs.

---

## 7. Judge Test Prompts & How to Interact

Open **[https://getbriefready.cv](https://getbriefready.cv)** → click **Open Workspace**.

### Option A: One-Click 60-Second Guided Tour
When the **How BriefReady works** modal opens, click **Start 60-Second Guided Tour** to walk through all 6 stops, the live **Client Phone Simulator**, **3D Scope Atlas**, and **Scope Creep Guard**.

### Option B: Manual Test Prompts & Feature Walkthrough

1. **Messy Intake + Paradox Detection (Empty Project):**
   > `We need a modern, sleek online bakery store built quickly for Crumb & Co. 12 product pages, Instagram gallery feed, and a fast checkout flow. Target launch: December 20, 2026. Our photographer will send all product photos and menu copy by December 28, 2026. Do not include automated GST/tax calculation. Make sure it converts really well and feels premium.`
   - *Observe:* Confirmed items cite verbatim quotes; `"modern, sleek"` and `"built quickly"` stay in **Open Decisions**; `Dec 28 > Dec 20` is flagged as a `CRITICAL` **Timeline Paradox**; `"Automated GST/tax calculation"` is logged under **4. Exclusions**.

2. **Website & Brand Reference Reading (SSRF-Safe Firecrawl + Vision):**
   > `Make a clean SaaS landing page inspired by https://stripe.com with pricing and FAQ.`
   - *Observe:* Inspects `stripe.com` safely, attaches a collapsible **URL Scan Chip** (`Scanned stripe.com · ...`), and keeps unconfirmed reference details out of Confirmed Scope until approved.

3. **Semantic Intent Router (`chitchat_or_help` vs. `brief_qa` vs. `clarity_action`):**
   > `How are you?` *(replied to conversationally, brief untouched)*  
   > `What's still missing from the brief?` *(read-only brief summary)*  
   > `Generate a clarity link for the open blockers` *(stages clarifying questions)*

4. **Two-Party Client Sign-Off (`Preview as Client`):**
   Open **Questions** → **Publish Clarity Link** → click **Preview as Client** to open the **Phone Simulator** right beside your brief. Toggle **EN / தமிழ் / हिन्दी**, select answers (or *"Leave to freelancer's discretion"*), sign, and submit.

5. **Version History, Diff & Rollback:**
   Click **History** in the Brief panel → compare **`v1` vs `v2`** side-by-side → test **Restore** on a draft (and verify restore is blocked with `409` after locking).

6. **Lock Baseline, Scope Creep Guard & Change-Order `.docx` Addendum:**
   Click **Lock & Defend Scope** → confirm lock → paste into chat:
   > `Quick question — can we also add a loyalty rewards portal and automated GST tax calculation before launch?`
   - *Observe:* **Scope Creep Guard** flags `OUT_OF_SCOPE` / `GREY_AREA` with a 3-option reply → click **Create Change-Order Link** → approve/decline as client → click **Download .docx** to inspect the **Section 6 Change-Order Addendum**.

7. **Cross-Device Auth, Guest Migration & RBAC:**
   Click **Sign in / Create Account** (`/register`) to verify automatic guest-project migration, then open **Team** to generate an **`editor`** or **`viewer`** invite link (`/workspace/join/[token]`).

---

## 8. Testing, Repo Structure & Setup

### Verification Commands & Counts
- **Backend:** **`23` test files (`phase1`–`phase20`), `92` tests** + Playwright E2E (`e2e/round3_improvements.spec.ts` + 18 core tests).
- **Frontend:** **`27` test files, `133` tests** passing (`npx tsc --noEmit`, `npm test`, `npm run build` with 0 errors).

```powershell
# Backend (PowerShell / Bash)
cd backend && npm run typecheck && npm test && npm run build

# Frontend
cd frontend && npx tsc --noEmit && npm test && npm run build
```

### Local Setup & Production Environment Variables
- **Prerequisites:** Node.js `v20+`, `npm`, `ADAPTION_API_KEY` *(optional: `SARVAM_API_KEY`, `FIRECRAWL_API_KEY`, `DATABASE_URL` — auto-falls back to local JSON storage in dev)*.
- **Key Production Env Vars:** `SESSION_SECRET`, `CORS_ORIGIN`, `PUBLIC_APP_URL` (backend), and `BACKEND_URL` / `NEXT_PUBLIC_API_BASE_URL` (frontend).

```bash
# macOS / Linux (bash)
cd backend && npm install && cp .env.example .env && npm run dev      # http://localhost:4000
cd frontend && npm install && cp .env.example .env.local && npm run dev # http://localhost:3000
```

```powershell
# Windows (PowerShell)
cd backend; npm install; copy .env.example .env; npm run dev
cd frontend; npm install; copy .env.example .env.local; npm run dev
```

### Repository Structure
```text
briefReady/
├── LICENSE                                  # MIT License
├── README.md
├── BACKEND_DOCUMENTATION.md
├── FRONTEND_DOCUMENTATION.md
├── docs/screenshots/                        # Round 3 production walkthrough captures
├── frontend/
│   ├── DESIGN_ONBOARDING.md                 # Onboarding tokens, geometry & motion spec
│   ├── next.config.ts                       # /api/:path* same-origin rewrites
│   └── src/
│       ├── app/                             # 8 routes: /, /workflow-3d, /workspace, /workspace/[projectId], /workspace/join/[token], /c/[token], /login, /register
│       ├── components/auth/                 # AuthProvider, AuthModal
│       ├── components/claude-workspace/     # ProjectSidebar, ChatCanvas, BriefSlideOverPanel, BriefDocxView, ClarifyEditorTab, CollaboratorsPopover, VersionDiffDrawer
│       ├── components/onboarding/           # WelcomeSetupModal, GuidedTourOverlay, ClientPhoneSimulator, ExplainScreenOverlay, OnboardingChecklistWidget
│       └── lib/                             # apiClient, onboardingState, preferences, safeRedirect, compressImage, readiness
└── backend/
    ├── src/
    │   ├── db/migrations/                   # 001_init.sql .. 013_fix_brief_versions_unique.sql
    │   ├── middleware/                      # auth.middleware (RBAC), session, idempotency, securityGuard, rateLimiter, errorHandler, upload
    │   ├── services/                        # intentRouter, continuousChat, adaptionClient, urlReader, urlReference, versionHistory, clarityLink, docxExport, scopeGuard, sseHub, auth
    │   └── controllers/ & routes/           # /api/auth, /api/projects, /api/clarity, /api/attachments, /api/speech, /api/briefs
    └── tests/                               # phase1..phase20 Vitest + Supertest suites
```

---

## 9. Team, Integrity & License

**B.S. Abdur Rahman Crescent Institute of Science and Technology**

| Team Member | Focus |
| :--- | :--- |
| **Muhammad Danish J** | Team Leader · Backend Architecture, AI Pipeline, Semantic Intent Router, Auth/RBAC, Onboarding & Full-Stack Integration |
| **Mubashir Raza** | Backend & AI Diffing · Scope Creep Guard, Multimodal Reference Routing, Vision OCR 3-Block Extraction & Brief Synthesis |
| **Muhammad Naafir A** | Full-Stack & QA · Tokenized Clarity Link Micro-Form, `apiClient`, Multilingual Voice Intake & Provenance Views |
| **Sayeedur Rahman** | Frontend & UI/UX · Ember Design System, Three.js 3D Scope Atlas, Editorial Project Studio & Firewall Refinements |

- **External APIs:** Adaption Labs Responses API (`deepseek-v4-flash`, `gemma-4-31b-it`), Firecrawl v2, Sarvam AI (`saaras:v4`), Supabase PostgreSQL 17, Vercel.
- **License:** Released under the **[MIT License](./LICENSE)**.
