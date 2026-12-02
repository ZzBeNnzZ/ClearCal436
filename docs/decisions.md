# Architecture decision log

Format: date · decision · why · consequence. Newest decisions at the bottom. Change behavior only after updating `SPEC.md`.

| # | Date | Decision | Why | Consequence |
|---|---|---|---|---|
| ADR-001 | 2026-12-01 | Combine customizable month calendar and card agenda in one app (SPEC §0) | Both design alternatives tested well in the course deliverables | One shared data model and selector layer across all views |
| ADR-002 | 2026-12-01 | LocalStorage behind an async `CalendarRepository`; Supabase optional later | No backend required for the prototype; easy swap later | All writes go through the repository; no component touches storage |
| ADR-003 | 2026-12-01 | Prototype within 2 weeks; Google OAuth is the first scope cut (mocked, "configuration pending") | Course deadline; the study does not need Google | AT-06 stays incomplete until a client ID exists |
| ADR-004 | 2026-12-01 | Feature-first structure with lint-enforced layer boundaries (SPEC §9.2) | Each feature easy to find; "backend" logic stays pure | `eslint-plugin-boundaries` v7 `boundaries/dependencies` policies |
| ADR-005 | 2026-12-01 | Toolchain floors: Node 24 LTS, TypeScript ~6.0, ESLint ^9 | Vitest 5, jsdom 31, React Router 8 need Node ≥22; typescript-eslint lacks TS 7; jsx-a11y lacks ESLint 10 | ESLint 9 prints an end-of-support notice; revisit when jsx-a11y supports 10 |
| ADR-006 | 2026-12-01 | `Category.color` is the single color source; `Preferences.categoryColors` removed (SPEC §14.4 #1) | Avoid two sources of truth | Palette presets rewrite category colors |
| ADR-007 | 2026-12-01 | Calendar category is the default; items may override (#2) | Homework can live in any calendar | Item forms show a category field prefilled from the calendar |
| ADR-008 | 2026-12-01 | Focus Mode persists across refresh; `focusRestore` saves prior density/filters (#3) | A refresh should not surprise the user | Exit restores previous presentation |
| ADR-009 | 2026-12-01 | Undo via ~10 s toast restoring the previous snapshot; big deletes also confirm (#4) | Fewer dialogs, still recoverable | Single-level undo in the store |
| ADR-010 | 2026-12-01 | Task-level completion only; `TaskBlock.completedAt` removed (#5) | One clear status | Status derives from task completion + block minutes |
| ADR-011 | 2026-12-01 | Occurrence key = original start ISO (timed) or LocalDate (all-day) (#6) | Matches iCal RECURRENCE-ID | Stable even when an occurrence is moved |
| ADR-012 | 2026-12-01 | `weekStartsOn` preference, default Sunday (#7) | Sample week starts Monday; users differ | Month/week views read the preference |
| ADR-013 | 2026-12-01 | `earliestStart` under "More details" in the task form (#8) | Keep the form minimal | Optional field |
| ADR-014 | 2026-12-01 | Accessible primitives built in Phase 0, not Phase 4; WCAG 2.2 additions A11Y-010–015 | Accessibility is a core requirement | Every later screen uses shared primitives |
| ADR-015 | 2026-12-01 | `--border-control #80859A` for control borders; `--border` decorative only | `#D5D8E1` is 1.42:1, fails WCAG 1.4.11 | Inputs/controls use the control token |
| ADR-016 | 2026-12-01 | Visual direction "Lavender Calm", Atkinson Hyperlegible Next, Today "time spine" with free-time gaps | User choice; matches team mockups; legibility | Font self-hosted via @fontsource |
| ADR-017 | 2026-12-01 | DST gap times shift forward by the gap (Temporal "compatible"); ambiguous times resolve to the earlier instant | Library and platform default | 02:30 on spring-forward day becomes 03:30 |
| ADR-018 | 2026-12-01 | Claude never runs state-changing git commands; user does all git work | User instruction | Each task ends with a suggested commit message |
| ADR-019 | 2026-12-01 | Shared formatters live in `core/time/format.ts`; EventCard/DateNavigator in `features/event-card` | Keep `shared → shared` boundary unchanged (loosening needs approval) | Features import cards via `features/event-card` index |
| ADR-020 | 2026-12-01 | Week view = 7 day sections with card lists; agenda = 14 days, days with items only | Simpler screen-reader structure and narrow-screen behavior than an hour grid (A11Y-008) | No drag-to-time grid |
| ADR-021 | 2026-12-01 | Month cells show at most 3 cards, then "+N more" → Today for that date | Reduce visual density | Full day one activation away |
| ADR-022 | 2026-12-01 | Event card name = visible text + hidden context (no aria-label) | WCAG 2.5.3 label in name (axe flagged mismatches) | Name format "<day>, <time>, <title>, <category> category[, priority]" |
| ADR-023 | 2026-12-01 | Free-time gaps ≥15 min, computed from all busy items incl. hidden calendars | Free time must reflect real availability | Hidden events still shrink free rows |
| ADR-024 | 2026-12-01 | Recurring edit asks scope first ("Only this event" preselected); series edits that change timing reset orphaned occurrence edits with a notice | Prevent ghost occurrences; safest default | Users see how many edits reset before saving |
| ADR-025 | 2026-12-01 | Detail panel = aside at ≥1024 px, dialog below | SPEC §2.2 layout; mobile reflow | Focus moves to panel heading and back to the card |
| ADR-026 | 2026-12-01 | Example data workspace anchored to the current week; repositories take injectable `today()` | Always-relevant test data; deterministic tests | Separate from the study fixture |
| ADR-027 | 2026-12-01 | E2E pins browser zone (America/Chicago) and clock (Playwright `page.clock`) | Deterministic dates on any machine | No production test hooks |
| ADR-028 | 2026-12-01 | `AgendaItem` is a union of fixed-event occurrences and task blocks; one `agendaItems()` feeds every view, free time and busy checks | One source of truth for display and availability (SPEC §6.1) | Cards, preview and editor branch on `kind` |
| ADR-029 | 2026-12-01 | Task status is derived (completed / scheduled / partial / unscheduled); partial counts as "Unscheduled" in the Tasks filter | No conflicting stored flags; partial tasks still need time | Filter counts derive from blocks |
| ADR-030 | 2026-12-01 | Manual blocks may overlap or miss the deadline only after named warnings and "Save anyway" (acknowledged per revision) | User control without silent conflicts (FR-013) | Phase 3 adds alternative times |
| ADR-031 | 2026-12-01 | Duration/deadline edits that affect blocks open "Which blocks should stay?" (all preselected; save blocked until they fit) | Never truncate scheduled time silently (SPEC §4.4) | One extra step when editing scheduled tasks |
| ADR-032 | 2026-12-01 | Undo of a task action is refused if a newer change was saved (`undo(expectedRevision)`) | Prevent undo from discarding later work | Toast undo may say it can no longer undo |
| ADR-033 | 2026-12-01 | Checkbox/radio controls are 24×24 px | WCAG 2.5.8 (A11Y-011); found by the mobile target-size E2E | Slightly larger controls |
| ADR-034 | 2026-12-01 | Vitest `testTimeout` 15 s and Testing Library `asyncUtilTimeout` 3 s | Whole-app keyboard tests slow ~5× under full parallel load on WSL | No production impact |
| ADR-035 | 2026-12-01 | "View options" right panel on Today and Calendar (route `handle.viewOptions`); density moved from Today into it. Expanded state is `Preferences.viewOptionsExpanded?` (missing = expanded, so no migration). 288 px rail at ≥1280 px sharing one right column with event details; modal dialog below 1280 px | Declutters Today, gives later legend/filters a home, keeps main content wide | Details temporarily replace the panel without writing the preference; the details aside is now 288 px (was 320) |
| ADR-036 | 2026-12-01 | Display-only commits: `run(cmd, { undoable: false })` saves display preferences (density, panel state) without touching Undo. Store tracks `undoRevision` (revision of the last undoable commit) and `undoKeeps` (display changes since); Undo restores data but reapplies them. Event and calendar delete toasts now call `undo(revision)` | Toggling the panel or density must not break an Undo on offer, and an old toast must never undo a newer change | `undo(expected)` compares to `undoRevision`, not the live revision. A reload from another tab clears Undo. A flagged command that changes anything else is recorded as undoable |

