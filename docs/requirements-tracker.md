# Requirements tracker

Last updated: 2026-12-01 (end of Phase 2, View options and calendar sidebar increments, Increment 3 step 1 in progress).

Status values: `not started`, `in progress`, `partial`, `done` (acceptance test passes in the integrated app), `blocked`.
A requirement is `done` only when its acceptance test passes in the integrated app (SPEC §0).

## Functional requirements

| ID | Requirement | Phase | Status | Tests | Notes |
|---|---|---|---|---|---|
| FR-001 | Unified app shell and navigation | 0 | done | AT-01 | Shell, nav, brand, Add event, Accessibility link, detail panel |
| FR-002 | Daily card agenda | 1 | done |  | Today agenda: time spine, free gaps, now marker, all-day group, date navigation, empty state |
| FR-003 | Month/week/agenda views | 1 | done |  | Month (table, 4–6 rows, +N more), week, 14-day agenda; URL view/date |
| FR-004 | Calendar management | 1 | done |  | Create/edit/delete (row menu) with move-or-delete items + revision-aware undo; collapsible section, Select all/Deselect all (atomic, display-only), visibility count, live preview in Add/Edit dialogs |
| FR-005 | Import existing calendars | 5 | not started | | |
| FR-006 | Fixed event CRUD | 1 | done |  | Fixed event create/edit/delete with validation, overlap confirm, undo |
| FR-007 | Flexible task CRUD | 2 | done |  | Flexible task create/edit/delete: duration, deadline, split, earliest start, own hours; type switch keeps shared fields |
| FR-008 | Task management | 2 | done |  | Tasks page filters + counts, derived status, remaining time, complete/undo, delete with blocks; Today summary; blocks in every view |
| FR-009 | Recurring commitments | 1 | done |  | Daily/weekly, interval, count/until; single-occurrence vs series edit/delete |
| FR-010 | Preferred scheduling windows | 2 | in progress |  | Windows validated and used for manual warnings; availability calculation for the solver in Increment 3 step 1 |
| FR-011 | Scheduling suggestions | 3 | in progress | | Batch candidates (Increment 3). Steps 1 (inputs, availability, fingerprint), 2 (sound max-flow feasibility analysis), 3 (bounded candidate generation, benchmarks) 4 (scoring, ranking, deduplication, diversity), 5 (independent validator) 6 (atomic confirmation and Undo, fixture anchoring) and the scheduling UI (Tasks page dialog, Web Worker) done |
| FR-012 | Optional task splitting | 3 | in progress | | Continuous and split arrangements explored together in generation (step 3); session rules (ADR-041), exact whole-minute lengths (ADR-044) |
| FR-013 | Confirm and manually rearrange | 3 | in progress |  | Manual place/move done; Keep/Reorganize generation, atomic batch confirmation and one-step Undo done (steps 3, 6); UI later |
| FR-014 | Information density and event detail | 4 | partial |  | Card density levels done; density control now lives in the View options panel (Today and Calendar); per-card expand in Phase 4 |
| FR-015 | Week filters | 4 | not started | | |
| FR-016 | Calendar and priority legend | 4 | not started | | |
| FR-017 | Editable palette | 4 | done | | Appearance cards (Light, Dark, Colorblind-friendly, Custom) with previews; custom palette with picker, HEX and RGB, validation, resets and live preview (ADR-048) |
| FR-018 | High contrast | 4 | done | | Independent high contrast toggle for every appearance; light and dark high contrast token sets |
| FR-019 | Preferences persistence | 0 | partial | AT-20 (partial) | Density, week start, scheduling hours, calendar visibility, and the View options and My calendars expanded/collapsed states persist; other prefs arrive with their features |
| FR-020 | Data persistence and recovery | 0 | partial | AT-21 | Repository contract, LocalStorage/Memory, corruption/quota/unavailable recovery; backup export/import UI in Phase 6 |
| FR-021 | Focus Mode | 4 | not started | | |
| FR-022 | Status and error prevention | 0 | partial | AT-23 (partial) | Undo for task complete/delete and block cancel; error summaries in task, block and windows forms ; display-only changes never invalidate Undo; event and calendar Undo are revision-aware; visibility changes are display-only too |
| FR-023 | Demo and study mode | 0 | done | AT-24 | Blank / study sample / Example data (§10.4) with confirmed resets |

## Accessibility requirements

| ID | Requirement | Status | Tests | Notes |
|---|---|---|---|---|
| A11Y-001 | All core functions operable via keyboard, not just mouse or drag-and-drop | partial | AT-25 | Shell, Today, Calendar, editor, calendars keyboard-only E2E pass |
| A11Y-002 | Logical focus and semantics | partial | AT-26 | Dialogs, aside focus/restore, error summary focus |
| A11Y-003 | Accessible names and non-color redundancy | partial | AT-27 | Cards: icon + category name text + priority text |
| A11Y-004 | Contrast and readability | partial | AT-28 | Token contrast unit-tested; high contrast theme tokens defined |
| A11Y-005 | Forms and feedback | partial | AT-29 | Field/ErrorSummary/fieldsets in editor and calendar forms |
| A11Y-006 | Progressive disclosure without loss | not started | | Built incrementally from Phase 0 |
| A11Y-007 | Responsive, zoom-friendly experience | partial | AT-30 | Month view region + agenda link; no page h-scroll at 375px |
| A11Y-008 | Screen-reader usable calendar | partial |  | Month table semantics; card names "<day>, <time>, <title>, <category> category"; manual SR check pending |
| A11Y-009 | Respect preferences | partial | AT-32 | Reduced motion verified in E2E |
| A11Y-010 | Dragging alternative (WCAG 2.5.7) | partial |  | Blocks moved via dialog with time inputs; no drag anywhere |
| A11Y-011 | Target size (WCAG 2.5.8) | partial | AT-33 | Checkboxes/radios enlarged to 24 px; mobile target check covers Today/Settings |
| A11Y-012 | Focus not obscured (WCAG 2.4.11) | partial | AT-33 | Toast after main, reserved padding; manual check pending |
| A11Y-013 | Keyboard models and shortcuts (WCAG 2.1.4) | partial | AT-25 | Segmented control = native radios |
| A11Y-014 | Consistent help and settings (WCAG 3.2.6) | done | AT-33 | Accessibility link in header on every page |
| A11Y-015 | Redundant entry and color input (WCAG 3.3.7) | not started | | Built incrementally from Phase 0 |

## Acceptance tests

| ID | Summary | Scope | Status | Notes |
|---|---|---|---|---|
| AT-01 | Navigate every main destination, open/close dialogs, return to Today; all data/prefs unchanged | E2E | done | App shell nav unit + keyboard E2E |
| AT-02 | Select sample Monday, then Tuesday, then Today; cards sorted correctly, no duplicated items; empty day add but | E2E | done | TodayAgenda.test + E2E |
| AT-03 | Switch week, month, agenda; go across month/year edges; select date/overflow; date cells display correct recor | unit + E2E | done | CalendarViews.test + calendar.spec |
| AT-04 | Create named calendar; add event; toggle visibility; rename it; confirm deletion policy; all views agree | E2E | done | calendars tests + calendar.spec |
| AT-05 | Import fixture ICS after preview; all-day, recurrence/time zone and duplicate tests; malformed file shows clea | unit + E2E | not started | |
| AT-06 | Connect to real test Google account, list/select calendar, preview import, confirm, edit locally, manually ref | mock E2E + real manual | not started | |
| AT-07 | Create/edit fixed event, invalid end before start rejected, delete or undo; recurring sample schedule remains | E2E | done | events.test, EventEditor.test, events.spec |
| AT-08 | Create flexible task with 180 minutes and deadline; save unscheduled, edit duration/preferences; invalid field | E2E | done | tasks.test, TaskEditor.test, tasks.spec |
| AT-09 | Schedule, cancel block, mark complete, undo; all statuses and remaining minutes correctly derived | unit + E2E | done | taskStatus.test, TasksPage.test, EventPreview block test, tasks.spec |
| AT-10 | Daily/weekly recurrence, selected weekdays, series ending; override/cancel isolated occurrence without changin | unit + E2E | done | expand.test, events.test, EventEditor.test, events.spec |
| AT-11 | Configure 7 AM–midnight, narrow task windows; candidates honor effective date/day/time ranges and deadline, in | unit + E2E | partial | Windows validation + settings editor; solver availability tests in Increment 3 step 1 |
| AT-12 | Batch candidates: up to 5 distinct, valid, labeled; complete above partial; no writes before confirmation | unit + E2E | in progress | Steps 4-6 and UI: scoring, ranking, dedupe, diversity, validation, confirmation, compare, preview and apply with Undo, unit and E2E tested |
| AT-13 | Split distributions, session rules, non-multiple durations, proven vs unknown infeasibility | unit + E2E | in progress | Rewritten for split distributions and session rules; step 4 adds exact whole-minute lengths (100 minutes as 50 + 50) |
| AT-14 | Confirm atomically; fingerprint staleness; revalidation; one revision-aware Undo | unit + E2E | in progress | Rewritten: fingerprint staleness, revalidation, one Undo; manual edit part done |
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
| AT-25 | Complete core flows with keyboard alone; all controls reachable; no drag-only scheduling | manual + E2E | partial | Phase 0–1 flows keyboard-only |
| AT-26 | Focus order, dialog focus trap/restore, visible outline, headings and landmarks | axe + manual | partial | axe clean incl. Tasks (all filters), task editor, block dialog, scheduling hours |
| AT-27 | Screen reader announces labels, state, categories and types independently of color | manual | not started | |
| AT-28 | Contrast audit of normal, custom, colorblind-friendly and high-contrast themes; ensure warnings or safe foregr | computed + manual | partial | Computed token contrast |
| AT-29 | Submit invalid forms; validation text associated with inputs; status announced; event time/duration fields com | manual + E2E | partial | Event form error summary E2E |
| AT-30 | Use mobile layout and enlarged text/browser zoom; no essential clipping; calendar has agenda alternative | E2E + manual | not started | |
| AT-31 | Screen reader navigate selected date, then events, then details and edit; accessible date/time names correct | manual | not started | |
| AT-32 | Reduced motion; user preference changes do not rearrange content unexpectedly; no flashing | manual | partial | Reduced motion automated; manual pending |
| AT-33 | Measure target sizes at mobile width; tab through every page with toasts/drawers open and confirm focus never | E2E + manual | partial | Targets, header settings link |
| AT-34 | Example data workspace: rich, current-week sample events and tasks for exploring every feature | unit + E2E | done | Example events + tasks (exampleData.test, TasksPage.test) |
| AT-35 | Reorganize mode safety and diff | unit + E2E | in progress | Steps 3-6: retain-or-replace, pinned legacy blocks, validation, atomic apply and Undo done; diff view and E2E later |
| AT-36 | Infeasibility: proven vs unknown, partial candidates | unit | in progress | Steps 2-3: proofs, coverage bounds and partial candidates done |
| AT-37 | Time grid, non-multiple durations, DST and offset zones | unit | in progress | Steps 1-4: grid, exact fits and whole-minute session lengths (ADR-044) |
| AT-38 | Horizon, limits, recurrence truncation, benchmarks | unit + benchmark | in progress | Steps 1-3: horizon, limits, recurrence truncation, node-cap tests, benchmarks (`npm run bench:scheduling`) |
