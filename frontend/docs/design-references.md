# BriefReady — Design References & Architecture Synthesis

This document records the primary product, 3D interaction, graph visualization, and UI component references studied for BriefReady's redesign, what patterns were adopted into BriefReady's original identity, what was intentionally excluded, and where each implementation lives in the codebase.

---

## 1. Core Synthesis Strategy

BriefReady intentionally synthesizes **four distinct experiences** without cloning any reference's branding, copy, or domain metrics:

1. **DecisionOS (`decisionos.biz`)** — Operational storytelling, raw-message-to-structured-action cards, multi-project Command Center hierarchy, voice-to-enforced-rule framing, and direct comparison against generic AI chatbots and static PM tools.
2. **Illoca Plamo (`illoca.com/plamo`)** — Prompt-to-editable-3D workflow where natural-language input directly builds and updates a structured 3D model without losing underlying architecture.
3. **Neo4j Bloom & 3D Force-Directed Graph (`neo4j.com/docs/aura/explore/`, `vasturiano.github.io/3d-force-graph/`)** — Spatial graph exploration with live node search, status perspective filters, category clustering, and clickable relationship traversal.
4. **Aceternity 3D Card Effect (`ui.aceternity.com/components/3d-card-effect`)** — Layered CSS 3D perspective cards (`perspective: 1000px`, `preserve-3d`, pointer-driven tilt + `translateZ` elevation) used selectively on keycards while respecting `prefers-reduced-motion`.

---

## 2. Primary Reference Breakdown

### A. Product & Operational Storytelling

| Reference | URL | What Was Studied | Adopted in BriefReady | Intentionally Excluded |
| :--- | :--- | :--- | :--- | :--- |
| **DecisionOS** | https://www.decisionos.biz/ | Dark-ink + warm-amber executive tone; raw-input → structured-output cards; operational dashboard hierarchy (Operating Score, quick voice/text capture, KPI cards, pending decision queue, dark operational activity panel); voice-to-enforced-rule sequence; comparison vs generic AI & ERP; sharp objection-handling FAQ. | Custom isometric `BriefReady · SCOPE` mark & obsidian floating header (`BrandMark.tsx`, `LandingNav.tsx`, `AppHeader.tsx`); `/dashboard` Command Center powered by real briefs; Hero raw-message execution strip; `DecisionComparisonSection.tsx`; `"Is this just ChatGPT with extra steps?"` FAQ. | Textile/financial ERP data, fabricated metrics, logos, testimonials, pricing tiers. |

### B. Prompt-to-3D & Graph Exploration

| Reference | URL | What Was Studied | Adopted in BriefReady | Intentionally Excluded |
| :--- | :--- | :--- | :--- | :--- |
| **Illoca – Plamo** | https://illoca.com/plamo | Conversational prompt directly generating and updating a structured, browser-native 3D model with retained object identity. | Live **Prompt-to-3D Scope Generator** in `ScopeAtlasSection.tsx` calling `POST /api/briefs/audit` in place, plus live workspace Clarification Interview updates that pulse and update existing stable 3D node IDs. | Asking the LLM to output arbitrary 3D geometry or coordinates (BriefReady always uses deterministic `layoutAtlas.ts`). |
| **Neo4j Bloom** | https://neo4j.com/docs/aura/explore/introduction/ | Graph perspectives, search bar, status filters, node detail inspector, and clickable relationship traversal. | Live node search input + status filter pills in `AtlasViewer.tsx`; clickable connected-node traversal (`Depends on`, `Required by`, `Evidence`, `Open question`) in `AtlasDetailPanel.tsx`. | Complex query-language syntax (kept one-click and plain-English for freelancers/agencies). |
| **3D Force-Directed Graph** | https://vasturiano.github.io/3d-force-graph/ | Interactive 3D clusters, smooth camera focus on selection, curved spatial links, and orbit/pan/zoom exploration. | Curved 3D Bezier architectural arcs (`ConnectionLine3D.tsx`), camera focus/fit/reset transitions (`CameraRig.tsx`), and clustered requirement graphs (`briefToAtlas.ts`). | Non-deterministic physics force drift (replaced with deterministic amphitheater layout so cards never jump). |
| **Kumu** | https://kumu.io/ | Organizing complex systems into elements, connections, groups, and readable relationship maps. | 7 structured categories (`Deliverables`, `Features`, `Design`, `Constraints`, `Timeline & Dates`, `Team & Roles`, `Risks & Conflicts`) with explicit `depends_on`, `evidenced_by`, `raises_question`, and `concerns` edges. | Dense multi-layer causal loops that reduce readability on client scoping calls. |

### C. 3D WebGL Craft & UI Primitives

| Reference | URL | What Was Studied | Adopted in BriefReady | Intentionally Excluded |
| :--- | :--- | :--- | :--- | :--- |
| **Aceternity 3D Card Effect** | https://ui.aceternity.com/components/3d-card-effect | Tactile pointer-driven 3D card perspective with layered `translateZ` elevation. | Reusable `CardContainer`, `CardBody`, `CardItem` in `src/components/ui/ThreeDCard.tsx` applied to Hero execution cards, Command Center & Workspace KPI cards, Audience persona cards, and Voice-to-Enforced-Scope cards. | Heavy blur/neon glow effects or motion that ignores `prefers-reduced-motion`. |
| **Spline** | https://spline.design/ | Clean studio lighting, subtle metallic/matte architectural materials, smooth interactive camera feel. | `AtlasArchitecture3D.tsx` volumetric 3D hub monument, beveled category pedestals, vertical floor columns, studio lighting rig, and horizontal perspective blueprint stage. | Decorative floating blobs or ungrounded marketing ornaments. |
| **React Three Fiber** | https://r3f.docs.pmnd.rs/ | Declarative Three.js scene graph in React, `frameloop="demand"` idle optimization, camera projection hooks. | `AtlasCanvas.tsx`, `CardProjector`, `useCardProjection.ts` (zero React re-renders per frame while orbiting), `StatusIndicator3D.tsx` 3D primitives & demand-driven pulse rings. | Continuous 60fps render loops when workspace scenes are idle. |

### D. Award-Recognised 3D Websites & Storytelling (Studied for Craft)

| Reference | URL | Key Takeaway Applied | Boundary Kept |
| :--- | :--- | :--- | :--- |
| **Igloo Inc** | https://www.igloo.inc/ | Unified dark architectural art direction and visual consistency from landing hero into interactive 3D scenes. | Kept accessible HTML DOM cards and standard scroll behavior rather than scroll-jacking. |
| **Bruno Simon Portfolio** | https://bruno-simon.com/ | Explicit camera controls, reset/fit affordances, clear interaction hints (`Drag to orbit 3D · Click card to inspect`), and touch ergonomics. | Not game-like; interaction remains calm and work-oriented. |
| **Cerebrium** | https://cerebrium.ai/ | Technical proof, crisp architecture pipeline, direct feature comparison tables, and clear developer/operator CTAs. | Grounded strictly in BriefReady's verified backend pipeline. |
| **Why Zero** | https://why.zero.university/ | One-concept-at-a-time progressive storytelling (mirrored in `ClarificationInterview.tsx` and onboarding `/start`). | No heavy Blender asset downloads blocking first paint. |
| **Oryzo by Lusion** | https://oryzo.ai/ | Cohesive single visual anchor carrying the product story (BriefReady's Scope Atlas). | Explicitly avoided Oryzo's satirical/fictional claims and fake testimonials. |
| **Lando Norris** | https://landonorris.com/ | Clean mode switching and mobile viewport discipline. | Preserved instant 2D List & Timeline alternatives for small screens. |
| **Messenger by Abeto** | https://messenger.abeto.co/ | Touch ergonomics and real-time spatial performance awareness (`dpr={[1, 2]}`, lazy-loaded chunks). | Kept workspace productivity-first rather than game navigation. |

---

## 3. Codebase Traceability Map

| Pattern / Feature | Primary Implementation Files |
| :--- | :--- |
| DecisionOS-style Obsidian Header & Custom Isometric Logo | `src/components/ui/BrandMark.tsx`, `src/components/landing/LandingNav.tsx`, `src/components/ui/AppHeader.tsx` |
| DecisionOS Operational Command Center (`/dashboard`) | `src/app/dashboard/page.tsx`, `src/app/api/briefs/route.ts` |
| DecisionOS Voice-to-Action + Competitive Comparison | `src/components/landing/DecisionComparisonSection.tsx` |
| Aceternity 3D Card Effect Primitives | `src/components/ui/ThreeDCard.tsx` |
| Igloo Inc / Why Zero Scroll-Driven 3D Camera Flight (`#flow`) | `src/components/landing/ScrollStory3D.tsx`, `src/components/landing/ScrollStory3DScene.tsx` |
| Site-Wide Spatial Scroll Engine, Progress & Chapter Rail | `src/components/ui/PageScrollProgress.tsx`, `src/components/ui/ScrollDepthStage.tsx`, `src/components/landing/LandingScrollRail.tsx`, `src/app/globals.css` |
| Volumetric 3D Scope Atlas & Perspective Camera | `src/components/atlas/AtlasArchitecture3D.tsx`, `src/components/atlas/AtlasCanvas.tsx`, `src/components/atlas/CameraRig.tsx`, `src/components/atlas/StatusIndicator3D.tsx`, `src/components/atlas/ConnectionLine3D.tsx` |

---

## 4. Architectural Validation: Three-Experience Split & Data-to-3D Pipeline

### A. Three-Experience Separation (Validated & Enforced)
| Experience Layer | Recommended Approach | Current BriefReady Implementation | Validation |
| :--- | :--- | :--- | :--- |
| **Experience A — Public Website (`/`)** | Lightweight R3F / scroll-choreographed showcase + tactile CSS 3D cards | Eager hero R3F preview (`HeroAtlas.tsx`), sticky full-viewport 5-chapter scroll flight (`ScrollStory3D.tsx`), site-wide `ScrollDepthStage` + `LandingScrollRail`, and Aceternity 3D cards (`ThreeDCard.tsx`) on Hero, Problem, Old vs New, Workspace KPIs, How It Works, Teams, Voice Pipeline, and Trust cards. Below-the-fold Atlas scenes stay lazy-loaded (`LazyAtlas.tsx`). | **Validated** — Rich 3D visual storytelling across the entire site without loading heavy assets before needed; falls back cleanly on reduced motion / no WebGL. |
| **Experience B — Project Workspace (`/brief/[id]`, `/brief/[id]/guard`)** | Genuine React Three Fiber 3D app driven by validated backend data | `AtlasViewer` + `AtlasCanvas` + `AtlasArchitecture3D` + Neo4j Bloom search/filters/relationship jumps + 3D / List / Timeline switcher. Strictly consumes deterministic `briefToAtlas(brief)` output. | **Validated** — Real data-driven 3D graph with stable node IDs (`req:<id>`, `ev:<id>`, `q:<id>`), zero LLM-generated geometry, `frameloop="demand"` idle efficiency. |
| **Experience C — Detailed Editing (`/new`, `/brief/[id]` forms, `/c/[token]`)** | Standard accessible React HTML components | `SourceMessagePane`, `AuditItemCard`, `ClarificationInterview`, `DeliverablesChecklist`, `ClarityQuestionCard`, and `/new` intake forms remain flat, crisp, keyboard-navigable HTML (zero hover tilt over text inputs). | **Validated** — Prevents 3D motion from hurting typing, reading, accessibility, or client mobile sign-offs. |

### B. Data-to-3D Pipeline Audit (Implemented vs Target Production)
1. **User request (Text or Voice):** Implemented (`/new`, `/dashboard`, `#scope-atlas` + `VoiceInputButton`).
2. **Gemini Extraction (`src/lib/server/gemini.ts`):** Implemented with strict JSON prompt, timeout + retry, and Zod validation. **Honest status:** Activated automatically when `GEMINI_API_KEY` is set; currently falls back to `src/lib/server/analyzer.ts` in local dev because `GEMINI_API_KEY` is unset in `.env.local`.
3. **Backend Validation (`src/lib/server/substringVerifier.ts` + Zod):** Implemented & unit-tested. Exact + normalized offset matching downgrades any unverified `CONFIRMED` claim; `PATCH` and `clarity-link POST` enforce `HTTP 409` on locked baselines; freelancer drafts stay `FREELANCER_ASSUMPTION` (`PROPOSED`).
4. **Project Graph JSON (`src/lib/atlas/briefToAtlas.ts`):** Implemented & unit-tested. Deterministic pure projection with stable node IDs and `depends_on` / `evidenced_by` / `raises_question` / `concerns` edges.
5. **Deterministic Layout Engine (`src/lib/atlas/layoutAtlas.ts`):** Implemented & unit-tested (11 tests verifying determinism and non-overlapping 3D separation).
6. **React Three Fiber Renderer (`AtlasCanvas.tsx` + `AtlasArchitecture3D.tsx`):** Implemented with volumetric 3D hub, pedestals, status primitives, Bezier curves, and DOM-projected accessible cards.
7. **Persistence (`src/lib/server/store.ts` vs PostgreSQL):** **Target gap noted honestly:** Local Next.js API routes currently persist briefs, `events[]`, Clarity Links, and `scopeChecks[]` to `.briefready-store.json`. Production PostgreSQL (`DATABASE.md` SQL DDL) is specified and ready to wire behind the same store interface when `DATABASE_URL` is provisioned.
| Illoca Plamo Live Prompt-to-3D Generator | `src/components/landing/ScopeAtlasSection.tsx`, `src/components/landing/HeroAtlas.tsx` |
| Neo4j Bloom Graph Search, Filters & Relationship Jumps | `src/components/atlas/AtlasViewer.tsx`, `src/components/atlas/AtlasDetailPanel.tsx` |
| 3D / List / Timeline View Switcher | `src/components/atlas/AtlasTimelineView.tsx`, `src/components/atlas/AtlasControls.tsx`, `src/app/brief/[id]/page.tsx` |
| Zero-Fabrication Gemini + Substring Verifier + Enforced Lock | `src/lib/server/gemini.ts`, `src/lib/server/substringVerifier.ts`, `src/lib/server/analyzer.ts`, `src/app/api/briefs/[id]/route.ts`, `src/app/api/briefs/[id]/followups/route.ts` |
