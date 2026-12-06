# BriefReady — Frontend Product Requirements Document (PRD)

## 1. Product Overview
Standard AI assistants fail at project scoping because they silently invent plausible details to fill in missing requirements. **BriefReady** enforces a strict **Zero-Fabrication Scoping Firewall**: every requirement is anchored to verifiable client wording, vague terms are flagged, unresolved items are explicitly marked `To be confirmed`, and gaps are closed in ~60 seconds via a zero-login mobile **Clarity Link**.

## 2. Target Users
- **Independent Freelancers (Primary):** Solo web developers, UI/UX designers, no-code builders, and copywriters who receive informal chat/email requests and risk unpaid scope creep.
- **Small Agencies & Studios (Primary):** Founders, project leads, and account managers (2–15 people) needing a standardized, verifiable scope baseline before issuing fixed-fee quotes.
- **Independent Consultants & Internal Service Teams (Secondary):** Advisors and in-house teams turning vague requests into verified deliverable boundaries.

## 3. Unified Core & Round 2 Features (Deduplicated)

### 3.1 Single Pasted Request & Side-by-Side Trace
- Accepts one pasted (or short voice-dictated) client project request as the core input (10–10,000 characters).
- Keeps the verbatim original client wording pinned side-by-side alongside the structured audit panel on desktop (`>= 1024px`) and via a sticky tab on mobile.
- Hovering or selecting any Confirmed or Unclear audit item highlights its exact verbatim substring inside the pinned source pane.

### 3.2 Structured 5-Category Extraction & Three-Tier Labeling
Extracts explicit details across five categories whenever stated:
1. **Deliverables**
2. **Features**
3. **Constraints**
4. **Dates**
5. **Responsibilities**

Labels every extracted point into one of three tiers:
- **Confirmed:** Backed by a server-verified verbatim quote from the client message.
- **Unclear:** Cites the exact client phrase and flags subjective or vague terms (e.g., `"modern"`, `"simple"`, `"ASAP"`, `"fast"`, `"clean"`).
- **Missing:** Explicitly marked `To be confirmed` with zero fabricated assumptions.

### 3.3 Vague-Term Flagging & Unsettled Decisions
- Surfaces a dedicated list of flagged vague terms paired with why each term is risky to quote.
- Identifies critical **Unsettled Decisions** that the client's request leaves open (e.g., asset ownership, revision limits, hosting responsibility, acceptance criteria).

### 3.4 Editable Fact-Only Brief & Deliverables Checklist
- Generates an editable project brief and interactive deliverables checklist using **only confirmed details**.
- All unresolved fields display explicit `To be confirmed` badges.
- Inline edits by the freelancer append a `[Manual Edit]` provenance tag with a timestamp.

### 3.5 Short, Prioritized, Copyable Client Questions
- Produces a short, priority-ranked (`HIGH`, `MEDIUM`, `LOW`) list of clarifying questions derived strictly from Unclear and Missing items.
- Users can edit, reorder, or copy the entire question list in one click to paste into email/WhatsApp.

### 3.6 Interactive Clarity Link (`/c/:token`) — Round 2 Improvement 1
- One-click **Generate Clarity Link** creates a unique, cryptographic, no-login mobile micro-form scoped strictly to Unclear and Missing items.
- Maps each item to structured controls (calendar date pickers, option pills, binary toggles) — **always paired with a custom text fallback** so clients are never boxed in.
- Displays the client's original quoted wording for Unclear items for context.
- Upon submission (~60 seconds), the link converts into an immutable **Read-Only Receipt**, and the freelancer's workspace updates in real time.

### 3.7 Scope Readiness Meter & Provenance Trail — Round 2/3 Improvement 3
- Live readiness gauge computed deterministically:
  `Scope Readiness (%) = round((Confirmed / (Confirmed + Unclear + Missing)) * 100)`
- Every brief item carries immutable, timestamped origin tags: `[Original Request]`, `[Clarity Link]`, `[Manual Edit]`, or `[Change Order]`.
- Freelancers can lock an immutable **Baseline Snapshot** once ready to quote.

### 3.8 Cursor Feature: Speech-to-Text Intake
- Microphone button integrated inside the intake textarea footer.
- Uses the browser **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) for zero-latency live dictation, with an optional short-audio fallback to `POST /api/speech/transcribe` on unsupported browsers.
- Shows live pulsing recording indicator, interim transcript preview, and Stop/Clear controls.
- Guardrail: Strictly capped to short dictated request snippets (max 60 seconds) — **not** long meeting recordings.

### 3.9 Cursor Feature: Multi-Language Support
- Accepts client messages in multiple languages: Auto-Detect, English (`en`), Tamil (`ta`), Hindi (`hi`), Spanish (`es`), French (`fr`), German (`de`), and Arabic (`ar`).
- Applies `dir="auto"` on source message containers and textareas for automatic Right-to-Left (RTL) rendering.
- **Zero-Fabrication Rule for Non-English Input:** Verbatim quotes ALWAYS remain in the client's original language so deterministic substring verification succeeds; an optional translated gloss is displayed underneath for the freelancer.
- Freelancer can choose whether clarifying questions and the Clarity Link render in the client's detected language or English.

### 3.10 Mid-Project Scope Creep Guard (`/brief/:id/guard`) — Round 3
- Freelancer pastes a mid-project client message; BriefReady diffs it against the locked baseline snapshot.
- Classifies each requested item as `In-Scope`, `Grey Area`, or `Out-of-Scope` with dual-quote proof (new message quote + locked brief quote).
- Drafts a polite, copyable **Change-Order Reply Card** (always human-reviewed, never auto-sent).

## 4. Pages & Routes
| Route | Page | Primary Audience | Auth |
| :--- | :--- | :--- | :--- |
| `/` | Intake & Audit Landing | Freelancer / Agency | None (Session Cookie) |
| `/brief/[id]` | Split-Pane Audit Workspace | Freelancer / Agency | Session |
| `/c/[token]` | Client Clarity Link & Receipt | Client (Mobile-First) | Cryptographic Token (7d expiry) |
| `/brief/[id]/guard` | Scope Creep Guard (Round 3) | Freelancer / Agency | Session |

## 5. Interactive States & Form Validation
- **Loading States:** Shimmer skeletons during `POST /api/briefs/audit` with step status text ("Extracting facts...", "Verifying verbatim quotes...").
- **Empty States:** Intake page displays 3 one-click sample messy client prompts (English website, Tamil-English mix, Mobile MVP).
- **Error States:**
  - `400`: Inline validation error beneath textarea (never clears typed text).
  - `410`: Dedicated "Clarity Link Expired or Revoked" screen on `/c/[token]`.
  - `429`: Rate-limit toast with retry countdown.
  - `502 / 504`: "Audit Timed Out" recovery card with one-click **Retry Audit** button.
- **Validation Rules:**
  - Raw message: required, trimmed length `10` to `10,000` characters.
  - Clarity Link submit: at least one answer or explicit confirmation required per open item (either structured option or custom text).

## 6. Responsive Breakpoints
- **Desktop (`>= 1024px`):** Side-by-side split-pane workspace (`380px` sticky source pane + fluid audit pane).
- **Tablet & Mobile (`< 1024px`):** Stacked workspace with sticky top tab switcher (`Original Request` | `Audit & Brief` | `Questions`).
- **Clarity Link (`/c/[token]`):** Mobile-first centered single column (`max-width: 640px`), minimum `44x44px` tap targets.

## 7. Out of Scope (Strict Exclusions)
- **Full SRS or Database Schema Generation:** Excluded because auto-generating technical specs introduces unstated assumptions, violating zero-fabrication.
- **Long Meeting / Live Call Audio Transcription:** Excluded due to latency, multilingual noise, and bloat. Voice input is strictly for short dictated requests.
- **WhatsApp / Slack / CRM Bot Integrations:** Deferred to preserve zero-integration, universal copy-paste simplicity.
- **Client Account Registration / OAuth:** Clients must never be required to log in to complete a Clarity Link.
