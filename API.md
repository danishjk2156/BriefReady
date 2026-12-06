# BriefReady — Backend API Specification

Base Path: `/api`
Content-Type: `application/json` (except `POST /api/speech/transcribe` which accepts `multipart/form-data`).

## 1. Authentication & Security
- **Freelancer Session:** Anonymous `HttpOnly`, `SameSite=Lax` cookie (`br_session`, UUIDv4) automatically issued on `POST /api/briefs/audit` to scope edit/delete access without requiring signup.
- **Clarity Link Token:** 32-byte (`crypto.randomBytes(32).toString('base64url')`) URL token. No login required.
- **Rate Limits:**
  - `POST /api/briefs/audit`: `10 requests / 15 min` per IP.
  - `POST /api/clarity/:token/submit`: `5 requests / 10 min` per IP + single successful submission lock.

---

## 2. Endpoints

### 2.1 `POST /api/briefs/audit`
Runs Gemini Three-Tier Audit + Zod validation + deterministic substring verifier and persists the brief.

**Request Body:**
```json
{
  "rawMessage": "Hey! Need a modern portfolio website ASAP with 5 pages and a contact form.",
  "sourceLanguage": "auto",
  "outputLanguage": "en",
  "inputMethod": "paste"
}
```

**Response (`201 Created`):**
```json
{
  "id": "brf_9xK2mP8q",
  "title": "5-Page Portfolio Website",
  "rawMessage": "Hey! Need a modern portfolio website ASAP with 5 pages and a contact form.",
  "detectedLanguage": "en",
  "outputLanguage": "en",
  "readinessScore": 33,
  "isLocked": false,
  "items": [
    {
      "id": "itm_1",
      "category": "DELIVERABLE",
      "label": "5-page portfolio website with contact form",
      "value": "5-page portfolio website with contact form",
      "tier": "CONFIRMED",
      "verbatimQuote": "portfolio website ... with 5 pages and a contact form",
      "translatedGloss": null,
      "verifiedOffset": { "start": 19, "end": 72 },
      "vagueTerm": null,
      "provenance": { "source": "Original Request", "timestamp": "2026-12-05T12:00:00Z" }
    },
    {
      "id": "itm_2",
      "category": "DATE",
      "label": "Target launch date",
      "value": "To be confirmed",
      "tier": "UNCLEAR",
      "verbatimQuote": "ASAP",
      "verifiedOffset": { "start": 37, "end": 41 },
      "vagueTerm": "ASAP",
      "provenance": { "source": "Original Request", "timestamp": "2026-12-05T12:00:00Z" }
    },
    {
      "id": "itm_3",
      "category": "RESPONSIBILITY",
      "label": "Copywriting & portfolio image ownership",
      "value": "To be confirmed",
      "tier": "MISSING",
      "verbatimQuote": null,
      "verifiedOffset": null,
      "vagueTerm": null,
      "provenance": { "source": "Original Request", "timestamp": "2026-12-05T12:00:00Z" }
    }
  ],
  "vagueTerms": [
    { "term": "modern", "quote": "modern portfolio website", "risk": "Subjective visual expectation without reference links." },
    { "term": "ASAP", "quote": "website ASAP", "risk": "No fixed deadline; risks rush-fee disputes." }
  ],
  "unsettledDecisions": [
    { "id": "dec_1", "topic": "Asset Ownership", "whyItMatters": "Unstated whether client or freelancer supplies copy and photos." }
  ],
  "checklist": [
    { "id": "chk_1", "text": "Build 5-page portfolio website", "isConfirmed": true, "completed": false },
    { "id": "chk_2", "text": "Implement contact form", "isConfirmed": true, "completed": false },
    { "id": "chk_3", "text": "Target launch date: To be confirmed", "isConfirmed": false, "completed": false }
  ],
  "questions": [
    {
      "id": "q_1",
      "itemId": "itm_2",
      "priority": "HIGH",
      "question": "What exact calendar date do you need the website launched?",
      "quotedContext": "ASAP",
      "inputType": "date_picker"
    },
    {
      "id": "q_2",
      "itemId": "itm_3",
      "priority": "HIGH",
      "question": "Who will provide the website text copy and portfolio images?",
      "quotedContext": null,
      "inputType": "option_pills",
      "options": ["Client provides all", "Freelancer writes/sources", "Mix of both"]
    }
  ],
  "activeClarityLink": null
}
```

---

### 2.2 `GET /api/briefs/:id`
Returns the full `BriefDetail` object including live `activeClarityLink` status and updated `readinessScore`.

### 2.3 `PATCH /api/briefs/:id`
Updates editable brief items, checklist items, or questions. Rejects edits with `409 Conflict` if `isLocked === true`. Appends a `[Manual Edit]` row to `provenance_logs`.

### 2.4 `DELETE /api/briefs/:id`
Hard-deletes the brief and cascades deletion to Clarity Links, provenance logs, and snapshots. Returns `204 No Content`.

### 2.5 `POST /api/briefs/:id/clarity-link`
Generates a cryptographic token scoped strictly to current `UNCLEAR` and `MISSING` items (expires in 7 days).
- **Response (`201 Created`):** `{ "token": "...", "url": "https://.../c/...", "expiresAt": "...", "questionCount": 2 }`

### 2.6 `GET /api/clarity/:token`
- If `ACTIVE`: returns `{ "status": "ACTIVE", "briefTitle": "...", "expiresAt": "...", "questions": [...] }`.
- If `SUBMITTED`: returns `{ "status": "SUBMITTED", "submittedAt": "...", "receipt": [...] }` (read-only).
- If expired (`> 7d`) or revoked: returns `410 Gone`.

### 2.7 `POST /api/clarity/:token/submit`
Validates answers, promotes answered items to `CONFIRMED` with `[Clarity Link]` provenance, recalculates `readinessScore`, and marks the link `SUBMITTED` atomically inside a PostgreSQL transaction.

### 2.8 `POST /api/speech/transcribe`
Accepts `multipart/form-data` (`audio` file `<= 60s` / `<= 5MB`, optional `languageHint`). Returns `{ "transcript": "...", "detectedLanguage": "..." }`.

### 2.9 Round 3 Endpoints
- `POST /api/briefs/:id/lock`: Freezes current brief into an immutable `baseline_snapshots` row (`201 Created`).
- `POST /api/briefs/:id/scope-check`: Accepts `{ "newMessage": "..." }`, diffs against locked snapshot, returns `{ "verdicts": [...], "changeOrderReply": "..." }`.

---

## 3. Standard Error Response Shape
```json
{
  "error": {
    "code": "CLARITY_LINK_EXPIRED",
    "message": "This Clarity Link expired after 7 days. Please ask your freelancer for a new link.",
    "details": null
  }
}
```
| HTTP Code | Meaning |
| :--- | :--- |
| `400` | Zod validation failed (empty text, >10k chars, audio >60s) |
| `403` | Session cookie does not own this brief |
| `404` | Brief or token not found |
| `409` | Attempted to edit a locked brief or resubmit a locked Clarity Link |
| `410` | Clarity Link expired or revoked |
| `429` | Rate limit exceeded |
| `502 / 504` | Gemini upstream error or timeout after retry |
