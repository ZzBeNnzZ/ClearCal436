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
