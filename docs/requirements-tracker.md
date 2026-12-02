# Requirements tracker

Last updated: 2026-12-02 (merged main: Phase 4 palettes, dark mode, motion, filters, legend, Focus Mode, per-task scheduling; and the batch scheduling engine, View options panel, calendar sidebar and Accessibility page).

Status values: `not started`, `in progress`, `partial`, `done` (acceptance test passes in the integrated app), `blocked`.
A requirement is `done` only when its acceptance test passes in the integrated app (SPEC §0).

## Functional requirements

| ID | Requirement | Phase | Status | Tests | Notes |
|---|---|---|---|---|---|
| FR-001 | Unified app shell and navigation | 0 | done | AT-01 | Shell, nav, brand, Add event, Accessibility link, centered details dialog (ADR-044) |
| FR-002 | Daily card agenda | 1 | done |  | Today agenda: time spine, free gaps, now marker, all-day group, date navigation, empty state |
| FR-003 | Month/week/agenda views | 1 | done |  | Month (table, 4–6 rows, +N more), week, 14-day agenda; URL view/date |
| FR-004 | Calendar management | 1 | done |  | Create/edit/delete (row menu) with move-or-delete items + revision-aware undo; collapsible section, Select all/Deselect all (atomic, display-only), visibility count, live preview in Add/Edit dialogs |
| FR-005 | Import existing calendars | 5 | not started | | |
| FR-006 | Fixed event CRUD | 1 | done |  | Fixed event create/edit/delete with validation, overlap confirm, undo |
| FR-007 | Flexible task CRUD | 2 | done |  | Flexible task create/edit/delete: duration, deadline, split, earliest start, own hours; type switch keeps shared fields |
| FR-008 | Task management | 2 | done |  | Tasks page filters + counts, derived status, remaining time, complete/undo, delete with blocks; Today summary; blocks in every view |
| FR-009 | Recurring commitments | 1 | done |  | Daily/weekly, interval, count/until; single-occurrence vs series edit/delete |
| FR-010 | Preferred scheduling windows | 2 | done | AT-11 | Default + per-task windows editable and validated; solver uses effective windows (task hours, else defaults; earliest start; deadline); explicit whole-day relaxation |
| FR-011 | Scheduling suggestions | 3 | done | AT-12 | Deterministic solver, 3 ranked explained plans, Show more, no-plan diagnosis, preview never writes; batch "Generate schedules" (validated candidates, compare, preview, apply with one Undo) also supported (ADR-068, ADR-072 to ADR-076) |
| FR-012 | Optional task splitting | 3 | done | AT-13 | Split only when needed and allowed; ≥30 min segments; Allow splitting from the no-plan panel; the batch engine explores continuous and split arrangements with whole-minute session rules (ADR-070, ADR-073) |
| FR-013 | Confirm and manually rearrange | 3 | done | AT-14 | Atomic revalidated confirm + undo, stale-plan recovery, conflict notices, Find a new time, manual dialog alternatives; batch Keep/Reorganize confirmation with fingerprint revalidation and one revision-aware Undo (ADR-075) |
| FR-014 | Information density and event detail | 4 | done | AT-15 | Minimal/Balanced/Detailed (block status in Detailed); any card opens the full details dialog (ADR-044/045); density is also in the collapsible View options panel on Today and Calendar (same preference, ADR-064) |
| FR-015 | Week filters | 4 | done | AT-16 | Month view week checkboxes, "Hidden by week filter" rows, dates stay; active-filter summary + Reset everywhere |
| FR-016 | Calendar and priority legend | 4 | done | AT-17 | Sidebar legend (categories + used-by, item types, priority labels); priority filter with All/mixed |
| FR-017 | Editable palette | 4 | done | AT-18 | 4 read-only presets that restyle the whole app (data-palette tokens) with named colors in text; Custom = HEX + RGB per category + app accent with contrast check; save/cancel/reset/undo; add category (ADR-055/056) |
| FR-018 | High contrast | 4 | done | AT-19 | Persistent switch; data-theme on <html>; cards, dialogs, backdrop, disabled, 3px focus; axe in HC on every page |
| FR-019 | Preferences persistence | 0 | partial | AT-20 (partial) | Density, filters, high contrast, palette, focus, week start, windows persist across reload; "reset settings only" not built (Phase 6); View options and My calendars expanded states persist |
| FR-020 | Data persistence and recovery | 0 | partial | AT-21 | Repository contract, LocalStorage/Memory, corruption/quota/unavailable recovery; backup export/import UI in Phase 6 |
| FR-021 | Focus Mode | 4 | done | AT-22 | Enter/exit, persists on reload, hides nav/sidebar/legend/free rows, Next up + Important tasks, restores prior density and filters |
| FR-022 | Status and error prevention | 0 | partial | AT-23 (partial) | Undo for task complete/delete, block cancel and plan confirm; error summaries in task, block and windows forms; scheduling failures in role=alert; display-only changes (density, panels, visibility, high contrast, appearance, reduce motion) never replace the Undo target (ADR-065, ADR-067) |
| FR-023 | Demo and study mode | 0 | done | AT-24 | Blank / study sample / Example data (§10.4) with confirmed resets |
| FR-024 | Dark mode | 4 | done | AT-35 | Appearance: Light / Dark / Match my device; dark tokens per palette; category ink lift; custom accent derived; high contrast combines with light and dark (ADR-058–060, ADR-080). Manual screen pass pending |
| FR-025 | Motion and Reduce motion | 4 | done | AT-36 | View Transitions via React `<ViewTransition>` (no new dependency), slide direction for Previous/Next, card/dialog/toast/disclosure enter animations, hover/press, color fade on theme change; Reduce motion switch (+ device setting) = fades only (ADR-061–063). Needs a manual look in a real browser |

## Accessibility requirements

| ID | Requirement | Status | Tests | Notes |
|---|---|---|---|---|
| A11Y-001 | All core functions operable via keyboard, not just mouse or drag-and-drop | partial | AT-25 | Shell, Today, Calendar, editor, calendars keyboard-only E2E pass |
| A11Y-002 | Logical focus and semantics | partial | AT-26 | Dialogs, aside focus/restore, error summary focus |
| A11Y-003 | Accessible names and non-color redundancy | partial | AT-27 | Cards: icon + category name text + priority text |
| A11Y-004 | Contrast and readability | partial | AT-28 | Token + every preset contrast unit-tested; custom colors blocked below 4.5:1; axe in normal/HC/custom; manual pass pending |
| A11Y-005 | Forms and feedback | partial | AT-29 | Field/ErrorSummary/fieldsets in editor and calendar forms |
| A11Y-006 | Progressive disclosure without loss | partial | | Filters, legend, colors behind disclosures; active filters always summarized with Reset; Focus Mode notice; manual review pending |
| A11Y-007 | Responsive, zoom-friendly experience | partial | AT-30 | Month view region + agenda link; no page h-scroll at 375px |
| A11Y-008 | Screen-reader usable calendar | partial |  | Month table semantics; card names "<day>, <time>, <title>, <category> category"; manual SR check pending |
| A11Y-009 | Respect preferences | partial | AT-32 | Reduced motion verified in E2E |
| A11Y-010 | Dragging alternative (WCAG 2.5.7) | partial |  | Blocks moved via dialog with time inputs or suggestions; no drag anywhere |
| A11Y-011 | Target size (WCAG 2.5.8) | partial | AT-33 | 24 px controls; mobile target check now covers every page; manual pending |
| A11Y-012 | Focus not obscured (WCAG 2.4.11) | partial | AT-33 | Toast after main, reserved padding; manual check pending |
| A11Y-013 | Keyboard models and shortcuts (WCAG 2.1.4) | partial | AT-25 | Segmented control = native radios |
| A11Y-014 | Consistent help and settings (WCAG 3.2.6) | done | AT-33 | Accessibility link in header on every page |
| A11Y-015 | Redundant entry and color input (WCAG 3.3.7) | partial | AT-18 | Custom colors by HEX or RGB text, no pointer-only picker; redundant-entry review across all forms pending |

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
| AT-11 | Configure 7 AM–midnight, narrow task windows; candidates honor effective date/day/time ranges and deadline, in | unit + E2E | done | SchedulingWindows.test, tasks.spec, scheduling/windows.test, suggest.test |
| AT-12 | Generate three candidate plans for sample study task, all feasible; no future suggestions before now; exact fi | unit + E2E | done | suggest.test, PlanPreview.test, scheduling.spec (EVAL-2); batch: propose.test, rank.test, ScheduleDialog.test, batch-scheduling.spec |
| AT-13 | Create task that cannot fit continuously but can be split; show distinct valid blocks total exact minutes; can | unit + E2E | done | suggest.test (split, diagnosis), PlanPreview.test, scheduling.spec; batch: sessions.test, generate.test |
| AT-14 | Confirm plan, then add/modify competing commitment; detect conflict and offer reschedule; prevent stale plans/ | unit + E2E | done | confirm.test, conflicts.test, PlanPreview.test, ConflictNotice.test, scheduling.spec; batch: schedule.test, confirmSchedule.test, validate.test |
| AT-15 | Switch all density modes: Minimal only time icon title; Balanced short details; Detailed full fields; preview  | E2E | done | EventCard.test, TodayPage.test, accessibility.spec (EVAL-5) |
| AT-16 | Month with five/six rows; select subset weeks; outside event cards hidden, dates visible; reset restores cards | unit + E2E | done | displayFilters.test, Filters.test, accessibility.spec |
| AT-17 | Use all priority/category filters and combination; icon legend has names; priority labels readable; scheduler  | E2E | done | displayFilters.test (scheduler unchanged), Filters.test, CalendarLegend.test, accessibility.spec (EVAL-4) |
| AT-18 | Set HEX/RGB color via editor, preview then save; invalid input rejected; cancel/reset correct; category change | unit + E2E | done | palette.test, PaletteEditor.test (presets read-only, app-wide, custom accent), tokens.test (every palette contrast + CSS sync), accessibility.spec (EVAL-3; axe in 6 themes) |
| AT-19 | Enable contrast in all views/dialogs; persist refresh; verify computed contrasts; no custom category color bre | E2E + manual | partial | HighContrast.test, tokens.test, accessibility.spec axe in HC; manual check pending |
| AT-20 | Save nondefault density, visibility, palette, windows; reload; reset settings only; schedule intact | repository + E2E | partial | Reload tests for density, filters, HC, focus, palette; settings-only reset in Phase 6 |
| AT-21 | Persist data, reload, export/restore backup, handle corrupt snapshot and simulated quota error, migration from | repository contract + E2E | partial | Contract + recovery tests; old-schema migration pending v2; backup UI Phase 6 |
| AT-22 | Enter focus mode; simplify visible cards and panels; show active filter/omission notice; exit restores prior v | E2E | done | FocusMode.test, focus.spec |
| AT-23 | Validation and import/scheduling feedback accessible; cancels no mutation; destructive action confirmation/und | E2E | not started | |
| AT-24 | Load sample fixture, verify all four flexible tasks and fixed commitments; reset twice produces equivalent sta | E2E | done | Fixture + setup/reset unit and E2E |
| AT-25 | Complete core flows with keyboard alone; all controls reachable; no drag-only scheduling | manual + E2E | partial | Phase 0–1 flows keyboard-only |
| AT-26 | Focus order, dialog focus trap/restore, visible outline, headings and landmarks | axe + manual | partial | axe clean incl. Tasks (all filters), task editor, block dialog, scheduling hours |
| AT-27 | Screen reader announces labels, state, categories and types independently of color | manual | not started | |
| AT-28 | Contrast audit of normal, custom, colorblind-friendly and high-contrast themes; ensure warnings or safe foregr | computed + manual | partial | Every preset + tokens computed; custom colors validated; axe in 3 themes; manual pending |
| AT-29 | Submit invalid forms; validation text associated with inputs; status announced; event time/duration fields com | manual + E2E | partial | Event form error summary E2E |
| AT-30 | Use mobile layout and enlarged text/browser zoom; no essential clipping; calendar has agenda alternative | E2E + manual | not started | |
| AT-31 | Screen reader navigate selected date, then events, then details and edit; accessible date/time names correct | manual | not started | |
| AT-32 | Reduced motion; user preference changes do not rearrange content unexpectedly; no flashing | manual | partial | Reduced motion automated; manual pending |
| AT-33 | Measure target sizes at mobile width; tab through every page with toasts/drawers open and confirm focus never | E2E + manual | partial | Targets, header settings link |
| AT-34 | Example data workspace: rich, current-week sample events and tasks for exploring every feature | unit + E2E | done | Example events + tasks with priority, location, tags and description on every item (ADR-057) (exampleData.test, TasksPage.test) |
| AT-35 | Dark mode: keyboard switch, persistence, axe in 4 dark themes, high contrast override | unit + E2E + manual | done | ColorScheme.test, tokens.test (dark contrast + CSS sync + lift), categoryInk.test, palette.test, accessibility.spec (axe ×4 dark, keyboard flow); manual check pending |
| AT-36 | Motion: View Transition runs, focus lands on h1, slide direction, Reduce motion by keyboard/persist/fades, device setting | unit + E2E + manual | done | ReduceMotion.test, motion.spec (animations on), a11y.spec A11Y-009; manual check pending |
| AT-37 | Reorganize mode safety and diff | unit + E2E | in progress | Steps 3-6: retain-or-replace, pinned legacy blocks, validation, atomic apply and Undo done; diff view and E2E later |
| AT-38 | Infeasibility: proven vs unknown, partial candidates | unit | in progress | Steps 2-3: proofs, coverage bounds and partial candidates done |
| AT-39 | Time grid, non-multiple durations, DST and offset zones | unit | in progress | Steps 1-4: grid, exact fits and whole-minute session lengths (ADR-073) |
| AT-40 | Horizon, limits, recurrence truncation, benchmarks | unit + benchmark | in progress | Steps 1-3: horizon, limits, recurrence truncation, node-cap tests, benchmarks (`npm run bench:scheduling`) |
