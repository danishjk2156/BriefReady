# BriefReady — Database Schema (PostgreSQL + JSONB)

PostgreSQL is used with structured `JSONB` columns to store flexible audit payloads, immutable locked baseline snapshots, and append-only provenance logs.

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    BRIEFS ||--o{ CLARITY_LINKS : generates
    BRIEFS ||--o{ PROVENANCE_LOGS : tracks
    BRIEFS ||--o{ BASELINE_SNAPSHOTS : locks

    BRIEFS {
        text id PK
        text session_id
        text title
        text raw_message
        text detected_language
        text output_language
        int readiness_score
        boolean is_locked
        jsonb audit_payload
        timestamptz created_at
        timestamptz updated_at
    }

    CLARITY_LINKS {
        text token PK
        text brief_id FK
        text status
        jsonb scoped_questions
        jsonb client_answers
        timestamptz expires_at
        timestamptz submitted_at
        timestamptz created_at
    }

    PROVENANCE_LOGS {
        bigserial id PK
        text brief_id FK
        text item_id
        text source_tag
        text previous_value
        text new_value
        timestamptz created_at
    }

    BASELINE_SNAPSHOTS {
        text id PK
        text brief_id FK
        text sha256_hash
        jsonb frozen_payload
        timestamptz locked_at
    }
```

## 2. SQL DDL (`migrations/001_init.sql`)

```sql
CREATE TABLE briefs (
    id                TEXT PRIMARY KEY,
    session_id        TEXT NOT NULL,
    title             TEXT NOT NULL,
    raw_message       TEXT NOT NULL,
    detected_language TEXT NOT NULL DEFAULT 'en',
    output_language   TEXT NOT NULL DEFAULT 'en',
    readiness_score   INTEGER NOT NULL DEFAULT 0 CHECK (readiness_score BETWEEN 0 AND 100),
    is_locked         BOOLEAN NOT NULL DEFAULT FALSE,
    audit_payload     JSONB NOT NULL, -- items, vagueTerms, unsettledDecisions, checklist, questions
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_briefs_session_id ON briefs(session_id);

CREATE TABLE clarity_links (
    token             TEXT PRIMARY KEY,
    brief_id          TEXT NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
    status            TEXT NOT NULL DEFAULT 'ACTIVE'
                      CHECK (status IN ('ACTIVE', 'SUBMITTED', 'EXPIRED', 'REVOKED')),
    scoped_questions  JSONB NOT NULL,
    client_answers    JSONB,
    expires_at        TIMESTAMPTZ NOT NULL,
    submitted_at      TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_clarity_links_brief_id ON clarity_links(brief_id);

CREATE TABLE provenance_logs (
    id                BIGSERIAL PRIMARY KEY,
    brief_id          TEXT NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
    item_id           TEXT NOT NULL,
    source_tag        TEXT NOT NULL
                      CHECK (source_tag IN ('Original Request', 'Clarity Link', 'Manual Edit', 'Change Order')),
    previous_value    TEXT,
    new_value         TEXT NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_provenance_brief_id ON provenance_logs(brief_id);

CREATE TABLE baseline_snapshots (
    id                TEXT PRIMARY KEY,
    brief_id          TEXT NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
    sha256_hash       TEXT NOT NULL,
    frozen_payload    JSONB NOT NULL,
    locked_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_snapshots_brief_id ON baseline_snapshots(brief_id);
```

## 3. Transactional Guarantees
- **Clarity Link Submission (`POST /api/clarity/:token/submit`):** Executes inside a single `BEGIN ... COMMIT` transaction using `SELECT ... FOR UPDATE` on `clarity_links` so concurrent double-submissions are impossible.
- **Hard Deletion (`DELETE /api/briefs/:id`):** `ON DELETE CASCADE` guarantees complete removal of all client data, links, provenance logs, and snapshots.
