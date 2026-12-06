# BriefReady — Backend Product Requirements Document (PRD)

## 1. Core Mission & Zero-Fabrication Standard
The backend is the enforcement layer for BriefReady's **Zero-Fabrication Scoping Firewall**. It guarantees that no LLM hallucination reaches the UI by pairing strict Gemini JSON `responseSchema` outputs with Zod validation and a deterministic server-side substring verifier.

## 2. Unified Functional Requirements (Deduplicated)

1. **Single Request Intake & Persistence:**
   - Accept one pasted (or short voice-dictated) client message (`10–10,000` characters) and store its verbatim original wording immutably.
2. **Five-Category Structured Extraction:**
   - Extract explicit `DELIVERABLE`, `FEATURE`, `CONSTRAINT`, `DATE`, and `RESPONSIBILITY` items whenever stated.
3. **Three-Tier Labeling & Verbatim Verification:**
   - Classify every point as `CONFIRMED`, `UNCLEAR`, or `MISSING`.
   - Every `CONFIRMED` and `UNCLEAR` item MUST include a verbatim quote verified via character offsets inside `rawMessage`. If a quote fails verification, downgrade or strip the fabricated claim rather than rendering unverified text.
4. **Vague-Term Flagging & Unsettled Decisions:**
   - Detect subjective terms (`modern`, `simple`, `ASAP`, `quick`, `cheap`, etc.) with exact quotes and risk explanations.
   - Surface critical **Unsettled Decisions** omitted by the request (e.g., content ownership, revision rounds, budget cap, definition of done).
5. **Fact-Only Brief & Deliverables Checklist:**
   - Build an editable project brief and checklist containing only confirmed facts; all unresolved fields emit explicit `"To be confirmed"` markers.
6. **Prioritized Clarifying Questions:**
   - Generate a concise list of clarifying questions ranked `HIGH`, `MEDIUM`, or `LOW`, mapped to structured input types (`date_picker`, `option_pills`, `binary_toggle`, `text`).
7. **Interactive Clarity Link (`/c/:token`) — Round 2:**
   - Generate a 256-bit cryptographic token scoped strictly to `UNCLEAR` and `MISSING` items.
   - Auto-expire after 7 days, enforce per-link rate limiting, sync client answers back to the parent brief automatically, tag items with `[Clarity Link]`, recompute Scope Readiness `%`, and lock the link into a read-only receipt.
8. **Multi-Language & Speech-to-Text Support:**
   - Auto-detect or accept language hints (EN, TA, HI, ES, FR, DE, AR, etc.).
   - Keep `verbatimQuote` strictly in the **source language** for deterministic substring matching; optionally attach `translatedGloss` in `outputLanguage`.
   - Provide an optional short-audio transcription endpoint (`<= 60s`) for browsers lacking Web Speech API.
9. **Baseline Lock & Scope Creep Guard — Round 3:**
   - Store immutable JSONB baseline snapshots when the user locks a brief.
   - Diff mid-project client messages against the locked snapshot, returning `IN_SCOPE`, `GREY_AREA`, or `OUT_OF_SCOPE` verdicts with dual quotes and a draft Change-Order reply card.

## 3. Non-Functional & Privacy Requirements
- **Paid-Tier API Privacy:** All Gemini API calls use the paid API tier so client messages are excluded from model training.
- **Data Deletion:** Users can permanently delete any brief (cascading to Clarity Links, provenance logs, and snapshots) at any time.
- **Human-in-the-Loop:** Backend never sends emails/messages automatically; all outputs are returned for explicit human review.

## 4. Strict Scope Exclusions
- No automated full SRS or database schema generation.
- No long meeting / live call audio processing (`> 60s` audio rejected with `400`).
- No third-party WhatsApp/Slack/CRM webhook bots or client OAuth accounts.
