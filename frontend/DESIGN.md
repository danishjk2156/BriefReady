# BriefReady — Design System & UI Guidelines

## 1. Visual Direction
**Legal-Grade Clarity meets Modern SaaS.** Calm, high-contrast, editorial layout where evidence (verbatim quotes) and risk (vague/missing items) are scannable in under 3 seconds without generic AI gradients or visual clutter.

## 2. Color Tokens (Light & Dark Theme)

| Semantic Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-app` | `#F8FAFC` | `#0B1120` | Main application canvas |
| `--bg-surface` | `#FFFFFF` | `#111827` | Cards, panes, modals, inputs |
| `--bg-subtle` | `#F1F5F9` | `#1E293B` | Table headers, secondary buttons, quote boxes |
| `--text-primary` | `#0F172A` | `#F8FAFC` | Headings, body copy |
| `--text-secondary` | `#475569` | `#CBD5E1` | Descriptions, metadata |
| `--text-muted` | `#64748B` | `#94A3B8` | Timestamps, helper text |
| `--border` | `#E2E8F0` | `#1E293B` | Default 1px card/pane borders |
| `--brand` | `#0D9488` | `#14B8A6` | Primary CTA, active tabs, Readiness fill |
| `--brand-hover` | `#0F766E` | `#2DD4BF` | Primary button hover |
| `--brand-soft` | `#CCFBF1` | `rgba(20,184,166,0.15)` | Selected pills, active nav tint |

### Tier & Verdict Status Colors
| Tier / Verdict | Light BG / Text / Border | Dark BG / Text / Border |
| :--- | :--- | :--- |
| **Confirmed / In-Scope** | `#DCFCE7` / `#166534` / `#86EFAC` | `rgba(22,163,74,0.18)` / `#86EFAC` / `rgba(134,239,172,0.35)` |
| **Unclear / Grey Area** | `#FEF3C7` / `#92400E` / `#FCD34D` | `rgba(217,119,6,0.18)` / `#FCD34D` / `rgba(252,211,77,0.35)` |
| **Missing / Out-of-Scope** | `#FEE2E2` / `#991B1B` / `#FCA5A5` | `rgba(220,38,38,0.18)` / `#FCA5A5` / `rgba(252,165,165,0.35)` |

## 3. Typography
- **Primary UI Font:** `Inter` (`400`, `500`, `600`, `700`) via `next/font/google`.
- **Evidence & Monospace Font:** `JetBrains Mono` (`400`, `500`, `600`) for verbatim client quotes, provenance tags (`[Original Request]`), Readiness `%`, and Clarity Link URLs.

| Role | Size | Weight | Line Height |
| :--- | :--- | :--- | :--- |
| Page Title (`h1`) | `28px–32px` | `700` | `1.2` |
| Section Heading (`h2`) | `18px–20px` | `700` | `1.3` |
| Card Title (`h3`) | `15px–16px` | `600` | `1.4` |
| Body Text | `14px–15px` | `400` | `1.6` |
| Quote Citation / Badge | `12px–13px` | `500` | `1.5` |

## 4. Spacing, Border Radius & Elevation
- **Spacing Scale:** 4px grid (`4, 8, 12, 16, 20, 24, 32, 48px`). Split-pane gap: `24px`.
- **Border Radius:**
  - Buttons & form inputs: `8px`
  - Cards, panes & modals: `12px`
  - Status badges & option pills: `9999px` (full pill)
- **Shadows:** Flat-first aesthetic using `1px solid var(--border)`. Use subtle shadows (`0 4px 12px rgba(15,23,42,0.08)`) only on modals, sticky headers, and floating toasts.

## 5. Component Style Conventions
- **Verbatim Quote Block:** Monospace font, subtle surface background, `3px solid` left accent bar matching the tier color (green for Confirmed, amber for Unclear).
- **Voice Mic Button:** Pill button inside textarea footer; switches to red soft background (`#FEE2E2`) with pulsing ring animation while recording.
- **Clarity Link Option Pills:** Tactile `44px` min-height pills; selected pill uses `--brand` fill with crisp white text.

## 6. Accessibility & Internationalization
- **WCAG 2.1 AA:** Minimum `4.5:1` contrast ratio on all text and tier badges across Light and Dark modes.
- **Keyboard Navigation:** All interactive elements (`Button`, `OptionPill`, `VoiceInputButton`, `Modal`) support `Tab`, `Enter`, `Space`, and `Escape` with visible `2px solid var(--brand)` focus rings.
- **ARIA:**
  - `aria-live="polite"` on Voice recording status and live SWR Readiness Meter updates.
  - `role="dialog"` and `aria-modal="true"` with focus trap on modals.
- **RTL Support:** Always set `dir="auto"` on user-pasted textareas, `SourceMessagePane`, and verbatim quote elements so Arabic/Hebrew text renders naturally.
