# BriefReady — Reusable Component Specifications

## 1. UI Primitives (`src/components/ui/`)

```ts
// Button.tsx
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
}

// Card.tsx
export interface CardProps {
  title?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

// StatusBadge.tsx
export interface StatusBadgeProps {
  tier: 'CONFIRMED' | 'UNCLEAR' | 'MISSING' | 'IN_SCOPE' | 'GREY_AREA' | 'OUT_OF_SCOPE';
  label?: string;
}

// Modal.tsx
export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}
```

## 2. Intake Components (`src/components/intake/`)

```ts
// VoiceInputButton.tsx
export interface VoiceInputButtonProps {
  languageCode: string; // e.g., 'en-US', 'ta-IN', 'hi-IN', 'ar-SA'
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (message: string) => void;
  maxDurationSec?: number; // Default: 60
  disabled?: boolean;
}

// LanguageSelector.tsx
export interface LanguageSelectorProps {
  sourceLanguage: string;
  outputLanguage: string;
  onSourceChange: (code: string) => void;
  onOutputChange: (code: string) => void;
}
```

## 3. Workspace Components (`src/components/workspace/`)

```ts
// SourceMessagePane.tsx
export interface SourceMessagePaneProps {
  rawMessage: string;
  detectedLanguage: string;
  activeOffset?: { start: number; end: number } | null;
  activeTier?: 'CONFIRMED' | 'UNCLEAR';
}

// AuditItemCard.tsx
export interface AuditItemCardProps {
  item: AuditItem;
  isEditable: boolean;
  onHoverStart: (offset: { start: number; end: number } | null, tier: 'CONFIRMED' | 'UNCLEAR') => void;
  onHoverEnd: () => void;
  onEditSave: (itemId: string, newValue: string) => Promise<void>;
}

// UnsettledDecisionsPanel.tsx
export interface UnsettledDecisionsPanelProps {
  vagueTerms: { term: string; quote: string; risk: string }[];
  decisions: UnsettledDecision[];
}

// DeliverablesChecklist.tsx
export interface DeliverablesChecklistProps {
  items: ChecklistItem[];
  onToggle: (id: string) => void;
  onAdd: (text: string) => void;
  onCopyBriefMarkdown: () => void;
}

// PrioritizedQuestionsList.tsx
export interface PrioritizedQuestionsListProps {
  questions: ClientQuestion[];
  onEditQuestion: (id: string, text: string) => void;
  onCopyAll: () => void;
}

// ScopeReadinessMeter.tsx
export interface ScopeReadinessMeterProps {
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  isLocked: boolean;
}
```

## 4. Clarity Link Components (`src/components/clarity/`)

```ts
// ClarityQuestionCard.tsx
export interface ClarityQuestionCardProps {
  question: ClientQuestion;
  value: string;
  onChange: (value: string, isCustom: boolean) => void;
  error?: string;
}
```

## 5. Journey Components (`src/components/journey/`)

See `docs/product-journey.md` for behaviour. Helpers live in `src/lib/journey/`.

```ts
// ClarificationInterview.tsx
export interface ClarificationInterviewProps {
  questions: ClientQuestion[];
  isLocked: boolean;
  onSave: (itemId: string, value: string) => Promise<void>; // throws on failure
  onFocusItem: (itemId: string) => void;
  onAskClient: () => void;
  onCopyQuestion: (question: ClientQuestion) => void;
}

// JourneyRail.tsx
export interface JourneyRailProps {
  brief: BriefDetail | null; // null on /new, before a brief exists
}
```

Also: `SavedIndicator`, `LockBaselineDialog`, `HistoryPanel`, `UnderstandingNote`.

## 6. Landing & 3D Components (`src/components/landing/`, `src/components/atlas/`, `src/components/ui/`)

See `docs/landing-page.md` and `docs/design-references.md`.
- `src/components/ui/ThreeDCard.tsx`: Aceternity-style `CardContainer`, `CardBody`, `CardItem` with reduced-motion fallback.
- `src/components/ui/BrandMark.tsx`: Custom geometric isometric `BriefReady · SCOPE` SVG mark.
- `src/components/atlas/AtlasArchitecture3D.tsx`: Volumetric 3D hub monument, category pedestals, floor pillars, studio lights, and status-lit requirement blocks.
- `src/components/atlas/AtlasTimelineView.tsx`: Phased milestone & dependency timeline view paired with `AtlasControls` (`3D Atlas | List | Timeline`).
- `src/components/landing/WorkspaceShowcase.tsx`: Three-pane canonical Portfolio Website demo (verbatim source highlights, verified requirements, 3-language Clarity Link preview).
- `src/components/landing/ScopeAtlasSection.tsx`: Plamo-inspired live prompt-to-3D generator calling `POST /api/briefs/audit`.

