# Manual accessibility checks

Automated axe scans do **not** prove accessibility (SPEC §11). Record each manual pass here with the date, tester, browser/assistive technology, and findings. Leave results blank until a check has actually been performed.

## Checklist per phase

| Check | How | Related |
|---|---|---|
| Keyboard only | Unplug/ignore the mouse. Complete every flow in the phase with Tab, Shift+Tab, Enter, Space, arrows, Escape. No trap, focus always visible, never lands on `body`. | A11Y-001, A11Y-002, A11Y-013, AT-25 |
| Screen reader | NVDA + Firefox/Chrome (Windows) or VoiceOver + Safari (macOS). Landmarks, headings, names, states, live announcements. | A11Y-003, A11Y-008, AT-27, AT-31 |
| Zoom 200% / 400% | Browser zoom. No clipped or overlapping essential content; no horizontal page scroll except the calendar grid. | A11Y-007, AT-30 |
| Narrow width 320 px | DevTools device mode. Menu button works; target sizes ≥24 px. | A11Y-007, A11Y-011 |
| Reduced motion | OS setting "reduce motion". No animation remains; nothing flashes. | A11Y-009, AT-32 |
| Focus not obscured | Tab with a toast and the mobile menu open; focus never fully hidden. | A11Y-012 |
| High contrast | Once implemented (Phase 4): every page, dialog, legend, focus ring. | A11Y-004, AT-19 |

## Results

### Phase 0 — shell and primitives

| Check | Date | Tester | Setup | Result | Notes |
|---|---|---|---|---|---|
| Keyboard only | | | | | |
| Screen reader | | | | | |
| Zoom 200% / 400% | | | | | |
| Narrow width 320 px | | | | | |
| Reduced motion | | | | | |
| Focus not obscured | | | | | |

### Phase 3 — scheduling (suggestions, split, confirm, conflicts)

Flows to cover: Find times → choose a plan (arrow keys) → Add to calendar → Undo; Show more options; Allow splitting; Try times outside your usual hours; Schedule manually; stale-plan alert; Today conflict banner → Review conflicts → Find a new time; manual block dialog "Suggested alternatives".

Automated so far: keyboard-only Playwright flows and axe scans of the plan preview, the no-plan panel and the conflict banner (`e2e/scheduling.spec.ts`). Manual checks below are **not yet performed**.

| Check | Date | Tester | Setup | Result | Notes |
|---|---|---|---|---|---|
| Keyboard only | | | | | |
| Screen reader | | | | | Check that each option's description is read, and that the stale-plan alert and "Splitting allowed" are announced once |
| Zoom 200% / 400% | | | | | Long plan descriptions must wrap inside the dialog |
| Narrow width 320 px | | | | | |
| Reduced motion | | | | | |
| Focus not obscured | | | | | Undo toast after Add to calendar |

### Phase 4 — density, legend, filters, palette, high contrast, Focus Mode

Flows to cover: density switch on Today and in Settings; Legend disclosure; Filters (priority with mixed "All", month weeks, Reset); Colors and categories (preset radios, HEX/RGB rows, error summary, Save/Cancel/Reset, Add category); High contrast switch on every page and dialog; Focus Mode enter, reload, exit.

Automated so far: keyboard-only flows and axe scans of every page plus the filters, legend, details, plan preview and block dialogs in normal, high contrast and a custom palette (`e2e/accessibility.spec.ts`, `e2e/focus.spec.ts`); target sizes at 375 px on every page. Manual checks below are **not yet performed**.

| Check | Date | Tester | Setup | Result | Notes |
|---|---|---|---|---|---|
| Keyboard only | | | | | |
| Screen reader | | | | | Mixed "All priorities" state; color errors with ratio; Focus Mode notice; filter announcements once per change |
| Zoom 200% / 400% | | | | | Color rows (HEX + 3 numbers) must wrap |
| Narrow width 320 px | | | | | Focus Mode header with Exit |
| Reduced motion | | | | | |
| Focus not obscured | | | | | |
| High contrast | | | | | Every page, dialog, legend, focus ring; with a custom palette |
