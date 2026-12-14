# BriefReady Onboarding & Guided Demo Design System

Design standards for `WelcomeSetupModal`, `InlineTutorialCard`, `OnboardingChecklistWidget`, and the Demo Utility Bar.

## 1. Theme & Color Tokens
All onboarding surfaces strictly reuse CSS variables from `src/app/globals.css`, supporting **Warm Linen (Light)** and **Smoked Umber (Dark)** seamlessly:

- **Surfaces & Borders:** `--bg-canvas`, `--bg-surface`, `--bg-subtle`, `--border`, `--border-strong`, `--shadow-float`
- **Typography Ink:** `--text-primary`, `--text-secondary`, `--text-muted`
- **Primary Brand Accent:** `--brand`, `--brand-hover`, `--brand-soft`, `--on-brand`
- **Semantic Tiers:**
  - Confirmed: `--tier-confirmed-bg`, `--tier-confirmed-text`, `--tier-confirmed-border`
  - Open / Unclear: `--tier-unclear-bg`, `--tier-unclear-text`, `--tier-unclear-border`
  - Out-of-Scope / Guard: `--tier-danger-bg`, `--tier-danger-text`, `--tier-danger-border`

## 2. Typography
- **`font-editorial`**: Welcome headings and section titles (`Welcome to BriefReady`, `Turn messy client messages into locked scope.`).
- **`font-sans`**: UI labels, option rows, checklist descriptions, and action buttons.
- **`font-mono tabular-nums`**: Step counters (`1/4`, `Step 2 of 4`) and keyboard shortcut badges (`↑↓`, `↵`, `Esc`).

## 3. Layout Geometry
- **Welcome Setup Modal:** Centered `max-w-[740px]` `rounded-2xl` surface card (`grid-cols-1 md:grid-cols-2`), pairing compact setup selectors on the left with a live mini workspace preview on the right.
- **Inline Tutorial Card:** Placed directly above the chat composer (`max-w-3xl mx-auto`), max 2 numbered clickable rows, auto-hides while typing or sending.
- **Floating Checklist Widget:** Fixed bottom-left (`bottom-5 left-5 z-30`), collapsible between a compact circular progress pill (`Getting started · X/4`) and a `w-[316px] rounded-2xl` card.
- **Demo Utility Bar:** Slim `h-9` top strip (`bg-[var(--bg-subtle)]/50 border-b border-[var(--border)]`) when `isDemoProject(project.id)` is true.

## 4. Motion & Reduced-Motion Support
Non-bouncy easing: `cubic-bezier(0.22, 1, 0.36, 1)`.

- `.onboarding-card-in` (`220ms`, `translateY(8px) scale(0.985)` → `none`)
- `.onboarding-check-pop` (`260ms`, `scale(0.82)` → `1.06` → `1`)
- `.onboarding-progress-bar` (`transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1)`)
- All animations respect `@media (prefers-reduced-motion: reduce)`.
