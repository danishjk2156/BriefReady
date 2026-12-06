# BriefReady Roadmap

## Phase 1: Core Audit Engine & Verbatim Verification
- **Status**: Complete
- Deterministic Unicode NFC substring quote verifier (`verifyAuditQuotes`)
- PostgreSQL schema (`001_init.sql`: `briefs`, `clarity_links`, `provenance_logs`) and `PostgresBriefRepository`

## Phase 2: Multimodal Intake & 3-Language Speech-to-Text
- **Status**: Complete
- `POST /api/attachments/extract` supporting PDF (`pdf-parse`), DOCX (`mammoth`), TXT, and screenshot OCR (`gemma-4-31b-it`)
- `POST /api/stt/transcribe` (`en-IN`, `ta-IN`, `hi-IN`) via Sarvam AI with Web Speech fallback (`NEXT_PUBLIC_ENABLE_VOICE_FALLBACK=true`)

## Phase 3: Live SSE Streaming & Provenance Logs
- **Status**: Complete
- `POST /api/briefs/audit/stream` with live chunk/status SSE events and post-stream persistence
- Provenance tags (`Original Request`, `Manual Edit`, `Clarity Link`, `Freelancer Draft`, `Change Order`)

## Phase 4: Interactive 3-Language Clarity Link (`/c/:token`)
- **Status**: Complete
- Pre-translated `en` / `ta` / `hi` unresolved questions scoped strictly to `UNCLEAR` / `MISSING` items
- No-login mobile micro-form with structured controls, read-only receipt locking, and real-time sync

## Phase 5: Production Frontend & Scope Creep Guard Integration
- **Status**: Complete
- Next.js 15 frontend from `briefready-production.zip` placed directly in `frontend/`
- Upgraded Express backend (`GET /api/briefs`, `POST /api/briefs/:id/lock`, `POST /api/briefs/:id/scope-check`, `GET /api/briefs/:id/scope-checks`, `POST /api/briefs/:id/followups`)
- Full frontend <-> backend API wiring via `NEXT_PUBLIC_API_BASE_URL` and `BACKEND_URL` rewrite

---

## Milestone v2.0: Claude-Style Multi-Chat Workspace, Continuous Brief Engine & `.docx` Export

### Phase 6: 6 Demo Bug Fixes (Zero-Bug Baseline)
- **Status**: Complete
- Enforce `CONFIRMED` items never render `"To be confirmed"` (both extraction & card UI)
- Transparent Readiness v2 penalty breakdown tooltip (`basePercent - 15×Crit - 5×Warn = finalScore`)
- Separate single-clause `UNVERIFIABLE_DONE` warnings from `[1A / 1B]` paired collision spans in `SourceMessagePane`
- Hide duplicate `"Other"` pills & pill-builder chrome on date-picker cards; add `"Answered X of Y"` momentum bar + clean topic headers + non-overlapping bottom footer on `/c/:token`
- Ignore conversational greetings/pleasantries (`"Hey quick update"`, sign-offs) in Scope Creep Guard (`evaluateScopeDiff`)

### Phase 7: Projects & Multi-Chat Database Schema + Express APIs
- **Status**: Complete
- SQL migration `004_workspace_projects.sql` adding `projects`, `chats`, `messages`, and linking `clarity_links.project_id`
- `FileBriefRepository` & `PostgresBriefRepository` project/chat/message store parity with backward-compatible `/api/briefs/*`
- Express endpoints: `GET/POST /api/projects`, `GET/PATCH/DELETE /api/projects/:projectId`, `POST /api/projects/:projectId/chats`, `GET /api/projects/:projectId/chats/:chatId/messages`, `POST /api/projects/:projectId/lock`, `POST /api/projects/:projectId/clarity/publish`

### Phase 8: Continuous Chat-to-Brief Patch Engine & Real `.docx` Export
- **Status**: Complete
- `POST /api/projects/:projectId/chats/:chatId/message` routing across Mode A (Initial Audit), Mode B (Draft Continuous JSON Patch via `deepseek-v4-flash` + Zod 4 `z.toJSONSchema()` + deterministic verifier/linter + `[Superseded]` provenance), and Mode C (Locked Scope Creep Guard)
- Install `docx` and build `backend/src/services/docxExport.service.ts` + `GET /api/projects/:projectId/export/docx` using `Packer.toBuffer()` cleanly (separate `Paragraph` elements, no raw `\n` inside `TextRun`)

### Phase 9: 3-Zone Claude-Style Workspace (`/workspace/[projectId]`) & Smooth Slide-Over
- **Status**: Complete
- `ProjectSidebar`, `ChatCanvas` (`EmptyChatStarter`, `MessageStream`, `ChatComposer` with Dictate + OCR + Auto->EN), and animated `BriefSlideOverPanel` (`Esc` close, emerald change highlight pulse)
- 3 clean right-panel tabs: `Brief (.docx)` (inline editable paper canvas), `Clarify (N)` (live editable question & pill editor + `Publish & Share Clarity Link`), and `3D Atlas` (embedded Three.js Scope Atlas) + sticky 3-button footer (`Download .docx`, `Lock Baseline`, `Clarity Link`)

### Phase 10: Command Center Integration, Live Clarity Sync & End-to-End Verification
- **Status**: Complete (Unit/Build Verified; restart live `:4000`/`:3000` processes for live browser walkthrough)
- Wire Command Center (`/dashboard`) and `/start` CTAs to `/workspace/[projectId]` & `/workspace/new` (keeping `/` and `/start` untouched)
- Verify 5-second Clarity Link live sync pushes `system` message into active chat + increments brief `version`
- Full backend + frontend builds, Vitest suites, and live Playwright 3-zone workspace + `.docx` download verification
