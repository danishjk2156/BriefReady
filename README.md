<div align="center">

# BriefReady

### Zero-Fabrication AI Scoping & Client Sign-Off Workspace for Freelancers

*Turn fragmented client messages, voice notes, and reference screenshots into evidence-backed `.docx` project baselines — and defend agreed scope automatically.*

[![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-222222?style=flat-square&logo=express)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-JSONB-4169E1?style=flat-square&logo=postgresql)](https://www.postgresql.org/)

**Live App:** [briefready-eosin.vercel.app](https://briefready-eosin.vercel.app) · **Backend API:** [briefready-api-pearl.vercel.app](https://briefready-api-pearl.vercel.app) · **Source Repo:** [github.com/danishjk2156/BriefReady](https://github.com/danishjk2156/BriefReady)

[1. Overview](#1-title-one-line-pitch--live-links) · [2. Problem & Thesis](#2-the-problem--core-thesis-zero-fabrication) · [3. Features & Workflow](#3-core-features--workflow) · [4. Architecture & Stack](#4-architecture--tech-stack) · [5. Local Setup & .env](#5-local-setup--environment-variables) · [6. Judge Quick-Test](#6-judge-quick-test-guide-60-second-walkthrough) · [7. Repo & Testing](#7-repository-structure--testing) · [8. Team & Integrity](#8-team-integrity--license)

</div>

---

## 1. Title, One-Line Pitch & Live Links

**BriefReady** — *Zero-Fabrication AI Scoping & Client Sign-Off Workspace for Freelancers.*

| Resource | Link |
| :--- | :--- |
| **Live Web App (Vercel)** | https://briefready-eosin.vercel.app |
| **Live Backend API (Vercel)** | https://briefready-api-pearl.vercel.app |
| **GitHub Repository** | https://github.com/danishjk2156/BriefReady |
| **Backend & Frontend Docs** | [BACKEND_DOCUMENTATION.md](./BACKEND_DOCUMENTATION.md) · [FRONTEND_DOCUMENTATION.md](./FRONTEND_DOCUMENTATION.md) |

### Visual Preview — Three-Pane Scoping Studio
Collapsible project/chat sidebar on the left, intent-routed chat intake in the center, and a Claude Docs-style live `.docx` editorial preview on the right:

![BriefReady Three-Pane Workspace](./docs/screenshots/05-workspace-brief-slideover.png)

---

## 2. The Problem & Core Thesis (Zero-Fabrication)

- **The Real-World Problem:** Clients send fragmented WhatsApp threads, vague links (*"make it like Airbnb"*), screenshots, and mixed-language messages (English, Tamil, Hindi, Tanglish). Standard AI chatbots silently invent missing deadlines, page counts, or tech stacks (`"5 pages, 2 revisions"`) as if the client agreed to them — creating scope disputes mid-project.
- **BriefReady's Zero-Fabrication Rule:** Requirements enter **Confirmed Scope** *only* when explicitly stated by the client (anchored by a deterministic 3-tier Unicode quote verifier: `exact`, `normalized`, or `paraphrased`) or formally signed off via the **Client Clarity Link**. Unverified references, vague phrases (*"modern"*, *"ASAP"*), contradictory stakeholder asks (`SCOPE_CONTRADICTION`), date paradoxes (`TEMPORAL_PARADOX`), and missing archetype details stay isolated in **Open Decisions** until resolved.

---

## 3. Core Features & Workflow

- **Smart Intent-Routed Chat (`chat_qa` / `brief_update` / `scope_guard`):** Distinguishes casual conversation and brief Q&A (zero mutation, no fake `Brief.docx` update pill) from requirement pastes/edits, while automatically routing polite post-lock assumptions (*"Quick question — Google SSO is included, right?"*) to **Scope Creep Guard**. Also supports in-chat Clarity Link draft prompts (`"generate a clarity link..."`).
- **Multimodal, Voice & Objective-Driven URL Reference Intake:** Supports pasted WhatsApp/email threads, code-mixed Tanglish/Hinglish text, chunked **Sarvam STT** voice dictation (`en-IN`, `ta-IN`, `hi-IN`, including >60s recordings), PDF/DOCX/TXT extraction, `Ctrl+V` / uploaded screenshots (adaptive `<canvas>` JPEG compression + Vision OCR with fallback model & one-click retry), and **Objective-Driven Website & Brand Reference Reading** (`urlReader.service.ts`: SSRF-safe Firecrawl `/v2/scrape` + Vision screenshot analysis & `/v2/search` unlinked brand lookup with automatic `cheerio`/CSS fallback, bare `www.` normalization, noise-path filtering, 24h `url_reference_cache`, and collapsible **URL Scan Chips** that never auto-fabricate unconfirmed scope).
- **Live `.docx` Editorial Preview, Version History & Export:** Real-time Claude Docs-style document canvas (`BriefDocxView`) with verbatim quote citations, **Scope Readiness** scoring, inline editing, **Version History, Side-by-Side Diff & One-Click Rollback** (`VersionDiffDrawer`), **3D Scope Atlas** (`Scope Atlas` tab & `/workflow-3d`), and binary `.docx` download (including Section 6 Change-Order Addendums).
- **Multi-Round Multilingual Clarity & Change-Order Links (`/c/[token]`):** Shareable, zero-login client sign-off links in **English, தமிழ் (Tamil), and हिन्दी (Hindi)** with quick-tap pills, vagueness re-checks, **"Leave to freelancer's discretion"** delegation (`CLIENT_DELEGATED`), **Clarity Link History & Revocation** (`#1, #2...`), post-submission LLM `Formatted Brief` synthesis, and **real-time SSE sync** back to the workspace.
- **Cross-Device Accounts, Team Collaboration & Scope Creep Guard:** Optional account sign-in/register (`/api/auth/*`) that automatically migrates guest session projects, **Team Collaborators & Invite Links** (`/workspace/join/[token]`), **Shared Chat Attribution** (`senderName` labels + `?chat=<chatId>` auth-gated deep links), **Locked Baseline**, and **Client-Signed Change-Order Links** that append formal `CO-N` addendums directly to the locked brief.

---

## 4. Architecture & Tech Stack

```text
Next.js Frontend (Vercel) ──▶ /api Proxy + Session/Auth Headers ──▶ Express 5 + TypeScript API
                                                                               │
       ┌───────────────────────────────────┬───────────────────────────────────┼──────────────────────────────────┐
       ▼                                   ▼                                   ▼                                  ▼
LLM Intent, Audit & Patch Engine    Vision OCR & Objective URL Reader   Sarvam Speech-to-Text             Real-Time SSE Hub
(Adaption API: deepseek-v4-flash)   (gemma-4-31b-it + Firecrawl v2)     (Sarvam API: saaras:v4)           (/api/projects/:id/events)
       │
       ▼
PostgreSQL JSONB (users, projects, project_collaborators, chats, messages, brief_versions, clarity_links, provenance_logs, url_reference_cache) + Local JSON Fallback
```

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, SWR, Lucide Icons, Three.js / `@react-three/fiber` |
| **Backend** | Node.js, Express 5, TypeScript, Zod 4, `cheerio`, `pdf-parse`, `mammoth`, `multer`, `express-rate-limit` |
| **AI, Vision & Voice** | Adaption Labs Responses API (`deepseek-v4-flash`, `gemma-4-31b-it` + fallback model), Firecrawl v2 (`/v2/scrape`, `/v2/search`) + `cheerio`/CSS fallback, Sarvam AI STT (`saaras:v4`) |
| **Document, Auth & Sync** | `docx` binary Word compiler, `scrypt` + HMAC-SHA256 (`br_session`/`br_auth` cookies + `X-BriefReady-Session`/`X-BriefReady-Auth` headers), SSE (`sseHub.service.ts`) |
| **Database & Hosting** | PostgreSQL (`pg` + JSONB, migrations `001`–`011`) with automatic local JSON fallback, Vercel (`briefready` & `briefready-api`) |

### Key Technical Decisions
1. **Single Canonical `brief_data` JSONB + Version Snapshots (`brief_versions`):** Unlimited chat threads per project read/patch one shared brief with optimistic locking (`409 VERSION_CONFLICT`), full `v1, v2...` history, side-by-side diffing, and draft rollback.
2. **Deterministic Verification After Every LLM Call:** Every extracted claim passes `substringVerifier.ts`, `readinessAndLinter.ts` (`TEMPORAL_PARADOX`, `SCOPE_CONTRADICTION`, `UNVERIFIABLE_DONE`), `urlReference.service.ts` (SSRF-guarded URL reading that never auto-confirms scraped features), and `resolve_item_ids` pivot guards.
3. **Cross-Device Auth + iOS Safari / WebView Session Resilience:** First-party `/api/*` Next.js rewrites + `localStorage`-backed `X-BriefReady-Session` & `X-BriefReady-Auth` header fallbacks keep guest sessions, authenticated accounts, and collaborator invites working even when third-party cookies are blocked.
4. **Real-Time SSE + Resilient Vision Fallback:** Live `EventSource`/fetch SSE streams broadcast `chat_created`, `message_created`, `brief_updated`, and `collaborators_updated` events immediately; screenshots use adaptive client-side JPEG compression (`compressImage.ts`) and automatic fallback/retry if Vision OCR is unavailable.

---

## 5. Local Setup & Environment Variables

### Prerequisites
- **Node.js `v20+`** and **`npm`**
- **Adaption Labs API key** (`ADAPTION_API_KEY`) for LLM extraction & Vision OCR
- *(Optional)* **Sarvam AI API key** (`SARVAM_API_KEY`) for voice dictation, and **PostgreSQL** (`DATABASE_URL` — if omitted in dev, the backend automatically uses local JSON file persistence)

### Step-by-Step Local Run

**1. Backend (`backend/`):**
```powershell
cd backend
npm install
copy .env.example .env   # Fill in ADAPTION_API_KEY and SESSION_SECRET
npm run dev              # Starts Express API on http://localhost:4000
```

**2. Frontend (`frontend/`):**
```powershell
cd frontend
npm install
copy .env.example .env.local
npm run dev              # Starts Next.js app on http://localhost:3000
```

### Environment Variable Reference

#### `backend/.env` (from [backend/.env.example](./backend/.env.example))

| Variable | Default / Example | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` | Runtime mode (`development` \| `test` \| `production`) |
| `PORT` | `4000` | Express server port |
| `CORS_ORIGIN` | `http://localhost:3000` | Comma-separated allowed frontend origins |
| `PUBLIC_APP_URL` | `http://localhost:3000` | Base URL used when generating Clarity Links |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5433/briefready` | PostgreSQL connection string (optional in local dev) |
| `ADAPTION_API_KEY` | `your_adaption_api_key_here` | Adaption Labs Responses API key |
| `ADAPTION_BASE_URL` | `https://api.prod.adaptionlabs.ai/api/v1` | Adaption Labs API base URL |
| `ADAPTION_MODEL` | `deepseek-v4-flash` | Text/JSON extraction & chat model |
| `ADAPTION_VISION_MODEL` | `gemma-4-31b-it` | Multimodal Vision OCR & visual style model |
| `ADAPTION_VISION_FALLBACK_MODEL` | *(optional)* | Fallback Vision model attempted if primary Vision OCR fails |
| `ADAPTION_TIMEOUT_MS` | `60000` | Upstream LLM request timeout (ms) |
| `SARVAM_API_KEY` | `your_sarvam_api_key_here` | Sarvam AI key for `en-IN` / `ta-IN` / `hi-IN` STT |
| `SARVAM_STT_MODEL` | `saaras:v4` | Sarvam Speech-to-Text model |
| `SESSION_SECRET` | `replace_with_64_char_random_hex_string` | HMAC-SHA256 secret for `br_session` & `X-BriefReady-Session` |
| `CLARITY_LINK_TTL_DAYS` | `7` | Expiration window for published Clarity Links |
| `FIRECRAWL_API_KEY` | *(optional)* | Firecrawl v2 API key for `/v2/scrape` (with screenshot) and `/v2/search` (falls back to `cheerio` + CSS if unset) |
| `FIRECRAWL_BASE_URL` | `https://api.firecrawl.dev` | Firecrawl API base URL |

#### `frontend/.env.local` (from [frontend/.env.example](./frontend/.env.example))

| Variable | Local Value | Production (Vercel) | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:4000/api` | `/api` | API base URL (`/api` keeps cookies first-party via proxy) |
| `BACKEND_URL` | `http://localhost:4000` | `https://briefready-api-pearl.vercel.app` | Target origin for Next.js `/api/:path*` rewrites |
| `NEXT_PUBLIC_ENABLE_VOICE_FALLBACK` | `true` | `true` | Enables Web Speech fallback when Sarvam key is absent |

---

## 6. Judge Quick-Test Guide (60-Second Walkthrough)

Open **[briefready-eosin.vercel.app](https://briefready-eosin.vercel.app)** → click **Open Workspace** → **+ New Project**, then try these 4 steps:

1. **Messy Intake (Zero-Fabrication & Paradox Detection):**
   Paste:
   > `We need a modern, sleek online bakery store built quickly for Crumb & Co. 12 product pages and fast checkout. Target launch: December 20, 2026. Photographer sends photos December 28, 2026. Budget is flexible.`
   *Observe:* Confirmed items cite exact quotes, `"modern, sleek"` and `"built quickly"` stay in **Open Decisions**, and a `CRITICAL` **Timeline Paradox** (Dec 28 > Dec 20) is flagged.
2. **Screenshot Reference (`Ctrl+V`):**
   Paste any website screenshot into the composer with:
   > `Take design inspiration from this screenshot.`
   *Observe:* Client-side compression runs, `[Visual Style Summary]` updates **Design style** in-place (`[Screenshot Reference]`), and no unseen features are fabricated.
3. **3-Language Clarity Link (`/c/[token]`):**
   Open the **Questions** tab → **Publish Clarity Link** → open the link, toggle **English / தமிழ் / हिन्दी**, click **"Leave to freelancer's discretion"** on one item, sign & submit.
   *Observe:* Link closes into a read-only receipt and syncs back into the workspace within ~5 seconds with `[Client Delegated]` provenance.
4. **Lock Baseline & Scope Creep Guard:**
   Add `"Automated GST/tax API"` under **4. Exclusions** → click **Lock Baseline** → paste:
   > `Please also add automated GST/tax calculation at checkout.`
   *Observe:* **Scope Creep Guard** flags `OUT_OF_SCOPE` against the locked exclusion and drafts a 3-option Change-Order reply.

---

## 7. Repository Structure & Testing

```text
briefReady/
├── frontend/
│   ├── next.config.ts                       # /api/:path* same-origin rewrites
│   └── src/
│       ├── app/                             # /, /workflow-3d, /workspace, /workspace/[projectId], /workspace/join/[token], /c/[token]
│       ├── components/auth/                 # AuthModal (Sign In / Create Account + guest migration)
│       ├── components/claude-workspace/     # ProjectSidebar, ChatCanvas, BriefSlideOverPanel, BriefDocxView, ClarifyEditorTab, CollaboratorsPopover, VersionDiffDrawer
│       └── lib/                             # apiClient.ts (session/auth fallback), compressImage.ts, readiness.ts
└── backend/
    ├── src/
    │   ├── db/migrations/                   # 001_init.sql .. 011_url_reference_cache.sql
    │   ├── middleware/                      # session.ts, securityGuard.ts, rateLimiter.ts, upload.ts
    │   ├── services/                        # adaptionClient, auth, continuousChat, urlReader, urlReference, versionHistory, sseHub, clarityLink, docxExport, scopeGuard
    │   └── controllers/ & routes/           # /api/auth, /api/projects, /api/clarity, /api/attachments, /api/speech, /api/briefs
    └── tests/                               # phase1..phase19 Vitest + Supertest suites
```

### Verification Commands

```powershell
# Backend (21 test files, 83 tests passing)
cd backend; npm run typecheck; npm test; npm run build

# Frontend (25 test files, 127 tests passing)
cd frontend; npx tsc --noEmit; npm test; npm run build
```

---

## 8. Team, Integrity & License

### Team Contributions

| Team Member | Role & Focus | Key Contributions |
| :--- | :--- | :--- |
| **Muhammad Danish** | Backend Architecture, AI Pipeline & Full-Stack Integration | Built the Express 5 + TypeScript backend (Phases 1–4, 3-language Clarity Link, PostgreSQL/Supabase JSONB + File fallback, Vercel serverless deployment, `X-BriefReady-Session` iOS header fallback), Smart Chat Intent Router, Grok-style workspace + Claude Docs Brief panel, Vision OCR resilience & image compression, adversarial QA fixes, 18-test Playwright E2E verification, and documentation. |
| **Sayeedur Rahman** | Design System, 3D Scope Atlas & Editorial UI | Designed and built the Ember editorial typography & UI system, asymmetrical Hero landing page, scroll-scrubbed Cinematic Scope Flow, interactive Three.js **3D Scope Atlas**, Editorial Project Studio workspace, PostgreSQL serverless auto-bootstrap, and workspace precision/conditional firewall refinements. |
| **Mubashir Raza** | Multimodal Reference Routing & Brief Synthesis | Implemented generalized `referenceIntent` classification (`design_visual`, `specific_feature_or_action`, `layout_or_structure`, `content_or_tone`, `open_ended_etc`, `vague_reference`), 3-block Vision OCR (`[Extracted Text]`, `[Visual Style Summary]`, `[Observed UI & Actions]`), `Formatted Brief` synthesis, Clarity closure handling, and `phase13_reference_routing` tests. |
| **Mohammed Nafir** | Frontend MVP, Design System & Multimodal Intake | Built the Next.js 15 BriefReady frontend foundation, component design system, isolated `apiClient`, ChatGPT/Claude-style chat + live document pane layout, `EN / தமிழ் / हिन्दी` voice intake wiring, and baseline/provenance views. |

### Submission Integrity Disclosure
- **External APIs & Models:** Adaption Labs Responses API (`deepseek-v4-flash`, `gemma-4-31b-it`), Sarvam AI (`saaras:v4`), PostgreSQL, and Vercel.
- **Open-Source Libraries:** Next.js, React, Express, TypeScript, Tailwind CSS, Zod, `docx`, `pdf-parse`, `mammoth`, `multer`, `pg`, Three.js / `@react-three/fiber`, SWR, Lucide Icons, Vitest, Supertest, and Playwright.
- **AI Assistance:** AI coding assistants were used during the build window for boilerplate, refactoring, test generation, and QA verification; all architecture, deterministic guardrails, and product decisions were reviewed and verified by the team.

### License
Released under the **MIT License**.
