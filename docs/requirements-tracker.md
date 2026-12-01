# Requirements tracker

Last updated: 2026-12-01 (end of Phase 0).

Status values: `not started`, `in progress`, `partial`, `done` (acceptance test passes in the integrated app), `blocked`.
A requirement is `done` only when its acceptance test passes in the integrated app (SPEC §0).

## Functional requirements

| ID | Requirement | Phase | Status | Tests | Notes |
|---|---|---|---|---|---|
| FR-001 | Unified app shell and navigation | 0 | partial | AT-01 | Shell, nav, brand, Accessibility link done; Add Event enabled in Phase 1 |
| FR-002 | Daily card agenda | 1 | not started | | |
| FR-003 | Month/week/agenda views | 1 | not started | | |
| FR-004 | Calendar management | 1 | not started | | |
| FR-005 | Import existing calendars | 5 | not started | | |
| FR-006 | Fixed event CRUD | 1 | not started | | |
| FR-007 | Flexible task CRUD | 2 | not started | | |
| FR-008 | Task management | 2 | not started | | |
| FR-009 | Recurring commitments | 1 | not started | | |
| FR-010 | Preferred scheduling windows | 2 | not started | | |
| FR-011 | Scheduling suggestions | 3 | not started | | |
| FR-012 | Optional task splitting | 3 | not started | | |
| FR-013 | Confirm and manually rearrange | 3 | not started | | |
| FR-014 | Information density and event detail | 4 | not started | | |
| FR-015 | Week filters | 4 | not started | | |
| FR-016 | Calendar and priority legend | 4 | not started | | |
| FR-017 | Editable palette | 4 | not started | | |
| FR-018 | High contrast | 4 | not started | | |
| FR-019 | Preferences persistence | 0 | partial | AT-20 (partial) | Density + week start persist; other prefs arrive with their features |
| FR-020 | Data persistence and recovery | 0 | partial | AT-21 | Repository contract, LocalStorage/Memory, corruption/quota/unavailable recovery; backup export/import UI in Phase 6 |
| FR-021 | Focus Mode | 4 | not started | | |
| FR-022 | Status and error prevention | 0 | partial | AT-23 (partial) | Announcer, undo toast, ConfirmDialog primitives; wired into each feature as built |
| FR-023 | Demo and study mode | 0 | done | AT-24 | Blank/sample start, confirmed resets, deterministic fixture |

## Accessibility requirements

| ID | Requirement | Status | Tests | Notes |
|---|---|---|---|---|
| A11Y-001 | All core functions operable via keyboard, not just mouse or drag-and-drop | partial | AT-25 | Shell keyboard-only E2E passes |
| A11Y-002 | Logical focus and semantics | partial | AT-26 | Skip link, landmarks, h1 focus on navigation, Dialog trap/restore |
| A11Y-003 | Accessible names and non-color redundancy | partial | AT-27 | Category icon + name text; manual SR check pending |
| A11Y-004 | Contrast and readability | partial | AT-28 | Token contrast unit-tested; high contrast theme tokens defined |
| A11Y-005 | Forms and feedback | partial | AT-29 | Field, live announcer |
| A11Y-006 | Progressive disclosure without loss | not started | | Built incrementally from Phase 0 |
| A11Y-007 | Responsive, zoom-friendly experience | partial | AT-30 | Narrow menu, no horizontal scroll at 375px |
| A11Y-008 | Screen-reader usable calendar | not started | | Built incrementally from Phase 0 |
| A11Y-009 | Respect preferences | partial | AT-32 | Reduced motion verified in E2E |
| A11Y-010 | Dragging alternative (WCAG 2.5.7) | not started | | Built incrementally from Phase 0 |
| A11Y-011 | Target size (WCAG 2.5.8) | partial | AT-33 | ≥24px targets verified at 375px |
| A11Y-012 | Focus not obscured (WCAG 2.4.11) | partial | AT-33 | Toast after main, reserved padding; manual check pending |
| A11Y-013 | Keyboard models and shortcuts (WCAG 2.1.4) | partial | AT-25 | Segmented control = native radios |
| A11Y-014 | Consistent help and settings (WCAG 3.2.6) | done | AT-33 | Accessibility link in header on every page |
| A11Y-015 | Redundant entry and color input (WCAG 3.3.7) | not started | | Built incrementally from Phase 0 |

## Acceptance tests

| ID | Summary | Scope | Status | Notes |
|---|---|---|---|---|
| AT-01 | Navigate every main destination, open/close dialogs, return to Today; all data/prefs unchanged | E2E | done | App shell nav unit + keyboard E2E |
| AT-02 | Select sample Monday, then Tuesday, then Today; cards sorted correctly, no duplicated items; empty day add but | E2E | not started | |
| AT-03 | Switch week, month, agenda; go across month/year edges; select date/overflow; date cells display correct recor | unit + E2E | not started | |
| AT-04 | Create named calendar; add event; toggle visibility; rename it; confirm deletion policy; all views agree | E2E | not started | |
| AT-05 | Import fixture ICS after preview; all-day, recurrence/time zone and duplicate tests; malformed file shows clea | unit + E2E | not started | |
| AT-06 | Connect to real test Google account, list/select calendar, preview import, confirm, edit locally, manually ref | mock E2E + real manual | not started | |
| AT-07 | Create/edit fixed event, invalid end before start rejected, delete or undo; recurring sample schedule remains  | E2E | not started | |
| AT-08 | Create flexible task with 180 minutes and deadline; save unscheduled, edit duration/preferences; invalid field | E2E | not started | |
| AT-09 | Schedule, cancel block, mark complete, undo; all statuses and remaining minutes correctly derived | unit + E2E | not started | |
| AT-10 | Daily/weekly recurrence, selected weekdays, series ending; override/cancel isolated occurrence without changin | unit + E2E | not started | |
| AT-11 | Configure 7 AM–midnight, narrow task windows; candidates honor effective date/day/time ranges and deadline, in | unit + E2E | not started | |
| AT-12 | Generate three candidate plans for sample study task, all feasible; no future suggestions before now; exact fi | unit + E2E | not started | |
| AT-13 | Create task that cannot fit continuously but can be split; show distinct valid blocks total exact minutes; can | unit + E2E | not started | |
| AT-14 | Confirm plan, then add/modify competing commitment; detect conflict and offer reschedule; prevent stale plans/ | unit + E2E | not started | |
| AT-15 | Switch all density modes: Minimal only time icon title; Balanced short details; Detailed full fields; preview  | E2E | not started | |
| AT-16 | Month with five/six rows; select subset weeks; outside event cards hidden, dates visible; reset restores cards | unit + E2E | not started | |
| AT-17 | Use all priority/category filters and combination; icon legend has names; priority labels readable; scheduler  | E2E | not started | |
| AT-18 | Set HEX/RGB color via editor, preview then save; invalid input rejected; cancel/reset correct; category change | unit + E2E | not started | |
| AT-19 | Enable contrast in all views/dialogs; persist refresh; verify computed contrasts; no custom category color bre | E2E + manual | not started | |
| AT-20 | Save nondefault density, visibility, palette, windows; reload; reset settings only; schedule intact | repository + E2E | not started | |
| AT-21 | Persist data, reload, export/restore backup, handle corrupt snapshot and simulated quota error, migration from | repository contract + E2E | partial | Contract + recovery tests; old-schema migration pending v2; backup UI Phase 6 |
| AT-22 | Enter focus mode; simplify visible cards and panels; show active filter/omission notice; exit restores prior v | E2E | not started | |
| AT-23 | Validation and import/scheduling feedback accessible; cancels no mutation; destructive action confirmation/und | E2E | not started | |
| AT-24 | Load sample fixture, verify all four flexible tasks and fixed commitments; reset twice produces equivalent sta | E2E | done | Fixture + setup/reset unit and E2E |
| AT-25 | Complete core flows with keyboard alone; all controls reachable; no drag-only scheduling | manual + E2E | partial | Shell only |
| AT-26 | Focus order, dialog focus trap/restore, visible outline, headings and landmarks | axe + manual | partial | Shell + dialog; axe clean on all Phase 0 pages |
| AT-27 | Screen reader announces labels, state, categories and types independently of color | manual | not started | |
| AT-28 | Contrast audit of normal, custom, colorblind-friendly and high-contrast themes; ensure warnings or safe foregr | computed + manual | partial | Computed token contrast |
| AT-29 | Submit invalid forms; validation text associated with inputs; status announced; event time/duration fields com | manual + E2E | not started | |
| AT-30 | Use mobile layout and enlarged text/browser zoom; no essential clipping; calendar has agenda alternative | E2E + manual | not started | |
| AT-31 | Screen reader navigate selected date, then events, then details and edit; accessible date/time names correct | manual | not started | |
| AT-32 | Reduced motion; user preference changes do not rearrange content unexpectedly; no flashing | manual | partial | Reduced motion automated; manual pending |
| AT-33 | Measure target sizes at mobile width; tab through every page with toasts/drawers open and confirm focus never | E2E + manual | partial | Targets, header settings link |
