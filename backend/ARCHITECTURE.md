# BriefReady — Backend Architecture & Verification Pipeline

## 1. Layered Service Architecture
1. **HTTP & Security Layer (`routes/`, `middleware/`):**
   - Validates payloads with Zod, enforces IP/token rate limits, manages anonymous `br_session` cookies, and normalizes errors.
2. **AI Orchestration Layer (`services/geminiAudit.service.ts`, `scopeGuard.service.ts`):**
   - Calls Google Gemini API (`gemini-3.8-flash` via `@google/genai`) on the paid tier with strict JSON `responseSchema`, `temperature: 0.1`, and automatic 1x retry + timeout (`15s`) handling.
3. **Deterministic Guardrail Layer (`services/substringVerifier.ts`):**
   - Verifies every AI-extracted quote against the exact source string before persistence or UI rendering.
4. **Persistence Layer (`db/`):**
   - PostgreSQL `JSONB` for structured briefs, atomic Clarity Link sync, append-only provenance logs, and SHA-256 hashed baseline snapshots.

## 2. Two-Stage Zero-Hallucination Pipeline

```mermaid
sequenceDiagram
    participant U as Frontend
    participant API as Backend API
    participant G as Gemini API (Paid Tier)
    participant V as Substring Verifier
    participant DB as PostgreSQL

    U->>API: POST /api/briefs/audit (rawMessage, langs)
    API->>G: Prompt + Strict JSON responseSchema
    G-->>API: Structured JSON (items, vagueTerms, decisions, checklist, questions)
    API->>V: Verify every Confirmed/Unclear verbatimQuote
    V-->>API: Verified {start, end} offsets (or downgrade unverified items)
    API->>DB: Save Brief + Initial [Original Request] Provenance
    DB-->>API: Saved Brief
    API-->>U: 201 Created (Verified BriefDetail)
```

### Deterministic Substring Verifier Algorithm (`substringVerifier.ts`)
1. **Exact Match Pass:** Search for `verbatimQuote` directly in `rawMessage`. If found, attach exact `{ start, end }` character offsets.
2. **Normalized Pass:** Normalize smart quotes (`“`/`”` -> `"`), collapse repeated whitespace, and perform case-insensitive matching while mapping indices back to `rawMessage`.
3. **Failure Policy (Zero-Fabrication Guard):**
   - If a `CONFIRMED` item's quote cannot be verified in `rawMessage`, it is **never** passed through as confirmed—it is downgraded to `UNCLEAR` (flagged for human review) or dropped if completely ungrounded.
   - Missing items MUST have `value: "To be confirmed"` and `verbatimQuote: null`.

## 3. Scope Readiness Formula (Server-Authoritative)
```ts
export function computeReadinessScore(items: { tier: AuditTier }[]): number {
  const total = items.length;
  if (total === 0) return 0;
  const confirmed = items.filter((i) => i.tier === 'CONFIRMED').length;
  return Math.round((confirmed / total) * 100);
}
```

## 4. Clarity Link Lifecycle
1. **Creation:** Generates 256-bit `base64url` token; sets `expires_at = NOW() + INTERVAL '7 days'`; snapshots only `UNCLEAR` and `MISSING` questions.
2. **Submission:** Verifies `status === 'ACTIVE'` and `NOW() < expires_at`; updates parent brief items to `CONFIRMED`, inserts `[Clarity Link]` rows in `provenance_logs`, updates `readiness_score`, and flips link status to `SUBMITTED` (read-only receipt).
3. **Expiry / Revocation:** Any expired or revoked link returns `410 Gone`.
