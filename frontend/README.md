# BriefReady — Frontend

**BriefReady** is a Zero-Fabrication Scoping Firewall that turns messy client messages into verifiable, evidence-backed project briefs, 60-second no-login client sign-offs (Clarity Links), and mid-project scope-creep protection.

## Tech Stack
- **Framework:** Next.js 15 (App Router, React 19, TypeScript)
- **Styling:** Tailwind CSS (Light & Dark theme tokens)
- **Data Fetching & Live Sync:** SWR (5-second polling when a Clarity Link is active)
- **Voice Input:** Web Speech API (primary) with `/api/speech/transcribe` fallback
- **Validation:** Zod

## Documentation Index
Read these files in order before coding (or feed them to Cursor one task at a time):
1. `PRD.md` — Users, unified features, pages/routes, user flows, Speech-to-Text & Multi-Language specs, and out-of-scope rules.
2. `DESIGN.md` — Colors, Light/Dark theme tokens, typography, spacing, border radius, shadows, accessibility, and RTL rules.
3. `API.md` — Exact backend endpoints, TypeScript request/response contracts, and HTTP error handling.
4. `ARCHITECTURE.md` — Folder structure, state management, routing, SWR polling, and quote-highlight syncing.
5. `COMPONENTS.md` — Reusable UI primitives and domain component TypeScript prop interfaces.
6. `TASKS.md` — Step-by-step 5-phase build checklist for Round 2 MVP.
7. `docs/product-journey.md` — Guided journey: rail, clarification interview, lock dialog, history, ScopeGuard Atlas view and remaining gaps.
8. `docs/landing-page.md` — Landing page sections, 3D sections, demo data, truth rules and limits.
9. `docs/design-references.md` — Complete research & traceability map covering DecisionOS, Aceternity 3D Card Effect, Illoca Plamo, Neo4j Bloom, 3D Force Graph, Spline, R3F, and studied 3D websites.

## Local Setup

### 1. Prerequisites
- Node.js `>= 20.x`
- npm or pnpm
- Backend API running locally (default: `http://localhost:4000` or Next.js API routes)

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Create a `.env.local` file in the `frontend/` directory:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_ENABLE_VOICE_FALLBACK=true
```

### 4. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

## Routes
| Route | Purpose |
| :--- | :--- |
| `/` | Marketing landing page (15 sections, interactive 3D Scope Atlas previews, Plamo live prompt-to-3D bar, Aceternity 3D cards & DecisionOS comparison) |
| `/dashboard` | DecisionOS-inspired Scope Command Center: Operating Scope Score, quick voice/text capture, 3D KPI cards, Pending Decision Queue & Provenance Stream |
| `/start` | Optional 4-step onboarding. Preferences stay in `localStorage` (`briefready:preferences:v1`), never sent to the analyser |
| `/new` | Intake: paste or dictate the client request, then `POST /api/briefs/audit` |
| `/brief/[id]` | Audit workspace: 3D Scope Atlas / List / Timeline views, evidence, editable brief, adaptive clarification interview, Clarity Link |
| `/brief/[id]/guard` | ScopeGuard: check a new message against the locked baseline |
| `/c/[token]` | Client-facing Clarity Link (no login), read-only receipt once submitted |

## Available Scripts
| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts Next.js development server with hot reload |
| `npm run build` | Builds production bundle and runs TypeScript checks |
| `npm run start` | Runs the production server |
| `npm run lint` | Runs ESLint across `src/` |
| `npm run test` | Runs unit tests (Vitest / Jest) for Readiness formula & helpers |
