# ClearCal — Starter Product and Engineering Specification

**Project:** Calendars and Cognitive Overload | CSCE 436 | Fall 2026  
**Team:** Hoomans — Anshika Chourey, Natalie Gonzalez, Quang Huy (Ben) Le, Marci Van  
**Document status:** v1.2 — implementation baseline, 2026-12-01. v1.2 adds resolved data-model gaps (§14.4), WCAG 2.2 keyboard/interaction requirements (A11Y-010–015), feature-first project structure (§9.2), toolchain floors (§9.1), and accessibility primitives in Phase 0 (§12)  
**Goal:** Build a working, high-fidelity, accessible calendar prototype from scratch.  
**Use:** Place this file at the repository root as `SPEC.md`. Treat it as the source of truth for design, implementation, integration, and acceptance tests. Update it before changing behavior or scope.

## 0. Start here: decisions and rules for spec-driven development

### Confirmed decisions

| Decision | Chosen approach |
|---|---|
| Application name | ClearCal (confirmed by user); the original agenda mockup used the working name MyCal |
| Final design | Combine the customizable calendar (Design 1) and adjustable card-based agenda (Design 2) into one app |
| Frontend | React, TypeScript, Vite |
| Styles and icons | Tailwind CSS, semantic CSS variables, Lucide React |
| Persistence | LocalStorage initially; use a repository interface and data transfer schema to make Supabase adoption easy later |
| Cloud alternative | Add Supabase/PostgreSQL if the local prototype exceeds storage limits or needs accounts, cross-device persistence, or shared data; not a blocker for the initial build |
| Scheduling | Deterministic TypeScript scheduling engine; propose continuous blocks first; offer splitting into smaller blocks when needed; user explicitly confirms before adding any scheduled blocks |
| Calendar import | Both local `.ics` files and a real read-only Google Calendar connection |
| Google import behavior | User-initiated import and refresh; no edits sent back to Google, no required ClearCal login |
| Test and release | Vitest, Testing Library, Playwright; axe checks plus manual accessibility tests; Vercel static deployment |
| Research data | Fictional standardized schedules; independent participant consent, private observations, no personal calendar data required |
| Timeline | Working prototype within 2 weeks of 2026-12-01 (target ~2026-12-14); deployed pilot build by ~day 10 |
| Scope cut order | If time runs short, Google OAuth is cut first: built against mocked responses and labeled "configuration pending" (AT-06 not complete). ICS import remains fully implemented |
| Team workflow | Ben + coding agent write all code; teammates review, test, and run the study. Shared GitHub repository; per-phase approval before implementation |
| Project structure | Feature-first single app with lint-enforced layer boundaries (§9.2) |
| Accessibility priority | Accessibility is built from Phase 0 (shared accessible primitives) and is part of every phase's definition of done, not deferred to Phase 4 |

### Spec-driven implementation procedure

1. Read this whole document before writing application code. The `MUST` requirements define minimum scope; `SHOULD` items are recommended quality improvements; `MAY` items are future scope, unless explicitly promoted before development.
2. Implement requirements in the order of the build plan in §12. Start each feature with a failing unit or interaction test where practical; write the minimum correct, accessible implementation; then run the applicable tests.
3. Each implementation task must cite its requirement IDs, expected user outcome, dependencies, and test IDs. No placeholder buttons, fake scheduling, or mock success states in the release candidate.
4. Use the same canonical calendar data, settings, and scheduling engine across every page. Do not create isolated screens that show inconsistent data.
5. Record decisions or ambiguities in an architecture decision log. Do not silently implement a different requirement. Where the source documents disagree, follow the explicit reconciliation in §14.
6. Mark a requirement complete only after its acceptance test passes and its interaction works in the integrated app. Keep unfinished items visible in the tracker; never fabricate evaluation results.

## 1. Problem, users, and design principles

Traditional calendars place most of the planning burden on people. They require users to enter fixed dates and times, manually find available slots, prioritize competing work, and scan crowded interfaces. Color-only distinctions and multi-step forms create additional barriers. ClearCal reduces unnecessary decision effort, visual density, and memory burden without hiding information permanently or taking control away from the user.

**Primary audience:** Students and other people with busy schedules; people with ADHD, executive-function or other cognitive accessibility needs, color-vision differences, and people who become overwhelmed by clutter. The same app must remain usable by everyone. A user does not need to disclose a disability or diagnosis to use an accessibility feature.

**Design principles:**

- **Universal/inclusive design:** one interface for everyone, with equivalent accessible alternatives built in. Do not create an inaccessible normal version plus a separate “accessible” page.
- **Progressive disclosure:** show the smallest useful amount of information first, then reveal details on demand; preserve information in the underlying data.
- **User control:** suggestions explain their rationale; no automatic commitment or rescheduling without consent. Allow edits, undo or confirmation, and clear recovery paths.
- **Meaning beyond color:** pair category colors with distinguishable icons, readable labels and accessible names.
- **Consistency and simplicity:** stable navigation, plain language, clear status feedback, and minimal required fields.
- **Measurable usability:** the app should let users create and find events, manage flexible tasks, customize appearance, and navigate views independently.

ClearCal is a scheduling tool, not a diagnostic or therapeutic tool. It makes no claim that a palette treats any health condition.

## 2. Scope and global navigation

### 2.1 Integrated navigation

The desktop shell consists of a left navigation/filter sidebar and center content. Event and task-block details open in a centered modal dialog above the page at every screen width, so opening details never changes the calendar layout (user-confirmed 2026-12-02, ADR-044). On a narrow screen use a collapsible navigation drawer. The exact styling can evolve, but the structure and functionality must remain consistent.

| Navigation item | Destination / behavior | Requirement |
|---|---|---|
| ClearCal brand | Return to Today; preserve saved preferences | FR-001 |
| Today | Chronological agenda for selected day; date navigation, view density, events and tasks | FR-002 |
| Calendar | Month and week calendar, agenda option; same items and filters | FR-003 |
| Add Event | Open one creation dialog; choose Fixed event or Flexible task | FR-006, FR-007 |
| Tasks | Unscheduled, suggested, scheduled, completed tasks; clear progress and next action | FR-008 |
| Focus Mode | Temporarily simplify selected day and show important upcoming items | FR-021 |
| Settings / Accessibility | Palette, high contrast, default density, scheduling hours, data controls | FR-017–020 |
| My Calendars | Collapsible left-sidebar section below a divider: heading with chevron and a compact Add calendar (+) button with tooltip; Select all / Deselect all buttons; one row per calendar (visibility checkbox, category icon and color, name, three-dot menu with Edit calendar and Delete calendar); a "N of M calendars visible" count. Add and Edit dialogs name the fields "Calendar name" and "Default category" and show a live preview of the sidebar row. Visibility and the collapsed state are display-only and persist. Import arrives in Phase 5 | FR-004, FR-005, FR-019 |
| View options panel | Collapsible right-hand panel on Today and Calendar, titled "View options". Holds display preferences, starting with information density (Minimal, Balanced, Detailed); legend and filters join it later. A "View options" button in the date navigation row (next to "Go to date") expands and collapses it. The expanded state persists. Desktop (≥1280 px): a 288 px rail that shares the right column with event details (selecting an event temporarily replaces the panel; closing it restores the previous state, and never changes the saved preference). Narrower screens: a modal dialog. | FR-014, FR-019 |
| Week and priority filters | Show chosen week(s) within the month; high, medium, low, unlisted, all | FR-015, FR-016 |

The Tasks destination is an implementation addition to make unscheduled flexible tasks discoverable. It is not a separate disconnected application. Add Event remains the primary creation action, and Today must still expose a concise summary of unscheduled tasks.

### 2.2 Layout example — Today / Agenda

Original visual reference: `HCI Designing Alternatives.pptx`, slides 8 and 11; also `Final Presentation.pptx`, slide 5. The original agenda mockup (labeled MyCal before the rename to ClearCal) uses a left sidebar, rounded pastel event cards, a three-position density control, and a right settings/event preview panel. Preserve this familiar hierarchy. The following wireframe is an original implementation guide, with fictional data:

```text
┌───────────────────────────────────────────────────────────────────────────────┐
│ ClearCal       Today · Mon, Nov 30             [<] [Today] [>]    [+ Add event]  │
├──────────────────┬───────────────────────────────────────┬────────────────────┤
│ Today            │ Information density                  │ Event preview      │
│ Calendar         │ [Minimal] [Balanced] [Detailed]        │ CSCE 436 · Class   │
│ + Add Event      │                                       │ 8 AM – 11 AM       │
│ Tasks            │ 8:00 AM  [book]  Class 1 and 2     >  │ Location / tags    │
│ Focus Mode       │ 11:30 AM [task]  Study for a test  >  │ Description        │
│ Settings         │ 6:00 PM  [group] Club meeting      >  │ [Edit] [Delete]    │
│                  │ 8:00 PM  [work]  Job               >  │                    │
│ My Calendars     │                                       │ Accessibility      │
│ ☑ Class          │ Flexible tasks needing a time: 1       │ [Color palette]    │
│ ☑ Homework       │ [Review tasks]                        │ High contrast [ ]  │
│ ☑ Meetings       │                                       │ [View mode help]    │
│ ☑ Personal       │                                       │                    │
│ + Add Calendar   │                                       │                    │
└──────────────────┴───────────────────────────────────────┴────────────────────┘
```

Selecting a card opens its details in a centered modal dialog (close with ✕, Escape, or its actions; focus returns to the card). At desktop widths target about 230–260 px left sidebar and a flexible center; adapt to available width. No horizontal page scrolling on mobile except an intentionally scrollable calendar grid with an accessible agenda alternative.

### 2.3 Layout example — Calendar (month)

Original visual reference: `HCI Designing Alternatives.pptx`, slides 6 and 10. The hand-drawn month sketch has previous/next arrows, a month heading, an accessibility button, a Month dropdown, week and priority legend filters, and imported calendars. `HCI Discover Reqs.pptx`, slide 5, illustrates an existing busy dark calendar as context; do not reproduce that crowded interface as the final design.

```text
┌───────────────────────────────────────────────────────────────────────────────┐
│ ClearCal   [<] [Today] [>]    December 2026   [Week][Month][Agenda] [+ Add]    │
├──────────────────┬────────────────────────────────────────────────────────────┤
│ My Calendars     │ Sun     Mon      Tue      Wed      Thu      Fri      Sat   │
│ ☑ Class          │ ────────────────────────────────────────────────────────── │
│ ☑ Homework       │ 29       30       1        2        3        4        5    │
│ ☑ Meetings       │          [Class]  [Class]  [Class]   [Class]  [Class]      │
│ ☑ Personal       │          [Study]  ...                                      │
│ + Add / Import   │ ────────────────────────────────────────────────────────── │
│ Weeks            │ 6        7        8        9        10       11       12   │
│ ☑ All            │                                                            │
│ □ Week 1         │ ────────────────────────────────────────────────────────── │
│ □ Week 2 ...     │ 13       14       ...                                       │
│ Priorities       │                                                            │
│ ☑ All            │ Show at most a few cards; “+ 3 more” opens day details.     │
│ □ High □ Medium  │                                                            │
│ □ Low □ Unlisted │                                                            │
│ [Accessibility]  │                                                            │
└──────────────────┴────────────────────────────────────────────────────────────┘
```

Week filtering must preserve the month context. Rows outside the selected week remain visible; their event cards are hidden or clearly muted, not deleted. Derive the actual number of display rows (including a fifth or sixth week when needed), instead of hardcoding exactly four weeks. A clear active-filter summary and Reset filters button prevent users from thinking hidden events disappeared.

### 2.4 Layout example — create or edit an item

```text
┌────────────────────── Add event or task ───────────────────────┐
│ [ Fixed event ] [ Flexible task ]                             │
│ Title *             [____________________________________]     │
│ Calendar/category * [ Class ▼ ]     Priority [ Unlisted ▼ ]   │
│                                                               │
│ FIXED EVENT                       FLEXIBLE TASK               │
│ Date * [select]                   Duration * [180 minutes]     │
│ Start * [09:00] End * [09:50]     Deadline * [date + time]     │
│ Repeat [Weekly / custom ▼]        Preferred dates / hours     │
│ All day [ ]                       Allow split [optional]      │
│                                                               │
│ More details (optional) ▾: location, description, tags         │
│ [Cancel]              [Save event] OR [Find scheduling times]  │
└───────────────────────────────────────────────────────────────┘
```

Show just the active event-type fields; the two columns above are illustrative, not simultaneous UI. When editing, preserve existing values. Render field-specific validation next to inputs and an accessible error summary; users should not lose typed input if validation fails.

### 2.5 Layout example — suggestions and task management

```text
Tasks                                          [+ Flexible task]
[Unscheduled] [Scheduled] [Completed] [All]
Study for a test • 3 hours • due Fri 10 AM • High priority
→ [Find times]
    Suggestions for this task
    ○ Mon 11:00 AM – 2:00 PM (one block, before deadline)
    ○ Tue 12:00 PM – 3:00 PM (one block, before deadline)
    ○ Split: Mon 11 AM – 12 PM + Tue 12 PM – 2 PM (only with approval)
    [Change preferences] [Cancel] [Confirm selected plan]
```

Avoid overwhelming the user with every possible slot. Show a small ranked list (default maximum three plans) and an option to load additional options if the user needs them. Clearly state which times are suggestions, not already committed. If no plan works, explain whether duration, deadline, preferred range, or the existing commitments prevent a fit; offer valid changes and manual scheduling without silently breaking constraints.

## 3. Functional requirements and acceptance criteria

Each requirement below is mandatory at release unless stated otherwise. Test IDs are stable; use them in automated test names and manual verification notes. Requirements apply across routes and display modes.

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-001 | Unified app shell and navigation | Today, Calendar, Add Event, Tasks, Focus Mode, Settings and My Calendars are accessible from one shell. Selecting a destination does not reset persisted data or settings. (AT-01) |
| FR-002 | Daily card agenda | Selected day lists fixed and scheduled task blocks in start-time order, with all-day items grouped separately. Date arrows and Today update it correctly. Empty days show a useful message and add action. (AT-02) |
| FR-003 | Month/week/agenda views | Show accurate day boundaries, dates, weekday labels, month transitions, today indicator, and event summaries. Click a date or overflow indicator for the full agenda. Changing views never changes the actual schedule. (AT-03) |
| FR-004 | Calendar management | Create/rename/select/delete a named calendar and assign event color/category. Show/hide calendars via labeled checkboxes without altering stored items. Warn before deleting a calendar containing items and require explicit choice to move them or delete them. (AT-04) |
| FR-005 | Import existing calendars | Provide `.ics` import and real Google Calendar read-only authorization, calendar selection, preview, confirm, import summary, and manual refresh for Google. Avoid duplicates; handle failures without partial corrupt writes. See §7. (AT-05, AT-06) |
| FR-006 | Fixed event CRUD | Accept title, calendar/category, date, start/end, priority if desired; support optional location, description, tags and all-day. Edit and delete from preview. Reject invalid intervals. Existing events are not automatically moved. (AT-07) |
| FR-007 | Flexible task CRUD | Accept title, required duration, deadline date/time, calendar/category, preference windows, priority, optional details. A new task can be saved unscheduled or proceed directly to suggestions. Edit or delete independently of fixed events. (AT-08) |
| FR-008 | Task management | Unscheduled, scheduled, partially scheduled (after canceling a block), and completed tasks are discoverable. Show remaining duration and deadline; mark a task complete and undo. State changes reflect in Today, Calendar and Tasks. (AT-09) |
| FR-009 | Recurring commitments | Support daily and weekly recurrence with selectable weekdays, optional end date/count, and no-repeat option. Repeated instances appear on correct dates and block scheduling on each occurrence. Offer explicit edit/delete scope for a single occurrence or the series; if single-instance overrides are unavailable in development, the release is incomplete. (AT-10) |
| FR-010 | Preferred scheduling windows | Settings define default allowed weekdays/time ranges; individual flexible tasks can override with preferred date and time windows. Effective windows intersect the deadline and any earliest date. Users may manually relax preferences with clear notice, but never silently. (AT-11) |
| FR-011 | Batch scheduling suggestions | Generate several meaningfully different candidate schedules for all eligible flexible tasks together, around fixed events (including hidden calendars), accepted task blocks, effective availability, earliest starts and deadlines. Candidates are labeled by objective, never overlap busy time or each other, never start in the past, and allocate exact durations. Task ordering is most-constrained-first with priority as a weight (§4.3). Show rationale, totals and which tasks could not be fully scheduled. A single task is a batch of one. (AT-12) |
| FR-012 | Task splitting | A task's duration is total work, not necessarily one session. Tasks that allow splitting are explored both as one continuous session and as several sessions, even when a continuous session fits; the selected objective decides which is preferred. Sessions respect optional minimum and maximum lengths (§4.3). Tasks that do not allow splitting get exactly one session. Show total duration, dates/times and number of sessions. Nothing is committed without explicit confirmation. (AT-13) |
| FR-013 | Confirm, reorganize and manually rearrange | Preview candidates, then confirm one atomically after revalidation against the latest state and clock; stale plans are rejected; the whole operation is one Undo. Two modes share one engine: Keep existing schedule (default) schedules only remaining work; Reorganize flexible tasks may move future flexible blocks but never discards previously allocated time. Users can still move or resize blocks by edit dialog; drag may be added but cannot be the only way. Warn if a manual move overlaps a commitment or misses a deadline. (AT-14, AT-37) |
| FR-014 | Information density and event detail | Minimal shows time, icon, title; Balanced adds short details such as location or tags; Detailed shows full time, location, description, category, priority, and task status/deadline as applicable. Missing fields are omitted elegantly. Expand any card in any mode, with edit/delete. Persist chosen default. (AT-15) |
| FR-015 | Week filters | In month view, select any displayed week(s) or All. Preserve grid context, filter event cards not data, show effective filter state, provide reset. Handle months with 4–6 rows. (AT-16) |
| FR-016 | Calendar and priority legend | Labeled category icons and swatches explain event meaning; category/calendar visibility toggles and priority selections (high, medium, low, unlisted, all) combine logically with selected dates. Important tasks are visibly labeled, not only colored. (AT-17) |
| FR-017 | Editable palette | Accessibility entry opens a palette chooser. Presets (Default, Colorblind-friendly, Muted, High contrast) are read-only: each names the color of every category in text, and choosing one changes the whole app (page and surface colors, text, buttons, focus outline) as well as category colors. A Custom option accepts valid HEX and RGB inputs for each category and for the app accent; preview before save, cancel, reset to default and undo. Invalid or unreadable colors trigger useful warnings and are not saved; button text is always a computed safe color. (AT-18) |
| FR-018 | High contrast | Explicit toggle applies a readable theme across calendar, agenda, modals, controls, legends and focus indicators. Category colors remain distinguishable with icons/labels. Toggle can be disabled and preferences persist. (AT-19) |
| FR-019 | Preferences persistence | Save density, theme, palette, visible calendars and filters, schedule windows and focus choices. Refresh retains data; reset preferences does not delete calendar entries. (AT-20) |
| FR-020 | Data persistence and recovery | All domain writes go through the async repository abstraction. Persist valid local state across refreshes; provide helpful corruption/quota/storage-unavailable errors, a backup export and reset with confirmation. Make future Supabase migration possible (§8). (AT-21) |
| FR-021 | Focus Mode | Enter a simplified, reversible view with Minimal cards and reduced ancillary panels; show next events and high-priority/upcoming tasks. Show what is omitted and allow exit without losing the prior density, filters, or data. (AT-22) |
| FR-022 | Status and error prevention | Announce successful save/delete/import, scheduling or validation errors, progress and empty states. Undo deletion where possible or use confirmation. Apply no changes on cancel. (AT-23) |
| FR-023 | Demo and study mode | Create a sample workspace from the standardized fictional schedule of §10; reset to the same starting state with confirmation; no external account needed. Testers must be able to start blank for task 1 and use the sample workspace for task 2. Additionally offer a separate **Example data** workspace (§10.4) for exploring and testing every feature; it is never used in the study. (AT-24, AT-34) |
| FR-024 | Dark mode | An Appearance setting offers Light, Dark and Match my device (follows the system `prefers-color-scheme`); Light is the default. Dark restyles every page, dialog, control, legend and focus indicator with text ≥4.5:1 and essential non-text ≥3:1, works with every palette (including Custom), and keeps category icon, name and color. Category colors are lightened for display on dark surfaces without changing the saved color. High contrast works with each appearance: light high contrast, or dark high contrast with Dark or a dark device under Match my device (ADR-080). The choice persists and is operable by keyboard. (AT-35) |
| FR-025 | Motion and Reduce motion | Page changes cross-fade and slide (Previous/Next slide in the direction of travel) using the browser's View Transitions through React's `<ViewTransition>`; cards, dialogs, toasts and disclosures animate in; hover and press give small feedback; changing appearance or palette fades colors. A **Reduce motion** switch in Accessibility (also on when the device asks for reduced motion) replaces every slide, rise and zoom with a short cross-fade, like iOS. Animations are never required: focus moves to the new page heading, announcements and state do not wait for them, no flashing, each animation under 0.4 s. The choice persists and is operable by keyboard. (AT-36) |

**Additional quality requirements (SHOULD):** Search by title/description with clear filters, mobile responsive layout, settings reset, local JSON export/import for backup, keyboard-friendly overflow list, concise first-use help. These are supporting capabilities, not a substitute for the functional requirements. Task completion and backup/export are included as practical implementation support; they were not explicitly named in the original design alternatives.

**Out of scope for initial release (MAY later):** AI / natural-language scheduling, calendar notifications and email reminders, collaborative editing, live push synchronization, automatic updates to Google, native mobile apps, payments, account management, cross-device sync, telemetry collection and long-term usage tracking. Do not add these before core accessibility and evaluation flows function. Supabase remains an optional upgrade (§8).

## 4. Scheduling engine specification

### 4.1 Flexible task definition

A fixed event has a known start and end (a class, meeting or appointment). A flexible task has a required amount of work and a deadline, but the start time can be selected. For example, “Study for a test for three hours before Friday 10 AM” is flexible. The engine proposes when to do the work around fixed events. All task blocks are linked to the same task; splitting does not create independent tasks. Completed duration is distinct from merely scheduled duration.

### 4.2 Inputs, outputs, and invariants

- **Input**: task id, remaining unscheduled minutes, earliest allowed date/time (optional), deadline, effective preferred date/time windows, priority, current local time, expanded fixed/recurring/imported busy intervals, accepted task blocks, configured time zone, scheduling granularity, splitting permission/constraints.
- **Output**: a result with 3 to 5 meaningfully different `ScheduleCandidate` values (each holding per-task allocations as `SchedulePlan`-style block lists, totals, score components, an objective label and a plain-language explanation), plus search statistics, unscheduled tasks with reason codes and suggested adjustments. Partial candidates are labeled as partial and always rank below complete ones. A proposal alone never writes the schedule.
- Time intervals use half-open boundaries `[start, end)`: back-to-back events are permitted. All task blocks have positive duration; no plan exceeds deadline or allowed range. Do not double-book accepted task blocks or busy fixed events. Hidden calendar events STILL block scheduling because visual filtering is not availability filtering. A user marking an imported event as free/busy must see its effect.
- A fixed event can coexist with another fixed event if the user explicitly confirms the overlap; the solver blocks their union. Automatically generated flexible suggestions never overlap busy commitments.
- Keep dates and duration arithmetic explicit. Store timed instants in ISO UTC with an IANA zone for display and recurrence. Store all-day boundaries as local date strings with exclusive end date; do not shift all-day events across time zones. Treat midnight as next day's 00:00.
- **Time grid and exact durations.** Block starts lie on a 15-minute grid aligned to the epoch (equal to local quarter-hours in every current IANA zone). Durations are exact whole minutes and are never rounded. Block ends may be off-grid; the next start is the next grid point. Free intervals may have arbitrary boundaries, so the earliest start inside `[a, b)` is the first grid point at or after `a`, and a block fits only if `start + length <= b`. Session lengths are exact whole minutes: only start times are on the grid, so two 50-minute sessions are valid. The generator proposes lengths from a bounded set of rules instead of enumerating every duration: quarter-hour distributions first, the balanced exact division of the need into k sessions, maximum-length-first with a too-short remainder rebalanced, and a distribution that fits the free runs when their lengths are known. A task whose bounds admit no whole-minute distribution (`k*min <= need <= k*max` for no k) is provably impossible. The generator and the validator use the same grid module.
- **Session rules.** Defaults: minimum session 30 minutes, no maximum. Optional per-task `minSessionMinutes` and `maxSessionMinutes` override them. Every session is at least the minimum, except that a task whose entire remaining need (duration minus preserved minutes) is below the minimum is scheduled as exactly one session of that length. Touching sessions of one task count as one session. A task that does not allow splitting gets exactly one session.
- **Horizon.** The search horizon ends at the earlier of the latest eligible deadline and local midnight 182 days after today. A task whose deadline lies beyond it is reported as "searched until <date>" and is never declared infeasible because of the clipped time. Recurrence expansion must never silently omit busy time: if an expansion is truncated the engine returns an error and no candidates.
- **Hard constraints** (never relaxed by the engine): no overlap with busy time (all calendars including hidden, busy events including all-day, preserved blocks) or among new blocks; no start before now rounded up to the grid; start at or after the earliest start; end at or before the deadline; inside the permitted windows (a task's own windows replace the default windows); exact total duration for a fully scheduled task; session rules; fixed events, completed tasks, past and ongoing blocks never change. Relaxing a deadline, earliest start, window, split permission, duration or session bound is advice the user applies through the normal editors, never a silent engine decision.
### 4.3 Scheduling engines (pure, deterministic TypeScript)
Two engines are supported (ADR-079). **Find times** plans one task at a time from its row or block details (ADR-035 to ADR-042: ranked continuous or split plans, explanations, no-plan diagnosis, conflict notices). **Generate schedules** plans all eligible tasks together in Keep or Reorganize mode, as specified below. Both write only through atomic, revalidated commands with Undo.

#### Batch scheduling algorithm
```text
generateSchedules(snapshot, now, request):          // request.mode: 'keep' (default) | 'reorganize'
  context   = eligible tasks, remaining need, preserved and movable blocks, merged busy time, usable time per task
  relax     = max-flow and per-task necessary conditions (soundly proves infeasibility; never proves feasibility)
  runs      = for each strategy x ordering: iterative limited-discrepancy search with a node counter
  valid     = runs filtered by an independent validator
  result    = dedupe, rank, select 3-5 meaningfully different candidates, never pad
```
- **Ordering:** most constrained first, recomputed after each placement: `need / usable minutes x priority weight x (cannot split ? 1.25 : 1)`, with weights high 1.30, medium 1.15, low and unlisted 1.00, then earlier deadline, higher priority and stable id. A low-priority task with little available time may precede higher-priority tasks.
- **Splitting:** for tasks that allow it, both continuous and split arrangements are enumerated even when a continuous session fits; the strategy decides which is preferred.
- **Strategies:** Balanced workload, Finish early, Fewer interruptions, More breathing room, and Least changes (reorganize only). Scores and weights are centralized constants documented in `docs/decisions.md` and tunable.
- **Scoring (all raw values lower is better; each is scaled 0 to 1 across the candidates compared, equal values give 0):** *Finish early* = mean over scheduled tasks of (last end - now) / (deadline - now), clamped to [0, 1]. *Fewer interruptions* = sessions beyond one per scheduled task + 0.1 x distinct days used. *Balanced workload* = population standard deviation of daily task minutes over the days that offer usable time. *More breathing room* = blocks closer than 15 minutes to another block or busy time + 2 x hours above 6 h on a day. *Least changes* (Reorganize) = existing blocks not kept + displacement hours / 168. Composite weights (`SCHEDULING.scoring`): early 0.35, fragmentation 0.25, balance 0.25, breathing 0.15; in Reorganize early 0.28, fragmentation 0.20, balance 0.20, breathing 0.12, change 0.20. Scoring never validates and never rejects.
- **Selection and diversity:** after exact deduplication on the canonical schedule (final sessions per task, independent of block order, ids and search path), the acceptance check (the independent validator in step 5) drops invalid candidates, scores are normalized over what remains, and candidates are chosen: best overall, then the best candidate of each objective, then the next best, each only if its distance to every chosen one reaches `max(60, 0.1 x larger placed minutes)`. Distance per task = minutes of scheduled time only one has + 30 per session more or fewer. At most five are returned, fewer when fewer meaningful alternatives exist, never padded. A skipped near-identical champion is credited to the candidate that stands in for it (`represents`).
- **Ranking:** complete schedules always rank above partial ones. Among partial candidates the engine reports priority-weighted unscheduled minutes (weights high 4, medium 3, low 2, unlisted 1), total scheduled and unscheduled minutes, the number of fully accommodated tasks, unscheduled minutes by priority and previously allocated minutes preserved, and keeps meaningfully different partial alternatives that offer different coverage trade-offs: partial candidates are ordered by priority-weighted unscheduled minutes, then total unscheduled minutes, and a partial candidate beaten on both measures is not returned. Partial candidates are returned only when no complete candidate exists. Partial candidates are never presented as complete solutions.
- **Feasibility claims:** only a candidate that passed the independent validator proves feasibility. The relaxed max-flow, necessary-condition checks and diagnostics may prove infeasibility; a successful relaxation proves nothing. Results are `feasible-found`, `infeasible-proven` or `unknown`; hitting a search limit is never a proof. The engine never claims the number of possible schedules.
- **Modes:** *Keep existing schedule* (default) treats every existing block as busy time and schedules only remaining work. *Reorganize flexible tasks* may move future blocks (start at or after now rounded up) of non-completed tasks; fixed events, completed tasks, past and ongoing blocks stay untouched and count as previously allocated time (never as completion, and no task is marked completed automatically). Every task keeps at least its previous total scheduled minutes, otherwise the candidate is invalid; if no valid reorganization exists the existing schedule is retained and the limitation is stated. Blocks that already conflict are kept and flagged, never silently repaired.
- **Validation:** every candidate is validated independently (eligibility, busy time including hidden calendars, windows, earliest start, deadline, horizon, grid, session rules, totals, preserved allocation and its own claims) before scoring. Only validated candidates are presented, and only a validated complete candidate makes the result `feasible-found`.
- **Confirmation:** a plan carries a scheduling fingerprint (events, exceptions, scheduling fields of tasks including priority, blocks, scheduling windows, time zone; excluding display preferences, calendar visibility, titles and categories). Confirmation recomputes the context, rejects a changed fingerprint as stale, independently validates every new or moved block against the current state and clock, then applies all additions, moves and removals as one command, which is one revision-aware Undo.
- Recalculate only on explicit user action; never silently move already accepted items when new commitments arrive. If a new fixed event conflicts, signal the affected flexible task and offer an alternate plan.
### 4.4 User-facing scheduling flow and exceptional cases
Implemented as the **Generate schedules** dialog on the Tasks page (ADR-076): setup, background generation in a Web Worker (cancellable), compare up to five validated options, preview over existing commitments, then Apply with Undo.

1. Create/edit a flexible task. Validate duration, future deadline, and preferred time windows.
2. User chooses Generate schedules and a mode. Render a loading state only if needed, then the candidates. Explanations should say, e.g., “Fits your Monday preferred hours, has no conflicts, and finishes before Friday 10 AM.”
3. User may change preferences, choose a different plan, choose a split, or cancel. All candidates remain preview-only.
4. Confirm chosen plan. Revalidate against the latest data and the current time; if scheduling data changed or a conflict appeared, do not commit, explain and regenerate. On success, write linked blocks in a single transaction/snapshot and announce status.
5. Move/edit accepted blocks using a keyboard-accessible dialog. When increasing/decreasing task duration or changing deadline, ask which existing blocks to keep or cancel and revalidate. Canceling a task block returns its duration to unscheduled work.

Test exact fit, empty calendar, busy overlap, back-to-back boundaries, conflicting recurring commitments, hidden calendar busy time, deadline at midnight, task larger than any free interval, insufficient total time, invalid deadline/duration, all-day event, DST/time zones, duplicate confirmation, stale preview, and cancellation. Unit-test pure interval math independently of UI.

## 5. Visual design system and accessibility

### 5.1 Style direction

Use an original clean, generous card-based design inspired by the team's original agenda sketch: calm neutral background, restrained purple accent, tinted event cards, simple outline icons and ample whitespace. Do not overwhelm the interface with dashboard metrics. Make active navigation visibly selected, important actions prominent, secondary controls subtle, and detail settings discoverable.

| Token | Example light value | Purpose |
|---|---|---|
| `--surface-page` | `#F6F7FB` | Page background |
| `--surface-card` | `#FFFFFF` | Card / dialog surface |
| `--text-primary` | `#242437` | Primary text |
| `--text-muted` | `#52566A` | Secondary text, verify contrast |
| `--accent` | `#5B46C5` | Primary buttons / selected segment |
| `--border` | `#D5D8E1` | Decorative card/divider boundary only (1.42:1 on white — not for essential controls) |
| `--border-control` | `#80859A` | Input/control boundaries; 3.66:1 on card, 3.42:1 on page (WCAG 1.4.11, added v1.2) |
| `--focus-ring` | `#1748AB` | Visible focus |

**Chosen visual direction (v1.2, user-confirmed 2026-12-01): "Lavender Calm".**

- Palette: the light tokens above plus `--border-control #80859A`. All text pairs verified ≥4.5:1, controls and focus ≥3:1.
- Typeface: **Atkinson Hyperlegible Next** (Braille Institute; distinct I/l/1 and O/0), self-hosted via `@fontsource-variable/atkinson-hyperlegible-next` so it works offline. Times use tabular numerals. Sentence case everywhere; no all-caps labels.
- Event cards: category tint (12% of the category color over white; ink text ≥12.7:1) + 4 px solid category stripe on the inline-start edge + category icon + category name text. No drop shadows; structure comes from borders and tints. Radius hierarchy: cards 12 px, controls 8 px, chips fully round.
- **Signature element: the Today "time spine".** A left time column joined by a single vertical rule, with cards attached. Quiet "Free · <start> – <end>" rows show the gaps between commitments, and a "now" marker. Gap rows are hidden in Focus Mode if they add noise, and they are announced as plain text (no color-only meaning). Implemented in Phase 1 (FR-002).
- Motion is limited to dialog open and toast entry, and disabled under `prefers-reduced-motion`.
- High-contrast theme: page/card `#FFFFFF`, text `#000000`, accent `#2A1680` (13.8:1), control borders `#000000`, focus `#0000EE`.

These are recommended starting values, not finalized visual assets. Verify actual foreground/background combinations; never assume a color value alone is accessible. Category colors are user-editable, with independent tokens for background, border, icon and text. Reuse the same category color/icon/name in the agenda, calendar, legend, task list, filters and modal.

| Category | Example icon (Lucide) | Starting accent |
|---|---|---|
| Class | BookOpen | #2563A9 |
| Homework | FileText | #087F5B |
| Meetings | Users | #7048B5 |
| Personal | User | #B45309 |
| Exercise | Dumbbell | #A16207 |
| Work | Briefcase | #526078 |
| Other | Calendar | neutral |

The actual category catalog may be edited by the user, with a fallback icon. Fixed vs flexible type is a separate semantic marker, not determined by category (homework can be fixed or flexible). Priority is a textual label, not another meaning assigned to a single event color. Presets should include Default, colorblind-friendly alternatives suitable for different color vision needs, high contrast, and a calmer muted palette as a personalization option. Do not label a palette as clinically beneficial. Validate color inputs and automatically choose safe foreground colors or disallow failing combinations on essential controls. User colors must not break high contrast mode.

### 5.2 Accessibility requirements

These operationalize universal design and the evaluation report's WCAG 2.2 reference. Target WCAG 2.2 Level AA for the prototype; do not claim certified conformance without a full audit.

| ID | MUST requirement | Acceptance test |
|---|---|---|
| A11Y-001 | All core functions operable via keyboard, not just mouse or drag-and-drop | Tab through navigation, date/view controls, filter checkboxes, event details, add/edit/delete dialogs and suggestion confirmation; no trap or unreachable action. (AT-25) |
| A11Y-002 | Logical focus and semantics | Landmarks, heading hierarchy, skip-to-content link, native buttons/inputs, accessible names, visible focus. On open/close dialogs, move/restore focus correctly; Escape closes when appropriate. (AT-26) |
| A11Y-003 | Accessible names and non-color redundancy | Icons have meaningful associated text/accessibility names; decorative icons hidden from assistive tech. Legend explicitly shows category names. Read dates/times, selected filters, priority and event type correctly. (AT-27) |
| A11Y-004 | Contrast and readability | Check AA contrast: at least 4.5:1 normal text, 3:1 large text, and 3:1 where applicable to essential non-text UI components. High contrast mode affects every page. Avoid relying on pale tinted fills for text. (AT-19, AT-28) |
| A11Y-005 | Forms and feedback | Each input has a label and understandable error text; required/optional indicated; status announced using appropriate live regions without overwhelming. Group related options using fieldset/legend or equivalent. (AT-29) |
| A11Y-006 | Progressive disclosure without loss | All details remain available in each mode; selected density and filter state communicated. Focus Mode explains hidden content and can be reversed. (AT-15, AT-22) |
| A11Y-007 | Responsive, zoom-friendly experience | Support viewport/zoom changes and mobile reflow; no essential information clipped. Provide accessible list alternative to dense calendar grid and sufficient comfortable hit areas. (AT-30) |
| A11Y-008 | Screen-reader usable calendar | Calendar dates and events have full accessible names (e.g., “Tuesday December 1, Class, 10:30 AM to noon”). Prefer simple native semantic structures over an unnecessarily complex ARIA grid. If using grid navigation, implement and test the full keyboard model. (AT-31) |
| A11Y-009 | Respect preferences | No required animations; respect reduced motion, do not use flashing content; retain palette, density and contrast preferences. (AT-20, AT-32) |
| A11Y-010 | Dragging alternative (WCAG 2.5.7) | Any drag interaction (move/resize task block) has a single-pointer and keyboard alternative via an edit dialog with time inputs or buttons. (AT-14, AT-25) |
| A11Y-011 | Target size (WCAG 2.5.8) | Interactive targets at least 24×24 CSS px; primary actions aim for 44×44 px. Calendar cells and event cards meet this at mobile width. (AT-30, AT-33) |
| A11Y-012 | Focus not obscured (WCAG 2.4.11) | Sticky headers, toasts, drawers and panels never fully hide the focused element; scrolling keeps focus visible. (AT-26, AT-33) |
| A11Y-013 | Keyboard models and shortcuts (WCAG 2.1.4) | Segmented controls, plan choices, and any grid follow ARIA Authoring Practices keyboard patterns (arrows within, Tab out, Enter/Space activate). No single-character shortcuts unless they can be turned off or remapped. (AT-25, AT-33) |
| A11Y-014 | Consistent help and settings (WCAG 3.2.6) | Help and the Accessibility settings entry appear in the same relative location on every page. (AT-33) |
| A11Y-015 | Redundant entry and color input (WCAG 3.3.7) | Flows never ask for the same information twice; the Custom palette always offers typed HEX and RGB inputs (never a pointer-only color picker); presets are read-only. (AT-18, AT-29) |

Accessibility panel example:

```text
Accessibility settings                         [Close]
Information density  [Minimal][Balanced][Detailed]
High contrast        [On / Off]
Palette              [Default] [Colorblind-friendly] [Muted] [Custom]
Category             [icon] Homework  [swatch]  HEX [#087F5B]
                     RGB [8] [127] [91]    Contrast status: readable
[+ Add color/category]       [Reset palette]       [Save changes]
```

Global changes preview immediately where safe, but persist only on Save or a clear user-initiated setting toggle. Cancel must restore the previous state. Announce selection and success; do not rely on color swatches alone.

## 6. Domain data model and state integration

Use stable UUIDs; `createdAt`, `updatedAt`, and `schemaVersion` enable validation/migrations. These TypeScript shapes are contracts, not the database implementation. The database must be replaceable.

```ts
type Id = string;
type ISOInstant = string; // ISO-8601 UTC instant
type LocalDate = string; // YYYY-MM-DD
type LocalTime = string; // HH:mm (24h)
type Priority = 'high' | 'medium' | 'low' | 'unlisted';
type Density = 'minimal' | 'balanced' | 'detailed';
type CalendarSource = 'local' | 'ics' | 'google';
interface Calendar { id: Id; name: string; categoryId: Id; source: CalendarSource; sourceCalendarId?: string; }
interface Category { id: Id; name: string; icon: string; color: string; }
interface SourceRef { provider: 'ics' | 'google'; externalCalendarId: string; externalEventId: string; recurrenceInstanceKey?: string; importedAt: ISOInstant; }
interface CommonItem { id: Id; calendarId: Id; categoryId: Id; title: string; priority: Priority; location?: string; description?: string; tags: string[]; createdAt: ISOInstant; updatedAt: ISOInstant; }
interface Recurrence { frequency: 'daily' | 'weekly'; interval: number; weekdays?: number[]; untilDate?: LocalDate; count?: number; }
interface TimedSpan { allDay: false; start: ISOInstant; end: ISOInstant; timeZone: string; }
interface AllDaySpan { allDay: true; startDate: LocalDate; endDateExclusive: LocalDate; timeZone: string; }
interface FixedEvent extends CommonItem { type: 'fixed'; span: TimedSpan | AllDaySpan; busy: boolean; recurrence?: Recurrence; source?: SourceRef; }
interface RecurrenceException { eventId: Id; originalOccurrenceKey: string; cancelled: boolean; override?: Partial<FixedEvent>; }
interface TimeWindow { daysOfWeek: number[]; startTime: LocalTime; endTime: LocalTime; startDate?: LocalDate; endDate?: LocalDate; }
interface FlexibleTask extends CommonItem { type: 'flexible'; durationMinutes: number; deadline: ISOInstant; earliestStart?: ISOInstant; preferredWindows?: TimeWindow[]; allowSplit: boolean; minSessionMinutes?: number; maxSessionMinutes?: number; completedAt?: ISOInstant; }
interface TaskBlock { id: Id; taskId: Id; start: ISOInstant; end: ISOInstant; }
interface SchedulePlan { taskId: Id; blocks: Array<{ start: ISOInstant; end: ISOInstant }>; totalMinutes: number; reasonCodes: string[]; description: string; }
type WeekStart = 0 | 1; // 0 = Sunday, 1 = Monday
interface FocusRestore { density: Density; visibleCalendarIds: Id[]; visiblePriorities: Priority[]; visibleWeekKeys: string[]; }
interface Preferences { density: Density; highContrast: boolean; paletteId: string; visibleCalendarIds: Id[]; visiblePriorities: Priority[]; visibleWeekKeys: string[]; schedulingWindows: TimeWindow[]; timeZone: string; weekStartsOn: WeekStart; focusMode: boolean; focusRestore?: FocusRestore; viewOptionsExpanded?: boolean; calendarsExpanded?: boolean; }
interface AppSnapshot { schemaVersion: number; revision: number; calendars: Calendar[]; categories: Category[]; fixedEvents: FixedEvent[]; recurrenceExceptions: RecurrenceException[]; flexibleTasks: FlexibleTask[]; taskBlocks: TaskBlock[]; preferences: Preferences; }
```

**v1.2 model rules (see §14.4):** `Category.color` is the single source of category color (palette presets and the editor rewrite it; there is no `Preferences.categoryColors`). `Calendar.categoryId` is the default category for new items; each item's `categoryId` may override it. Task completion is task-level only (`FlexibleTask.completedAt`); task blocks carry no completion state. `RecurrenceException.originalOccurrenceKey` is the occurrence's original start ISO instant for timed events, or its `LocalDate` for all-day events.

**Representation choices:** imported recurring instances that cannot be faithfully represented by the app's local recurrence subset are expanded into bounded stable instances, with source identity retained. Support ICS recurrence expansion through the parser and Google expansion via API; do not silently drop recurrence exceptions. Keep provenance and import coverage metadata separately from the actual calendar items, for refresh/deduplication. Store new explicit task blocks instead of duplicating tasks as fixed events. Derive status from completion and total accepted block duration rather than maintaining conflicting flags. Enforce foreign keys/references in repository validation.

### 6.1 One canonical data flow

```text
 UI views (Today / Calendar / Tasks / Settings / Focus)
         │ actions and selectors
         ▼
 Application services and typed domain commands
         ├── Pure domain validation and scheduling engine
         ├── Import adapters (ICS / Google -> normalized events)
         └── CalendarRepository interface
                   ├── LocalStorageRepository (now)
                   └── SupabaseRepository (later)
                              │
                    Persisted canonical data
         ▲
 Shared state/store receives committed snapshot, derived selectors refresh all views
```

One central store/reducer (React Context + reducer is sufficient initially) holds loaded state and session-only UI state. Components call domain commands such as `createEvent`, `rescheduleTaskBlock`, `confirmPlan`, `setDensity`, `commitImport`. All data changes refresh relevant selectors. Use one common function to expand recurring events and combine fixed events with accepted task blocks for each date range. Use shared filters for the visible schedule, but unfiltered busy commitments for scheduling. Separate view state (selected day, open modal, draft form, previewed plan) from persistent domain state. Avoid importing persistence implementations or calling LocalStorage directly inside any React view.

### 6.2 Integration invariants

- A newly created fixed event immediately appears in Today and Calendar; the scheduler sees it without refresh.
- Adding flexible task suggestions does not add calendar entries until confirmation. Confirmed blocks appear in Today, Calendar, Tasks, and event preview with task information.
- Edit/delete an event, task, block, recurrence occurrence, or calendar once; every view reflects the change. Delete a task with its blocks atomically, after confirmation.
- Category/icon/color changes propagate throughout all views and legends. Palette settings do not mutate event identity. Hidden calendars do not erase stored data or block calculations.
- Density switching and Focus Mode change presentation only. Display settings cannot alter schedules. Display-only preference changes (density, View options state) are saved but never enter Undo history: they must not replace or invalidate the Undo for a delete or other data change, and Undo keeps the user's current display preferences. Calendar visibility (individual, Select all and Deselect all) and the My calendars collapsed state are display-only too. Undo applies visibility per calendar, so a restored calendar returns with the visibility it had before it was deleted while later changes to other calendars are kept. Hidden calendars still block scheduling, and with none visible, new events and tasks still default to the first calendar.
- Imported events share the normal event/legend/rendering path but retain provenance. Refresh or reimport never changes external Google calendars or creates duplicates.
- Every persistent mutation validates against the latest revision; on failure surface an intelligible error and preserve previous state.

## 7. Calendar importing: ICS and Google Calendar (both mandatory)

### 7.1 Common import UI and behavior

```text
Add Calendar
[Create calendar] [Import .ics file] [Connect Google Calendar]
Choose source → Select calendar(s) / date range → Preview → Confirm
Result: 12 added, 3 updated, 1 skipped; [View calendar] [Import another]
```

- Normalize to `Calendar`, `Category`, `FixedEvent` and source reference models; preview names, time ranges, count and warnings before any write. Use locally generated IDs and stable external keys; never use a title alone as identity.
- Imports are user-initiated. Reimport same source/calendar/UID/instance does not duplicate entries. Show missing fields, unsupported rules or malformed dates as warnings; retain valid entries only with explicit preview/confirmation, never present a failed import as success.
- Support timed and all-day events, timezone-aware times, and recurring occurrences with explicit bounds. For evaluation use a supplied fictional `.ics` fixture; no participant personal data is needed.
- Imported events can be edited locally only. Define refresh policy: retain user overrides as a separate local layer (e.g., local edited title or local busy setting); do not overwrite silently or push changes outward. Deleting an imported entry locally should be a local exclusion/tombstone unless the user asks to restore it. On refresh update/remove only provider-backed instances covered by the successfully fetched range; keep local items intact and do not remove anything outside the range or after an incomplete fetch. Alternatively offer a clearly labeled replace-preview with explicit confirmation if implementing overrides first is complex.

### 7.2 ICS requirements

Use a maintained iCalendar parser such as `ical.js` rather than hand-rolling line folding, recurrence and timezone parsing. Validate extension/content and reasonable size before parsing; do all file processing locally. Read VEVENT properties: UID, SUMMARY, DTSTART, DTEND/DURATION, DESCRIPTION, LOCATION, RRULE, EXDATE, RECURRENCE-ID, TZID, TRANSP when available. Support common event recurrences and exceptions within a selected bounded range; preserve or report unsupported properties. Use UID + calendar source + occurrence identity for deterministic deduplication. File import should work offline after app load; never upload private ICS contents to the application's hosting provider.

### 7.3 Real Google Calendar read-only connection

This is a confirmed requirement, not just a mock button. Use the Google Identity Services browser token model for user-triggered authorization and the Calendar REST API. Register a Google Cloud project, enable Calendar API, configure OAuth consent and authorized JavaScript origins for localhost and the deployed app. Add test users if the consent configuration requires them. Set `VITE_GOOGLE_CLIENT_ID` in the local/deployed environment; the OAuth client ID is public configuration, never put a client secret or refresh token in the browser/repository.

- Request minimum read scopes that allow listing selected calendars and reading events (check scope compatibility in official docs): `https://www.googleapis.com/auth/calendar.calendarlist.readonly` and `https://www.googleapis.com/auth/calendar.events.readonly`, or the compatible read-only Calendar scope if necessary. Do not request write access.
- Use `google.accounts.oauth2.initTokenClient` and explicit Connect/Refresh interaction. Keep access token in memory only. Handle expiration by prompting the user to reconnect, not attempting silent persistent credentials. Disconnect clears/revokes the token when appropriate; offer separate choice to remove imported data from this browser.
- Fetch the user's `calendarList.list` with pagination, then list events for selected calendars and bounded date range; use `singleEvents=true` for expanded instances, `timeMin`/`timeMax`, and paging tokens. Respect `status=cancelled`, all-day `date` versus `dateTime`, `transparency`, and stable event/instance IDs. Handle private, removed or unreadable entries gracefully.
- Show source and last refresh time; refresh manually when connected, with preview of changes. Edits in ClearCal are **never** sent back to Google. No `POST`, `PATCH`, `PUT`, or `DELETE` to Google Calendar event/calendar endpoints. Do not claim real-time sync, account login, or background access. Handle popup blocked, consent denied, unconfigured client ID, unauthorized origin, 401/403, rate limit and network errors. A failed fetch must not erase previously imported items.
- Test with mocked authorized responses in automated tests AND a real test account with fictional calendar data once OAuth is configured. If the user has not yet configured the client ID or consent/test users, label integration as configuration pending; do not mark AT-06 complete or fake a connection. All non-Google prototype functionality must operate without OAuth.

## 8. Persistence architecture (LocalStorage-first; Supabase-ready)

### 8.1 MVP: local browser persistence

Use a versioned JSON snapshot with a stable key such as `clearcal.state.v1` and separate optional backup. Wrap parsing, migration and validation in try/catch. On first launch provide a choice to start empty or load the fictional sample. Use seed data only for demo; do not overwrite real existing data on refresh. Handle malformed or older snapshots, storage disabled and quota errors with user-visible recovery/export. LocalStorage is per origin/browser/device and is not encrypted or suitable as a confidential multi-user database. On shared test computers use reset sample/workspace, not personal data. Import only after explicit consent and clearly explain that imported copies stay in this browser until removed.

Design data access as an asynchronous contract NOW so moving to a network-backed data store does not require redesigning UI.

```ts
interface CalendarRepository {
  load(): Promise<AppSnapshot | null>;
  commit(next: AppSnapshot, expectedRevision: number): Promise<AppSnapshot>;
  exportBackup(): Promise<string>;
  importBackup(json: string): Promise<AppSnapshot>;
  reset(seed: 'empty' | 'demo'): Promise<AppSnapshot>;
}
// Services validate domain commands, create a new snapshot from current revision,
// and commit it through the chosen repository. No component reads storage directly.
```

`LocalStorageRepository` performs synchronous browser writes behind the Promise API. Keep one validated atomic snapshot per commit, check revision and show conflict if another tab has changed it; support storage events to refresh or notify instead of overwriting newer data. Browser storage is not a distributed transaction database; avoid claiming perfect cross-tab concurrency. A memory adapter supports tests. Add domain service tests against the same contract for each implementation. Use schema validation with a small validator or explicit TypeScript runtime guards; validate before loading or importing JSON. Preserve backup/migration path.

### 8.2 Optional upgrade to Supabase

**Trigger migration only if needed:** quota/storage limitations, authentication/accounts, access across browsers/devices, collaboration, a central database or long-term research infrastructure. LocalStorage remains the selected initial architecture. Supabase is NOT required for completion unless separately approved.

**Ensure future compatibility from day one:**

1. Use stable UUIDs and normalized domain data with no browser-specific fields in business logic. All imports, settings, event/task mutations and scheduling outputs go through repository and service interfaces.
2. Make repository I/O async, expose loading/error states, separate persistent state and per-session UI state, and keep test fixtures independent of persistence. Use `createRepository(config)` to choose adapter; don't scatter `if (supabase)` across components.
3. A future `SupabaseRepository` implements the same user-scoped contract. For scalable access, extend the repository interface with bounded queries and typed command operations centrally instead of shipping giant JSON snapshots indefinitely. For early migration, a single per-user JSON workspace row with revision checks is an easy intermediate; use database-side compare-and-swap/transactions for atomic commits. For mature usage, normalize tables and implement transactional commands (e.g., confirm task plan) through an RPC/database transaction. Never pretend several independent client writes are a transaction.
4. Proposed normalized tables: `profiles/preferences`, `calendars`, `categories`, `fixed_events`, `recurrence_exceptions`, `flexible_tasks`, `task_blocks`, `import_sources`, potentially `import_overrides`. Each row belongs to authenticated owner `user_id`; enforce foreign keys, duration/date constraints, unique external keys, indexes for owner and start/deadline. Use Row Level Security on all user-owned tables with `auth.uid()` policies. No service-role keys in the client; public client configuration only. Isolate user datasets and test attempts to access another user's rows.
5. Migration flow: user explicitly exports/chooses local data → authenticates with Supabase → validate & preview migration → upload in transaction and compare counts → confirm remote copy → choose which source is authoritative. Keep local backup until verified. Avoid merging duplicated task blocks or imported items by stable UUID/source keys; resolve collisions visibly. No silent transfer of personal calendar data. Define offline and conflict strategy before switching (initial cloud version may require connectivity).
6. Do not store Google OAuth access tokens in Supabase or LocalStorage as part of this migration. If future background sync is approved, design a separate secure server-side OAuth flow with minimum scopes and revocation; it is out of scope for the read-only manual import.
7. Test repository contract for both adapters, migration from current schema, refresh persistence, permissions, failed writes, revision conflicts, and ensuring the same UI/scheduling tests pass. Supabase integration should be an infrastructure change, not a rewrite of React views or the scheduler.

## 9. Technical stack and initial repository structure

### 9.1 Setup

| Layer | Choice | Reason |
|---|---|---|
| Language | TypeScript (strict) | Catch invalid date, task, event and settings shapes |
| App | React + Vite | Lightweight static SPA; no required backend |
| UI | Tailwind CSS + CSS variables; semantic HTML | Consistent styling, themes and native accessible controls |
| Icons | Lucide React | One consistent symbol vocabulary |
| Dates | date-fns; time-zone helper or native Intl with explicit zone | Centralized date and calendar calculations; test DST |
| ICS | ical.js or compatible parser | Parse recurrence and timezone behavior |
| State | React Context + useReducer (or a small typed store if genuinely needed) | Shared canonical state with minimal dependency overhead |
| Navigation | React Router or single clear typed route state | Shareable route and browser navigation; if using routes, configure SPA fallback |
| Unit/UI tests | Vitest + React Testing Library | Test pure scheduling and component behaviors |
| Browser tests | Playwright + axe integration | Whole-app flows and basic accessibility checks |
| Storage | LocalStorage behind repository; later Supabase | Confirmed decision, easy architecture swap |
| Hosting | Vercel static deployment | Share demo for evaluation |

Use stable mutually compatible package releases at implementation time; commit the lockfile rather than pin guessed versions in this spec.

**Toolchain floors (verified 2026-12-01):**

- **Node.js 24 LTS** (`.nvmrc` = `24`, `package.json` `engines.node` = `>=24.15`). Node 20 is too old for current Vitest, jsdom, React Router, jest-dom and `@axe-core/playwright`.
- **TypeScript `~6.0`** — `typescript-eslint` does not yet support TypeScript 7. Revisit when it does.
- **ESLint `^9`** — `eslint-plugin-jsx-a11y` does not yet support ESLint 10. `eslint-plugin-boundaries` v7 uses the `boundaries/dependencies` rule with `policies`.
- DST: nonexistent local times (spring-forward gap) shift forward by the gap length (Temporal `compatible` disambiguation); ambiguous fall-back times resolve to the earlier occurrence.
- Additions to the stack table: Zod (runtime validation at trust boundaries), `@date-fns/tz` (time zones/DST with date-fns v4), `react-router` (the `react-router-dom` package is merged into `react-router`), Tailwind v4 via `@tailwindcss/vite`, ESLint with `typescript-eslint`, `eslint-plugin-jsx-a11y`, `eslint-plugin-react-hooks` and `eslint-plugin-boundaries` (enforces §9.2 layer rules).
- Playwright browsers on WSL/Linux need `npx playwright install --with-deps chromium` (requires sudo; run by a developer, not the agent).

The app is scaffolded **in the repository root** (no nested `clearcal/` folder). Example initial commands:

```bash
nvm use 24
npm create vite@latest . -- --template react-ts
npm install
npm install lucide-react date-fns @date-fns/tz ical.js react-router zod
npm install -D typescript@~6.0 tailwindcss @tailwindcss/vite vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom @playwright/test @axe-core/playwright eslint@^9 @eslint/js@^9 typescript-eslint eslint-plugin-jsx-a11y eslint-plugin-react-hooks eslint-plugin-boundaries
npm run dev
```

Add `npm run test`, `npm run test:e2e`, `npm run typecheck`, `npm run lint`, `npm run build` to the package scripts. Use no secrets in `VITE_*` variables. `.env.example` includes `VITE_GOOGLE_CLIENT_ID=` (optional during local development), `.env.local` is ignored. If Supabase is added, public URL and anon/publishable key may be config; server-only secrets are never shipped. Set static SPA fallback if using React Router on deployment. No Google sign-in required for standard app use.

### 9.2 Project structure (feature-first, layered boundaries)

ClearCal has no server. The "backend" is the pure logic and data layer that runs in the browser (`core/` + `data/`); the "frontend" is `features/` + `shared/`. A future Supabase backend only adds `data/repository/SupabaseRepository.ts` and a root `supabase/` migrations folder.

```text
clear_cal/                       # repository root (app scaffolded here)
  CLAUDE.md  SPEC.md  README.md  .env.example  .nvmrc
  docs/
    decisions.md                 # architecture decision log
    requirements-tracker.md      # FR / A11Y / AT status
    accessibility-checks.md      # manual a11y checklist results per phase
    plans/                       # per-phase implementation plans
    evaluation/                  # fictional fixtures, task script, anonymized templates
  e2e/                           # Playwright specs, one per feature + a11y scans
  public/
  src/
    app/                         # main.tsx, App, providers, router, AppShell layout
    core/                        # "BACKEND" LOGIC — pure TypeScript, no React/DOM/storage
      model/                     #   domain types + Zod schemas
      time/                      #   dates, time zones, half-open intervals
      recurrence/                #   expansion + exceptions
      scheduling/                #   deterministic solver
      services/                  #   domain commands (createEvent, confirmPlan, ...)
    data/                        # persistence + external sources
      repository/                #   CalendarRepository, Memory, LocalStorage,
                                 #   migrations, createRepository
                                 #   (SupabaseRepository.ts — future, only if approved)
      import/ics/                #   ICS parser adapter + normalization
      import/google/             #   Google read-only adapter
      fixtures/                  #   demo week, demoCalendar.ics
    state/                       # store (Context + reducer), selectors, hooks
    features/                    # "FRONTEND" — one folder per feature
      today/  calendar-views/  event-editor/  tasks/  scheduling/
      calendars/  filters/  accessibility/  focus-mode/  imports/  settings/
    shared/                      # reusable accessible building blocks
      ui/                        #   Button, Dialog, ConfirmDialog, Field, LiveRegion,
                                 #   SkipLink, Toast, VisuallyHidden, SegmentedControl
      a11y/                      #   contrast math, focus helpers
      styles/                    #   tokens.css, themes, Tailwind entry
    test/                        # setup, render helpers, keyboard helpers, factories
  package.json
```

**Feature folder template** (every folder under `features/`):

```text
features/tasks/
  index.ts             # the ONLY public entry point of the feature
  TasksPage.tsx        # route-level component (if the feature has a page)
  components/          # feature-private components
  hooks/               # feature-private hooks
  tasks.selectors.ts   # feature-specific derived data (optional)
  __tests__/           # component + interaction tests
```

**Import boundaries (enforced by `eslint-plugin-boundaries`):**

| Layer | May import from |
|---|---|
| `core` | `core` only (plus pure libs: date-fns, @date-fns/tz, zod) |
| `data` | `core` |
| `state` | `core`, `data` |
| `shared` | `shared` only |
| `features/*` | `core`, `state`, `shared`, and other features **only via their `index.ts`** |
| `app` | everything |

Core must not depend on React, storage, or Google APIs. No component reads storage directly. Import adapters normalize data and call a shared import service. Design components for reuse: `CalendarShell`, `DateNavigator`, `ViewSelector`, `DensityControl`, `CalendarLegend`, `FilterPanel`, `EventCard`, `EventPreview`, `EventEditor`, `TaskList`, `PlanPreview`, `AccessibilityPanel`, `PaletteEditor`, `ImportDialog`, `StatusMessage`, `ConfirmDialog`. Avoid duplicating the event card logic between views.

## 10. Standardized demo data and research evaluation

### 10.1 Fictional fixture (from Evaluation Report appendix)

Use a configurable sample week beginning on Monday (example: 2026-11-30 through Sunday 2026-12-06, in America/Chicago) so the report's relative deadlines map to concrete instants. Store one recurring series per repeating commitment. The testing fixture should be identical for equivalent tasks in Google Calendar and ClearCal. Seed a blank workspace for setup tests and a prepared workspace containing fixed commitments plus unscheduled tasks for flexible scheduling tests. Do not seed real names, classes, addresses, or private account information beyond the fictional labels in the study materials.

**Fixed commitments**

| Event | Days | Time | Suggested category |
|---|---|---|---|
| Class 1, 2 | Monday, Wednesday, Friday | 8:00–11:00 AM | Class |
| Class 3, 4 | Tuesday, Thursday | 10:30 AM–12:00 PM | Class |
| Club Meeting | Monday | 6:00–8:00 PM | Meetings |
| Job | Monday–Friday | 8:00–9:30 PM | Work |

**Flexible tasks**

| Task | Duration | Deadline | Suggested category |
|---|---:|---|---|
| Study for a test | 3 hours | Friday 10:00 AM | Homework |
| Gym | 3 hours | Sunday 8:00 PM | Exercise |
| Grocery Shopping | 1 hour | Tuesday 5:00 PM | Personal |
| Assignment | 2 hours | Wednesday 11:59 PM | Homework |

**Preferences:** Any day of the week from 7:00 AM until midnight (next day 00:00), no overlaps with commitments, and finish no later than each task deadline. Do not start scheduling tasks before the sample week. Add configurable per-task preferred date/time ranges to demonstrate the Requirements Discovery slide 4. Assign priorities in fixture only if the study instructions clearly specify them or as explicitly documented demonstration values; do not introduce a hidden variable in the comparative experiment.

Example legal schedule (illustrative, not a mandated unique answer): Monday 11 AM–2 PM study; Monday 2–3 PM grocery; Monday 3–5 PM assignment; Saturday 9 AM–noon gym. Many other feasible answers exist. The scheduler should find candidate plans dynamically from the current data rather than hardcode any example.

Test fixture reset must be explicit and confirmed, able to restore exactly the same records/settings on each participant trial. Create a small fictional ICS file using the same commitments for import evaluation. Ensure no actual Google account import is necessary for participants; use a dedicated test account for Google integration verification and only fictional data. Any imported personal data must be user-initiated and is not part of study data collection.

### 10.4 Example data workspace (v1.2, added 2026-12-01)

Separate from the study fixture above, which stays unchanged. `buildExampleSnapshot(today, timeZone)` is deterministic for a given date and zone, and is anchored to the week containing `today` so Today and Calendar always show content. It is offered as a third start choice ("Explore with example data") and as "Reset to example data" in Settings (confirmed). All names are fictional. Required coverage:

- 7 calendars (the six study categories plus a "Holidays" calendar in the Other category).
- Recurrence: weekly on selected weekdays, daily on weekdays, every 2 weeks, ending after a count, ending on a date, and no end.
- One cancelled occurrence and one moved occurrence (recurrence exceptions).
- One-off timed events with location, description and tags; all priorities (high, medium, low, unlisted).
- All-day single-day and multi-day events; an event crossing midnight; an event marked free (not busy); two overlapping events (confirmed overlap).
- A crowded day (at least 6 items) to exercise "+ N more".
- Phase 2+: flexible tasks covering unscheduled, partially scheduled, scheduled, completed and overdue states, including one that allows splitting and one with preferred windows.

The study fixture is anchored on the first Monday on or after the day it is loaded (ADR-071): every date moves by whole weeks and times of day, weekdays, durations and the absence of priorities never change, so the scenario stays usable whenever the prototype is opened. `buildDemoSnapshot()` without an argument is the original 2026-11-30 week.
### 10.2 User evaluation plan from the report

Objective: compare a traditional calendar (Google Calendar) and ClearCal on usability and cognitive load, then evaluate ClearCal-specific accessibility and customization. Recruit 10–15 people who use digital calendars with a range of experience and accessibility needs. The plan is within-participant and counterbalanced: alternate which application is tested first, use equivalent fictional schedules/task instructions, and keep the session approximately 20–30 minutes. Explain the study, obtain voluntary informed consent, permit withdrawal without penalty, and protect confidentiality. Confirm course/instructor human-subject requirements before recruiting; the course notes IRB may be required.

| Study task | Action | Measure |
|---|---|---|
| EVAL-1 Calendar Setup and Import | In each calendar create a calendar, add supplied fixed/recurring events, change a specified event's time, delete another event; optional separate ICS import demonstration or explicit identical import test if incorporated in the study protocol | Completion, time, errors, assistance |
| EVAL-2 Flexible Task Scheduling | In each calendar schedule all four supplied flexible tasks around fixed commitments, within 7 AM–midnight and their deadlines. Maintain no conflicts; manual adjustment permitted | Completion time, conflicts, manual adjustments, errors, assistance, mental effort |
| EVAL-3 Palette Customization | ClearCal only: open accessibility controls, change palette, enable high contrast, distinguish events | Independent completion, time, readability |
| EVAL-4 Legend Interpretation | ClearCal only: use legend to identify what icons represent and correctly identify event categories | Accuracy, time, errors |
| EVAL-5 Information Density | ClearCal only: switch Minimal/Balanced/Detailed, locate specific event, identify its time/category and expand details | Accuracy, successful switching, mental effort |

Use a standardized observation sheet with participant code, application order, task ID, completed yes/no, time seconds, errors count, assistance yes/no, mental effort 1–5. For EVAL-2 add scheduling conflicts and manual adjustments. Collect qualitative observations and anonymized comments. Ask mental effort after each task: 1 = very low, 5 = very high. At the end ask navigation ease, event distinguishability, customization helpfulness, mental demand (1–5 scales), willingness to use (Yes/No/Not sure), two open-ended questions about easy/difficult features and improvements. Optionally screen for calendar habits, frequency, experience and difficulties without asking for unnecessary personal health details. No real personal calendars, passwords or Google OAuth credentials in research records.

### 10.3 Success metrics

| Metric | Operational target (from Evaluation Report, reconciled) | Reason |
|---|---|---|
| Usability | At least 80% of measured tasks completed successfully without assistance | Users can navigate and schedule independently |
| Cognitive overload | At least 80% of participants report lower average mental effort for comparable tasks in ClearCal vs Google Calendar; also report group mean paired difference | Reduced task-related mental demand; compare EVAL-1 and EVAL-2 only, not prototype-only tasks |
| Accessibility / customization | At least 80% of participants independently complete customization; report legend/density accuracy separately | Users can personalize display and interpret the schedule |
| Potential continued use | At least 80% answer Yes to whether they would consider using ClearCal; report Yes/No/Not sure separately | Perceived potential to use the product, not observed retention |

Report actual numerator/denominator, missing data, method, and comparisons; do not claim improvement unless supported by actual observed results. The slides also propose frequency, weekly active use, number of interactions, and 8–10 weeks of check-ins. Treat this as a separate longitudinal extension only if actually performed with explicit consent. Do not implement background tracking or fabricate usage metrics just to meet this statement. A short-session willingness result is not proof of long-term retention.

## 11. Acceptance test suite and definition of done

All `MUST` requirements map to this test suite. Automated tests should run with a deterministic clock, fixed zone, clean repository, and known fixtures. For integration tests use the same data model and browser interactions as real users. Unit tests cover algorithms and validations; integration/E2E tests cover cross-feature interaction; manual tests cover real accessibility, qualitative usability and real external OAuth. Do not equate automated axe checks with full accessibility conformance.

| Test ID | Procedure / expected result | Test scope |
|---|---|---|
| AT-01 | Navigate every main destination, open/close dialogs, return to Today; all data/prefs unchanged | E2E |
| AT-02 | Select sample Monday, then Tuesday, then Today; cards sorted correctly, no duplicated items; empty day add button works | E2E |
| AT-03 | Switch week, month, agenda; go across month/year edges; select date/overflow; date cells display correct records | unit + E2E |
| AT-04 | Create named calendar; add event; toggle visibility; rename it; confirm deletion policy; all views agree | E2E |
| AT-05 | Import fixture ICS after preview; all-day, recurrence/time zone and duplicate tests; malformed file shows clear error, previous state intact | unit + E2E |
| AT-06 | Connect to real test Google account, list/select calendar, preview import, confirm, edit locally, manually refresh; assert no Google write requests; duplicate, expired token, inaccessible calendar and denied consent handled | mock E2E + real manual |
| AT-07 | Create/edit fixed event, invalid end before start rejected, delete or undo; recurring sample schedule remains consistent | E2E |
| AT-08 | Create flexible task with 180 minutes and deadline; save unscheduled, edit duration/preferences; invalid fields rejected | E2E |
| AT-09 | Schedule, cancel block, mark complete, undo; all statuses and remaining minutes correctly derived | unit + E2E |
| AT-10 | Daily/weekly recurrence, selected weekdays, series ending; override/cancel isolated occurrence without changing series; expanded instances block solver | unit + E2E |
| AT-11 | Configure 7 AM–midnight, narrow task windows; candidates honor effective date/day/time ranges and deadline, including 00:00 next day | unit + E2E |
| AT-12 | Generate batch candidates for the four sample tasks: 3 to 5 distinct, valid, labeled candidates (fewer if fewer exist, never padded); complete candidates rank above partial; none starts before now, overlaps busy time (hidden calendars included) or another block; exact durations; no writes before confirmation; found vs shown counts, no claim of the number of possible schedules | unit + E2E |
| AT-13 | Splitting: a splittable task is explored both continuous and split even when continuous fits; session length rules (minimum 30 default, optional bounds, need below the minimum as one session, no tiny fragments, odd minutes); non-splittable tasks get one session; durations and intervals not multiples of 15 minutes; infeasible cases distinguish proven infeasibility from search limits | unit + E2E |
| AT-14 | Confirm a candidate atomically; stale plan detected by scheduling fingerprint (priority included) while display-only changes do not invalidate; revalidation against current time and state; double confirmation prevented; one revision-aware Undo for the whole operation including moved blocks; manual keyboard edit moves a block only after validation | unit + E2E |
| AT-15 | Switch all density modes: Minimal only time icon title; Balanced short details; Detailed full fields; preview available from all; selected mode persists after refresh | E2E |
| AT-16 | Month with five/six rows; select subset weeks; outside event cards hidden, dates visible; reset restores cards | unit + E2E |
| AT-17 | Use all priority/category filters and combination; icon legend has names; priority labels readable; scheduler still sees hidden commitments | E2E |
| AT-18 | Set HEX/RGB color via editor, preview then save; invalid input rejected; cancel/reset correct; category changes everywhere | unit + E2E |
| AT-19 | Enable contrast in all views/dialogs; persist refresh; verify computed contrasts; no custom category color breaks text accessibility | E2E + manual |
| AT-20 | Save nondefault density, visibility, palette, windows; reload; reset settings only; schedule intact | repository + E2E |
| AT-21 | Persist data, reload, export/restore backup, handle corrupt snapshot and simulated quota error, migration from old schema, divergent revision; repository dependency can switch to MemoryRepository with unchanged UI | repository contract + E2E |
| AT-22 | Enter focus mode; simplify visible cards and panels; show active filter/omission notice; exit restores prior view; no data changes | E2E |
| AT-23 | Validation and import/scheduling feedback accessible; cancels no mutation; destructive action confirmation/undo works | E2E |
| AT-24 | Load sample fixture, verify all four flexible tasks and fixed commitments; reset twice produces equivalent starting state; blank mode has no sample events | E2E |
| AT-25 | Complete core flows with keyboard alone; all controls reachable; no drag-only scheduling | manual + E2E |
| AT-26 | Focus order, dialog focus trap/restore, visible outline, headings and landmarks | axe + manual |
| AT-27 | Screen reader announces labels, state, categories and types independently of color | manual |
| AT-28 | Contrast audit of normal, custom, colorblind-friendly and high-contrast themes; ensure warnings or safe foreground when custom color fails | computed + manual |
| AT-29 | Submit invalid forms; validation text associated with inputs; status announced; event time/duration fields comprehensible | manual + E2E |
| AT-30 | Use mobile layout and enlarged text/browser zoom; no essential clipping; calendar has agenda alternative | E2E + manual |
| AT-31 | Screen reader navigate selected date, then events, then details and edit; accessible date/time names correct | manual |
| AT-32 | Reduced motion; user preference changes do not rearrange content unexpectedly; no flashing | manual |
| AT-34 | Load Example data from Welcome and from Settings (with confirmation); Today shows the current week; month view shows multi-week content, a "+ more" overflow day, all-day/multi-day and past-midnight events, a cancelled and a moved occurrence; tasks cover unscheduled, partially scheduled, scheduled and completed; loading twice on the same date gives equivalent data | unit + E2E |
| AT-35 | Switch Light, Dark and Match my device by keyboard; the choice applies at once and persists across reload; every page and dialog passes axe in dark with default, Colorblind-friendly, Muted and Custom palettes; category colors stay visible on dark cards; high contrast overrides dark and dark returns when it is off | unit + E2E + manual |
| AT-36 | With animations on, page changes run a View Transition, focus still lands on the new h1 and Previous/Next set a slide direction; the Reduce motion switch works by keyboard, persists across reload, and turns slides into fades (no transform on cards); the device setting alone also reduces motion; axe passes with animations off | unit + E2E + manual |
| AT-33 | Measure target sizes at mobile width; tab through every page with toasts/drawers open and confirm focus never hidden; verify keyboard patterns of segmented controls and plan choices; confirm help/settings location is consistent; no un-disableable single-key shortcuts | E2E + manual |
| AT-37 | Reorganize mode: fixed events, completed tasks, past and ongoing blocks untouched; previously allocated minutes never lost or double counted; blocks that already conflict are kept and flagged; diff shows unchanged, moved, added and removed blocks; no valid reorganization retains the existing schedule with an explanation; no task is auto-completed | unit + E2E |
| AT-38 | Infeasibility: proven (deadline passed, no usable time, insufficient total or uninterrupted time, no valid session distribution, competing tasks) versus unknown (search limit); partial candidates with coverage metrics; suggested adjustments only when verified; existing allocations never removed | unit |
| AT-39 | Time grid: 15-minute epoch grid across zones including DST days and half- and quarter-hour offsets; durations and free intervals not multiples of 15; generator and validator agree on every candidate | unit |
| AT-40 | Horizon and limits: 182-day horizon, deadline beyond or exactly at the horizon, deterministic node limits reported, more than 60 eligible tasks refused explicitly, truncated recurrence expansion returns an error and no candidates; benchmark of 4, 10, 20, 40 and 60 tasks reported | unit + benchmark |

**Release candidate definition of done**

- All FR-001 through FR-025 and A11Y-001 through A11Y-015 are implemented, tested and traced; incomplete externally configured Google integration is clearly flagged as incomplete, not omitted from must-haves.
- Core task flows work without an external account or backend; data persists across reload and seeded reset works.
- Solver and recurrence tests pass; no candidate violates constraints; no duplicate confirmed blocks, no incorrect hidden-calendar behavior, no lost import data.
- `npm run typecheck`, `npm run lint`, `npm run test`, `npm run test:e2e`, `npm run build` pass after setup. Complete manual keyboard/assistive technology checks and record results, including any discovered limitations.
- Test deployed app on at least desktop and mobile viewport, plus real Google OAuth and file import.
- Evaluation can be run using fictional data and repeatable task scripts; all five tasks are demonstrable. Participant data remains confidential.
- All course deliverables accurately describe what was built and evaluated; no invented user findings or claims of accessibility certification.

## 12. Build roadmap: implement in dependency order

Use a ticket for each vertical slice. Each phase must leave the application runnable. In every phase, integrate the feature into the canonical data flow instead of deferring integration to the end. Do not proceed to optional polish while core acceptance tests remain broken.

| Phase | Work and dependencies | Exit gate |
|---|---|---|
| 0: Scaffold & contracts | Create React/TypeScript/Vite; Tailwind, icons, test setup, lint/build commands with layer boundaries; domain models, date helper, repository interface, MemoryRepository, LocalStorageRepository, schema migration, initial fixtures; app shell; **accessibility primitives** (SkipLink, Dialog with focus trap/restore, ConfirmDialog, LiveRegion/announcer, Toast with undo, Field with error wiring, SegmentedControl, focus-ring/contrast tokens, keyboard test helpers, axe scan of the shell) | Typed app runs; storage, layout, keyboard and axe tests pass; AT-01, initial AT-21/24/25/26 |
| 1: Calendar & events | Calendar/category service; blank/sample workspace, Today and month/week/agenda; date navigation; Add/Edit/Delete fixed event; recurrence and preview; all views share selectors | AT-02–04, 07, 10; recurring sample works end-to-end |
| 2: Flexible tasks | Task creation/edit, deadline, duration, preferences, priorities; unscheduled task list and status; accepted block model and linked rendering | AT-08–09, 11; fixed and flexible types integrated |
| 3: Scheduling engine | Pure grid, availability, max-flow relaxation, bounded search, scoring and independent validation; batch candidates in Keep and Reorganize modes; atomic confirmation with fingerprint staleness and one Undo; benchmarks before any UI (UI is a separate, later review) | AT-12–14, AT-37–40; EVAL-2 feasible with sample data |
| 4: Density, accessibility & filters | Minimal/Balanced/Detailed, expandable preview accessibility, calendar legend, week/priority/category filters, editable HEX/RGB palette, high contrast, focus mode, saved prefs; accessibility continuously checked | AT-15–20,22,25–32; EVAL-3–5 demonstrable |
| 5: Imports | Common preview and normalization, ICS parsing/deduplication, Google read-only OAuth and event import, manual refresh, failure states and source labels | AT-05–06,23; imported events affect solver and views |
| 6: Integration and evaluation readiness | All cross-feature tests, reset fixtures, real OAuth configuration, data recovery, mobile and screen reader checks, pilot study, deployment | AT-01–33 pass or incomplete blockers explicitly logged |
| 7: Conduct study & finish course deliverables | Run actual user testing, analyze paired results, resolve observed problems, final report/presentation/video; optional future Supabase decision | Final prototype and evidence complete |

**First coding task:** scaffold and implement models and repository abstraction in phase 0. Do not start by building only a beautiful dashboard with hardcoded data. The common store, date logic, and data contract are needed by all other features. Create `docs/decisions.md`, `docs/requirements-tracker.md` and tests; make the first page show actual data from the repository and update it through a service command.

Suggested initial tickets (examples):

- `T-001` Vite setup, strict TS, Tailwind, test scripts and shell. FR-001 / AT-01.
- `T-002` Domain types, runtime validation, versioned local repository, in-memory adapter and service integration. FR-020 / AT-21.
- `T-003` Fixture builder and reset with confirmation. FR-023 / AT-24.
- `T-004` Today, calendar date utilities and shared event selector. FR-002, FR-003 / AT-02, AT-03.
- `T-005` Fixed event editor and calendar management. FR-004, FR-006 / AT-04, AT-07.
- `T-006` Recurrence instances + exceptions. FR-009 / AT-10.
- `T-007` Flexible task editor and status. FR-007, FR-008, FR-010 / AT-08, AT-09, AT-11.
- `T-008` Batch scheduling engine, split distributions, reorganize mode, atomic confirmation. FR-011–013 / AT-12–14, AT-37–40.
- `T-009` Accessible display modes, preview and legend. FR-014–016 / AT-15–17.
- `T-010` Theme and palette, high contrast, preference persistence. FR-017–019 / AT-18–20.
- `T-011` Focus mode, status, keyboard access and screen reader audit. FR-021, FR-022 / AT-22, AT-23, AT-25–32.
- `T-012` Common import, ICS and Google integration. FR-005 / AT-05–06.
- `T-013` Fix integrated defects, publish test build, conduct and document study. All requirements.

## 13. Course deliverables (separate from app feature scope)

The team project PDF requires a user-centered process, a nontrivial interaction problem, requirements supported by user data/credible sources, at least two design alternatives, meaningful evaluation, and accessible deliverables. The project is not complete just because the software builds.

| Milestone | Weight | Requirements |
|---|---:|---|
| Team Formation | 0% | 3–5 students; team roster |
| Project Idea Meeting | 5% | Instructor-approved interaction problem; 2–3 ideas as appropriate |
| Understanding the Problem presentation | 10% | 3–4 minutes plus feedback; problem/context/current solutions; at least 7 unique references, 3 peer-reviewed, all cited |
| Requirements Discovery presentation | 10% | 4–5 minutes; justified requirements supported by user data and references; meaningful user involvement |
| Designing Alternatives presentation | 10% | 4–5 minutes; at least two visual designs, rationale, tradeoffs and justification |
| Evaluation Plan presentation | 5% | Evaluation methods, meaningful user participation, metrics/justification |
| Evaluation Plan report | 15% | Reproducible procedures, consent, selection, instruments, metrics and appendix; APA cites and accessible report |
| Final Project presentation | 20% | Approximately 12 minutes including Q&A; high-fidelity prototype, actual evaluation/results, all members participate meaningfully, group effort visible |
| Final Project report | 20% | Complete evolved project story and actual findings; at least 8 unique references, at least 4 peer-reviewed, all cited |
| Video demo | 5% | About 2 minutes or less, working interaction demo, minimal necessary context, closed captions or captioned link |

Final report sections: Understanding the Problem; Requirements Discovery; Approach; Evaluation; Results; Discussion; Future Work; Conclusion; References; Appendices. Do not include purported work that did not happen. Put procedures, raw/anonymized results and instruments in appendices. The supplied Final Project Report still has blank sections after Requirements Discovery and the Final Presentation prototype overview slide contains placeholders; complete them after the actual prototype and evaluation. The course PDF contains an Apr 29 final report deadline despite the Fall 2026 title; confirm the current Canvas/instructor schedule instead of relying on this inconsistency.

Submission: team-named Google Drive folder with milestone subfolders; Evaluation Plan Report belongs in Evaluation Plan Presentation subfolder; Video Demo belongs in Final Report subfolder. Provide accessible materials: readable slides, alt text, captions/transcripts as appropriate. Complete team peer evaluations for each milestone. Remove leftover template slides after the project content, while retaining required template attribution. Confirm instructor approval/IRB requirements for human subjects.

## 14. Source coverage, reconciliation and remaining decisions

All 10 provided documents were reviewed. The following table anchors requirements to the uploaded sources so future changes can be traced. Slide numbers are PowerPoint slide indices. Original documents are project reference materials; the design in this specification combines and operationalizes them, not all implementation details were explicitly dictated in the sources.

| Source | Relevant evidence and specification mapping |
|---|---|
| `HCI Presentation.pptx` slides 3–9 | Cognitive overload, executive function, fixed commitments vs flexible tasks, limitations of traditional calendars. §1, FR-006–013 |
| `HCI Discover Reqs.pptx` slides 3–6 | Editable palette, legend, simplify layout, per-event/task preferred date/time ranges, scheduling by deadline, manual movement, density; contextual crowded calendar screenshot. FR-010–018, §4, §5 |
| `HCI Designing Alternatives.pptx` slides 6, 8, 10, 11 | Two mockups: month grid filters, week/priorities/imported calendars, accessibility palette editor with HEX/RGB/high contrast; card agenda (originally labeled MyCal), Today/Calendar/Add Event/Focus Mode/Settings navigation, category checkboxes, density and event preview/edit/delete. §2, FR-001–005, 014–021 |
| `Copy of HCI Designing Alternatives.pptx` slides 6, 8, 10, 11 | Same mockup images and feature text as above; slide 9 says “Our Choice” vs “Our Choices” in other deck. Both are integrated based on evaluation scope and accepted architectural approach. |
| `HCI Evaluation Plan.pptx` slides 5–14 | Four evaluation areas, task setup with recurring commitments, customization/legend, comparative tests, 10–15 participants, 20–30 minutes, counterbalanced order, willingness and usability targets. FR-005–018, 023, §10 |
| `Evaluation Report.docx` | Most specific evaluation design: Tasks 1–5, sample calendar and flexible deadlines, comparison procedure, questionnaires, observation sheet, 80% success metrics, 8–10-week check-ins proposal. §10–11 and sample fixture |
| `Universal Design(1).pdf` | Universal/inclusive design, equitable alternatives, cognitive needs including attention/reading/memory and visual comprehension; §§1, 5 and A11Y-001–009 |
| `Team Project - Fall 2026.pdf` | Milestones, high-fidelity prototype, user-centered evaluation and actual results, accessible report/presentation/video, reference counts, submission criteria; §§0, 10, 12–13 |
| `Final Presentation.pptx` slides 3–15 | Restates layouts/palette requirements, both mockups, evaluation plan and prototype placeholder. Does not provide completed evaluation results. §§2–5, 10, 13 |
| `Final Project Report.docx` | Restates project background/legend/palette requirements; remaining headings are not completed. §§1, 3, 5, 13 |

### 14.1 Reconciled source discrepancies

| Issue found | Implementation / evaluation decision |
|---|---|
| The alternatives deck copy uses “Our Choice” while other deck uses “Our Choices” and final/evaluation presentations show both | Use complementary month calendar and adjustable card-based daily agenda sharing one data set |
| Evaluation Report Task 2 says four tasks, then three | Make all four tasks available and schedule all four consistently; validate study instructions before evaluation |
| Task 1 title says Setup and Import but directions only require manual setup/edit/delete | Implement both import methods as confirmed; keep comparative setup task unchanged or add a separately defined comparable import step before running the study |
| Slides say lower mean effort, report says at least 80% participants lower average effort | Use the report criterion and also report paired mean difference |
| Evaluation Report metric reasoning descriptions are under mismatched headings | Use corrected reasons and measurement units in §10.3 |
| Longitudinal tracking is proposed but short sessions only measure willingness | Treat actual long-term retention as separate future study unless conducted; report willingness accurately |
| Final materials still contain placeholders and many unrelated template slides | Keep final materials updated after real implementation/testing; exclude unused template content |
| Final report due date in PDF says Apr 29 though course is Fall 2026 | Ask instructor/verify current course deadline |

### 14.2 Defaults chosen to close remaining implementation gaps

These are reversible engineering decisions, not claims from participant research. Document changes in `docs/decisions.md`:

- Today opens by default in Minimal mode on first use. User's chosen persistent mode takes precedence thereafter.
- Focus Mode is a Minimal agenda plus important/upcoming tasks; it persists across refresh and exiting restores the previous density and filters (§14.4). It is not a productivity timer, automatic task deletion, or clinical intervention.
- Continuous suggestions first, optional user-approved splitting; default 15-minute candidate starts and minimum 30-minute split segments, with a shorter final remainder. Deadline/time windows are hard constraints for suggestions. A user can explicitly adjust a preference if no fit exists.
- No user login initially. Google authorization is only for read-only importing; manual refresh only. Future Supabase auth is separate from Google import.
- Start with an explicit blank/sample choice and visible Reset demo option. Store study data separately from application data; no automatic tracking.
- Date week layout defaults to Sunday–Saturday for month view, with actual month rows derived; sample week still begins Monday to match evaluation instructions. Use browser time zone by default and explicit fixture zone for tests.
- Palette presets and category accent colors are starting examples; customize and verify contrast rather than hardcoding arbitrary medical or aesthetic preferences.
- Implement recurring events with daily/weekly/custom weekday patterns first; import broader recurrence using parser/API within explicit range. Add advanced monthly/yearly native recurrence later if needed.
- Imported data refresh conflict resolution must be explicit; local edits are local overrides, reset/replace preview is acceptable if transparently confirmed. Implement an import-source record with stable id, provider, remote calendar id, coverage date range, last successful fetch, and an override/tombstone record keyed by source and occurrence identity. Add these collections to the versioned `AppSnapshot` when implementing FR-005 so metadata is persisted and cloud-ready.
- Supabase is an optional adapter if LocalStorage is not enough; avoid adding accounts or a backend prematurely.

### 14.3 External technical references for implementation

Use official docs at implementation time for current installation/setup directions. Keep the course literature references from the uploaded presentations and report separate from these technical references.

- React: https://react.dev/
- Vite: https://vite.dev/guide/
- Tailwind CSS: https://tailwindcss.com/docs/installation
- date-fns: https://date-fns.org/
- iCalendar format (RFC 5545): https://www.rfc-editor.org/rfc/rfc5545
- Google Identity Services browser token model: https://developers.google.com/identity/oauth2/web/guides/use-token-model
- Google OAuth client setup: https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid
- Google Calendar read-only scopes: https://developers.google.com/workspace/calendar/api/auth
- Google Calendar calendar list: https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/list
- Google Calendar event list: https://developers.google.com/workspace/calendar/api/v3/reference/events/list
- W3C WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Supabase documentation (future integration): https://supabase.com/docs

### 14.4 Resolved data-model and behavior gaps (v1.2, confirmed by user 2026-12-01)

| # | Gap in v1.1 | Decision |
|---|---|---|
| 1 | Category color stored in both `Category.color` and `Preferences.categoryColors` | `Category.color` is the single source. Presets and the palette editor rewrite it; Reset palette restores preset values. `Preferences.categoryColors` removed |
| 2 | Both `Calendar.categoryId` and item `categoryId` | Calendar category pre-fills new items; each item may override it |
| 3 | FR-019 persists focus choices vs §14.2 "temporary" | `focusMode` persists across refresh. Entering saves `focusRestore` (density + filters); exiting restores them and clears it |
| 4 | Undo mechanism undefined | Destructive/completion actions apply immediately with an undo toast (~10 s) that restores the previous snapshot via a normal repository commit. Deleting a calendar, a recurring series, or a task with blocks also requires confirmation first. Undo toasts must not obscure focus (A11Y-012) and remain keyboard reachable |
| 5 | Both `FlexibleTask.completedAt` and `TaskBlock.completedAt` | Completion is task-level only; `TaskBlock.completedAt` removed |
| 6 | `originalOccurrenceKey` format undefined | Original start ISO UTC instant for timed occurrences; `LocalDate` for all-day occurrences |
| 7 | Week start not configurable | `Preferences.weekStartsOn` (0 = Sunday default, 1 = Monday) drives month and week views |
| 8 | `earliestStart` absent from editor wireframe | Optional field under "More details" in the flexible task form |

## 15. Developer handoff prompt

When collaborating with a coding agent, give it this document and the following instruction:

> Read SPEC.md completely and respect its confirmed decisions, requirement IDs and acceptance criteria. Start with Phase 0; implement one vertical slice at a time in dependency order. Build an integrated application using React, TypeScript, Vite and Tailwind. Keep LocalStorage behind an asynchronous repository contract so Supabase can be added later. Use the same canonical data and selectors for every view. Implement deterministic, conflict-aware flexible task scheduling, preview before acceptance, optional splitting only with approval, calendar customization, and accessible UI. Build actual ICS and read-only Google Calendar import rather than nonfunctional placeholders. Use the supplied fictional dataset and write tests before marking a requirement done. If a requirement is unclear, ask or record an explicit decision; do not quietly change scope. Track implementation against FR, A11Y and AT identifiers and report any blockers, known limitations or failed tests honestly. Do not claim participant evaluation results until the study has actually been run.

**Immediate next step:** initialize a clean repository, copy this document into it as `SPEC.md`, and start Phase 0. The application, not this document, must satisfy the acceptance tests before release.
