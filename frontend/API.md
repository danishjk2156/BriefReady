# BriefReady — Frontend API Integration Contract

Base URL is configured via `NEXT_PUBLIC_API_BASE_URL` (e.g., `http://localhost:4000/api`).
All requests send `Content-Type: application/json` and include credentials (`credentials: 'include'`) for lightweight freelancer session cookies.

## 1. Screen-to-Endpoint Mapping

| Screen / Route | Method | Endpoint | Purpose |
| :--- | :--- | :--- | :--- |
| `/` (Intake) | `POST` | `/briefs/audit` | Run Gemini Three-Tier Audit + deterministic substring verifier |
| `/` (Mic Fallback) | `POST` | `/speech/transcribe` | Transcribe short audio blob (<= 60s) when Web Speech API is unavailable |
| `/brief/[id]` | `GET` | `/briefs/:id` | Fetch full brief, checklist, questions, provenance & live Clarity status |
| `/brief/[id]` | `PATCH` | `/briefs/:id` | Save inline freelancer edits (appends `[Manual Edit]` provenance) |
| `/brief/[id]` | `POST` | `/briefs/:id/clarity-link` | Generate cryptographic 7-day `/c/:token` Clarity Link |
| `/brief/[id]` | `POST` | `/briefs/:id/lock` | Lock immutable Baseline Snapshot for quoting & Scope Creep Guard |
| `/brief/[id]` | `DELETE` | `/briefs/:id` | Permanently delete brief & revoke active Clarity Links |
| `/c/[token]` | `GET` | `/clarity/:token` | Load no-login client micro-form or read-only receipt |
| `/c/[token]` | `POST` | `/clarity/:token/submit` | Submit client answers, update brief live, lock link into receipt |
| `/brief/[id]/guard` | `POST` | `/briefs/:id/scope-check` | Round 3: Diff mid-project client message vs locked baseline |

## 2. Core TypeScript Interfaces (`src/types/brief.ts`)

```ts
export type ItemCategory =
  | 'DELIVERABLE'
  | 'FEATURE'
  | 'CONSTRAINT'
  | 'DATE'
  | 'RESPONSIBILITY';

export type AuditTier = 'CONFIRMED' | 'UNCLEAR' | 'MISSING';
export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type ProvenanceSource = 'Original Request' | 'Clarity Link' | 'Manual Edit' | 'Change Order';

export interface AuditItem {
  id: string;
  category: ItemCategory;
  label: string;
  value: string; // "To be confirmed" when tier === 'MISSING'
  tier: AuditTier;
  verbatimQuote?: string | null; // Always in original source language
  translatedGloss?: string | null; // Optional English gloss for non-English inputs
  verifiedOffset?: { start: number; end: number } | null;
  vagueTerm?: string | null;
  provenance: {
    source: ProvenanceSource;
    timestamp: string;
  };
}

export interface UnsettledDecision {
  id: string;
  topic: string;
  whyItMatters: string;
  relatedItemId?: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  isConfirmed: boolean; // False => displays "To be confirmed"
  completed: boolean;
}

export interface ClientQuestion {
  id: string;
  itemId: string;
  priority: PriorityLevel;
  question: string;
  quotedContext?: string | null;
  inputType: 'date_picker' | 'option_pills' | 'binary_toggle' | 'text';
  options?: string[];
}

export interface BriefDetail {
  id: string;
  title: string;
  rawMessage: string;
  detectedLanguage: string;
  outputLanguage: string;
  readinessScore: number; // 0-100
  isLocked: boolean;
  lockedAt?: string | null;
  items: AuditItem[];
  vagueTerms: { term: string; quote: string; risk: string }[];
  unsettledDecisions: UnsettledDecision[];
  checklist: ChecklistItem[];
  questions: ClientQuestion[];
  activeClarityLink?: {
    token: string;
    url: string;
    status: 'ACTIVE' | 'SUBMITTED' | 'EXPIRED' | 'REVOKED';
    expiresAt: string;
  } | null;
}
```

## 3. Sample Request & Response Shapes

### `POST /api/briefs/audit`
```json
// Request
{
  "rawMessage": "Need a modern portfolio website ASAP with 5 pages and contact form.",
  "sourceLanguage": "auto",
  "outputLanguage": "en",
  "inputMethod": "paste"
}
```
Returns `201 Created` with full `BriefDetail` JSON.

### `POST /api/clarity/:token/submit`
```json
// Request
{
  "answers": [
    { "itemId": "itm_2", "value": "2026-12-20", "isCustom": false },
    { "itemId": "itm_3", "value": "Client provides all copy and images", "isCustom": false }
  ]
}
```
Returns `200 OK` with `{ "status": "SUBMITTED", "submittedAt": "...", "receipt": [...] }`.

## 4. Auth & Token Handling
- **Freelancer Workspace:** Uses an anonymous `HttpOnly` session cookie (`br_session`) set automatically on first audit creation—no login wall required.
- **Clarity Link (`/c/[token]`):** Zero login. Authorization is strictly scoped to the high-entropy cryptographic `:token` in the URL.

## 5. HTTP Error Handling Rules
| Status | Frontend Behavior |
| :--- | :--- |
| `400 Bad Request` | Highlight invalid field inline; never erase the user's pasted text. |
| `404 Not Found` | Render clean "Brief Not Found" state with button to start a new audit. |
| `410 Gone` | On `/c/[token]`, display "Clarity Link Expired or Revoked" card advising client to request a new link. |
| `429 Too Many Requests` | Show non-blocking toast with retry countdown from `Retry-After` header. |
| `502 / 504` | Show "Audit timed out" recovery card with one-click **Retry Audit** button. |
