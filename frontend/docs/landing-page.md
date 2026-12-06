# Landing Page (Prompt 3)

Public page at `/`. Composed in `src/app/page.tsx` from `src/components/landing/`. Every claim matches what the product does today. Every demo is labelled illustrative and uses sample data.

## Section order

| # | Section | Component | Anchor |
|---|---|---|---|
| 1 | Nav | `LandingNav` | none |
| 2 | Hero (3D Scope Atlas preview) | `HeroSection`, `HeroAtlas` | `#hero` |
| 3 | Problem, with before/after | `ProblemSection` | `#problem` |
| 4 | Raw message → verified requirements | `WorkspaceShowcase` | `#product` |
| 5 | Scroll-Driven 3D Narrative (5 Chapters, GSAP ScrollTrigger) | `ScrollStory3D`, `ScrollStory3DScene` | `#flow` |
| 6 | Interactive Scope Atlas (3D / List / Timeline + Live API) | `ScopeAtlasSection` | `#scope-atlas` |
| 7 | Interactive Capabilities Tabs (`Clarification` · `Clarity Link` · `ScopeGuard`) | `FeaturesSection` | `#how-it-works` |
| 8 | Security & Trust | `TrustSection` | `#trust` |
| 9 | FAQ, 7 questions | `FaqSection` | `#faq` |
| 10 | Final CTA | `FinalCta` | none |
| 11 | Footer | `LandingFooter` | none |

See `docs/design-references.md` for full traceability to DecisionOS, Aceternity 3D Card Effect, Illoca Plamo, Neo4j Bloom, and other studied references.

Overlapping marketing demos were removed and consolidated into one canonical Portfolio Website sample (`brf_portfolio_demo`). `FeaturesSection` mounts only the active tab at a time so WebGL contexts stay minimal. Nav links live in `landingLinks.ts` and are reused by the footer.

## 3D sections

All 3D uses the Scope Atlas through `LazyAtlas` or `ScrollStory3D`'s `IntersectionObserver` gate (`rootMargin: '360px 0px'`). Canvases mount only when near the viewport and `FeaturesSection` renders only the active tab, keeping simultaneous WebGL contexts minimal.

| Section | Variant | Graph | Interaction |
|---|---|---|---|
| Hero | `hero` (toolbar hidden) | `buildSampleAtlas()` | drag, subtle cursor parallax |
| Scroll Flow (`#flow`) | full-viewport sticky WebGL + CSS 3D fallback | 5-chapter camera morph | scroll-linked 0→1 progress |
| Scope Atlas (`#scope-atlas`) | `section` | `buildSampleAtlas()` | search/filter, detail panel, answer pills |
| Features Tab 1 (Clarification) | `hero` (no panel) | `buildSampleAtlas()` plus `applyAnswer` | question cards drive the map through `focusRequest` |
| Features Tab 3 (ScopeGuard) | `section` | `buildScopeGuardAtlas()` | Cards / Scope Atlas toggle |

- **Clarification:** answers are held in state and folded over the base graph with `applyAnswer`, so Reset restores the original. Choosing an answer focuses the matching node.
- **ScopeGuard graph:** `scopeGuardAtlas.ts` builds a sample baseline brief from `SCOPE_GUARD_DEMO.baselineItems`, then uses `scopeCheckToAtlas` from `src/lib/journey`. A verdict links to a baseline item only when the quotes match exactly. Here only "Send the contact form to two inboxes" links to "Contact form". Every node is flagged `sample`.

## Demo data

`demoData.ts` holds three message examples and the ScopeGuard demo. Tests (`demoData.test.ts`, `scopeGuardAtlas.test.ts`) check that every quote sits at its stated offset, that Missing items carry no quote, that every question points at a real item, and that the guard atlas has three verdicts with one exact-match link.

## Truth rules

| Topic | What the product does | What the page says |
|---|---|---|
| Analyser | Gemini structured extraction (when `GEMINI_API_KEY` is configured) with deterministic rules fallback | "Gemini API (when configured) or deterministic rules map requirements…" |
| Quote check | Deterministic exact + normalized substring offset verifier (`substringVerifier.ts`); unverified quotes are downgraded | "Every quote is verified via exact and normalized position checks; unverified claims are downgraded." |
| Freelancer vs Client answers | Workspace interview answers are stored as Freelancer Drafts (`PROPOSED`); only Clarity Link / verified quotes become `CLIENT_CONFIRMED` | "Freelancer drafts stay separate from client Clarity Link confirmations" |
| Lock | Server-enforced (`HTTP 409` on `PATCH` and new Clarity Link `POST` after lock); revokes active Clarity Link | "Once locked, the server rejects direct edits and new Clarity Links (HTTP 409)" |
| History | Append-only `events[]` retaining previous → new values, deferrals, locks, and ScopeGuard checks | "Append-only decision history" |
| Clarity Link | 7-day expiry, 32-hex token, 410 after delete | stated as is |
| Misreads | Uncertain items are marked Unclear | One plain sentence in Security |

Never claim: testimonials, customer counts, logos, pricing or invented metrics. The one percentage on the page (readiness score) sits in a demo tagged "readiness score included".

## Accessibility and motion

- Nav: sticky, solid background, mobile drawer closes on Esc.
- FAQ: native buttons, `aria-expanded`, `aria-controls`, region labelled by its question. Enter and Space toggle.
- Old-vs-new flow: horizontal at 1024 and up, vertical at 768 and below.
- Reduced motion: reveals show immediately, status pulses respect reduced motion, and the Atlas intro does not play.

## Known limits

- The `#scope-atlas` detail panel has its own answer pills while Clarification uses `ClarityQuestionCard`. Both call `applyAnswer`.
- Dark theme was checked at 390px for the Clarification section only. The Atlas no-WebGL list fallback was not checked.
