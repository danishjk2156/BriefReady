# BriefReady — Frontend Architecture

## 1. Directory Layout (Next.js App Router)

```text
frontend/
├── src/
│   ├── app/
│   │   ├── layout.tsx                  # Root layout: Inter & JetBrains Mono fonts, ThemeProvider, Toaster
│   │   ├── globals.css                 # Tailwind directives + Light/Dark CSS variables from DESIGN.md
│   │   ├── page.tsx                    # Intake page (Paste + Voice Mic + Language Selector + Samples)
│   │   ├── brief/
│   │   │   └── [id]/
│   │   │       ├── page.tsx            # Split-Pane Audit Workspace, Brief, Checklist, Questions & Meter
│   │   │       └── guard/
│   │   │           └── page.tsx        # Round 3: Scope Creep Guard
│   │   └── c/
│   │       └── [token]/
│   │           └── page.tsx            # No-Login Mobile Clarity Link Form & Read-Only Receipt
│   ├── components/
│   │   ├── ui/                         # Button, Card, Modal, StatusBadge, ProgressBar, Toast
│   │   ├── intake/                     # VoiceInputButton, LanguageSelector, SamplePromptChips
│   │   ├── workspace/                  # SourceMessagePane, AuditItemCard, UnsettledDecisionsPanel,
│   │   │                               # DeliverablesChecklist, PrioritizedQuestionsList,
│   │   │                               # ScopeReadinessMeter, ClarityLinkModal
│   │   ├── clarity/                    # ClarityQuestionCard, ReceiptSummary, ExpiredLinkView
│   │   └── guard/                      # ScopeDiffCard, ChangeOrderReplyCard (Round 3)
│   ├── hooks/
│   │   ├── useBriefSync.ts             # SWR polling hook (5s interval while Clarity Link is ACTIVE)
│   │   ├── useSpeechToText.ts          # Web Speech API + MediaRecorder fallback hook
│   │   └── useQuoteHighlight.ts        # Bidirectional hover state between AuditItemCard & SourceMessagePane
│   ├── lib/
│   │   ├── apiClient.ts                # Typed fetch wrapper normalizing API errors
│   │   ├── readiness.ts                # Pure readiness formula & counts helper
│   │   ├── clipboard.ts                # Copy formatted questions / brief markdown to clipboard
│   │   └── i18n.ts                     # Supported language list, RTL codes, UI labels
│   └── types/
│       └── brief.ts                    # Shared TypeScript interfaces matching backend Zod schemas
├── .env.local
├── next.config.ts
└── tailwind.config.ts
```

## 2. State Management Strategy
- **Server State (`SWR`):** `useBriefSync(briefId)` fetches `GET /api/briefs/:id`. When `activeClarityLink?.status === 'ACTIVE'`, SWR enables `refreshInterval: 5000` so client submissions update the freelancer's workspace and Scope Readiness Meter live without a manual reload. Once `SUBMITTED` or `isLocked`, polling stops automatically.
- **UI State (React Local State / Context):**
  - `ThemeContext` manages Light/Dark mode persisted in `localStorage`.
  - `hoveredQuoteRange` state in `/brief/[id]` links hovering an `AuditItemCard` on the right to highlighting exact character offsets (`start`..`end`) inside `SourceMessagePane` on the left.
  - Optimistic updates on inline brief/checklist edits using SWR `mutate()` with rollback on error.

## 3. Verbatim Quote Highlighting Pattern
1. The backend returns verified `verifiedOffset: { start, end }` indices against `rawMessage`.
2. `SourceMessagePane` slices `rawMessage` into `[before, highlighted, after]` when an item is hovered/focused, ensuring zero regex mismatch and 100% safe React rendering (no `dangerouslySetInnerHTML`).

## 4. Speech-to-Text Execution Pattern
1. `useSpeechToText` checks `window.SpeechRecognition || window.webkitSpeechRecognition`.
2. If supported, it streams interim & final transcripts directly into the intake textarea using the selected BCP-47 language tag (e.g., `en-US`, `ta-IN`, `hi-IN`, `ar-SA`).
3. If unsupported (e.g., Firefox) and `NEXT_PUBLIC_ENABLE_VOICE_FALLBACK=true`, it records up to 60s via `MediaRecorder` and posts the audio blob to `POST /api/speech/transcribe`.
