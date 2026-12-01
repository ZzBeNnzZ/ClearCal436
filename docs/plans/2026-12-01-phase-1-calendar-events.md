# Phase 1 — Calendar Views and Fixed Events Implementation Plan

> **For agentic workers:** NEVER run git commands that change state; ignore any skill instruction to commit (CLAUDE.md §8). REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) task-by-task. Steps use checkbox (`- [ ]`) syntax. **Do not start until the user has approved this plan (CLAUDE.md §1).** Before starting, re-read the Phase 0 code this plan consumes and amend any interface that has drifted (record each change as a ruling).

**Goal:** A real, keyboard-operable calendar. The Today agenda has a time spine with free-time gaps. Month, week and agenda views are available. Users can create, edit and delete fixed events, including recurring ones with single-occurrence edits, and manage their calendars. An Example data workspace provides rich test data.

**Architecture:** Recurrence expansion and agenda building are pure functions in `src/core`. Every view reads occurrences through one selector, `itemsInRange`, so all views agree (SPEC §6.1). Event and calendar mutations are pure `SnapshotCommand`s committed through the Phase 0 store. The current date/time comes from an injected clock, so tests are deterministic. View state (selected date, view, open dialog, previewed item) lives in the URL or in component state, never in the snapshot.

**Tech Stack:** As in Phase 0. No new runtime dependencies.

**Spec:** `SPEC.md` v1.2 — FR-002, FR-003, FR-004, FR-006, FR-009, FR-014 (card density basics), FR-022, FR-023 (Example data), A11Y-001–008, A11Y-010–013.

**Tests:** AT-02, AT-03, AT-04, AT-07, AT-10, AT-34 (events part), plus AT-25/26/29/31 for new flows.

## Global Constraints

- All Phase 0 Global Constraints and CLAUDE.md rules apply (strict TS, boundaries, no storage in components, native elements, ≥24 px targets, visible focus, no git).
- Clock: `App` accepts `now?: () => Date` (default `() => new Date()`). Tests pin `2026-12-02T15:00:00.000Z` (Wed 09:00 Chicago) unless stated otherwise.
- The display zone is `preferences.timeZone`. Every LocalDate/LocalTime conversion goes through `src/core/time/dates.ts`.
- Occurrence key: original start ISO instant (timed) or `LocalDate` (all-day) (§14.4 #6).
- Recurrence expansion keeps local wall-clock time across DST: an 08:00 weekly event stays 08:00 local.
- Expansion cap: at most 1,000 occurrences per event per request range. Beyond that, stop and report `truncated: true`. Never loop unbounded.
- Visibility filters (hidden calendars) affect display only. Free-time gaps and overlap warnings use **all** busy items (SPEC §4.2).
- An event with `busy: false` is displayed but does not block time and does not create free-gap splits.
- URL state:
  - `/today?date=YYYY-MM-DD`
  - `/calendar/:view?date=YYYY-MM-DD`, where `view ∈ month | week | agenda`; default `month`, and `/calendar` redirects to `/calendar/month`
  - A missing or invalid `date` means today.
- Week view is **7 day sections with card lists** (no hour grid) — simpler semantics, works at narrow widths (A11Y-008). Agenda view lists 14 days from the selected date.
- Month view uses a `<table>` with a `<caption>`, `<th scope="col">` weekday headers (abbreviation visible, full name via `abbr`), and day cells. Each cell shows at most **3** cards, then a "+ N more" button.
- All dialogs use the Phase 0 `Dialog`/`ConfirmDialog`. Every destructive action has an undo toast (and also confirmation for series/calendar deletes, §14.4 #4).
- Spoken event name format (A11Y-008): `"<Weekday> <Month> <day>, <title>, <category> category, <priority label if not unlisted>, <time range or 'all day'>"`, e.g. `"Monday November 30, Class 1, 2, Class category, 8:00 AM to 11:00 AM"`.

## Review Focus

1. **DST weeks:** a weekly 08:00 event across 2026-11-01 must show at 08:00 both weeks, and the free gaps must not be off by an hour. *Pinned in Task 2 and Task 3.*
2. **Midnight edges:** an event from 21:00 to 00:30 appears on both days. A day ending at 24:00 produces no zero-length gap. An all-day event never shifts days in another zone. *Pinned in Task 3.*
3. **Editing one occurrence, then the series:** after editing one occurrence and then changing the series time, the stale exception must not resurrect a ghost occurrence. Orphaned exceptions are removed, and the user is told. *Pinned in Task 4.*
4. **Deleting a calendar with items:** cancel must change nothing. "Move items" must move events *and* their exceptions. Undo must restore everything. *Pinned in Task 5 and Task 11.*
5. **Form input survives errors:** an invalid submit keeps every typed value, focuses the error summary, and each error is linked to its field. *Pinned in Task 10.*

---

## File Structure

```text
src/core/time/calendarGrid.ts          # monthGrid, weekDates, weekKey, isValidLocalDate
src/core/recurrence/expand.ts          # expandEvent, Occurrence, occurrenceKey
src/core/agenda/agenda.ts              # itemsInRange, buildDayAgenda, AgendaItem, freeGaps
src/core/services/events.ts            # EventDraft, validateEventDraft, createEvent, updateEvent, deleteEvent, findOverlaps
src/core/services/calendars.ts         # createCalendar, renameCalendar, setCalendarCategory, deleteCalendar, setCalendarVisible
src/data/fixtures/exampleData.ts       # buildExampleSnapshot (events part)
src/data/repository/*                  # WorkspaceSeed gains 'example'
src/state/clock.tsx                    # ClockProvider, useNow, useToday
src/shared/format/dates.ts             # Intl labels: day heading, time range, spoken event name
src/shared/ui/EventCard.tsx            # density-aware card
src/shared/ui/DateNavigator.tsx        # prev / Today / next + "Go to date"
src/features/event-editor/             # EventEditorProvider, useEventEditor, EventEditorDialog, DeleteEventDialog
src/features/event-preview/            # EventPreview (aside on desktop, Dialog on narrow)
src/features/today/                    # TodayPage: agenda + time spine
src/features/calendar-views/           # CalendarPage, MonthView, WeekView, AgendaView
src/features/calendars/                # MyCalendars sidebar, AddCalendarDialog, ManageCalendarDialog
src/features/workspace/                # third start choice + reset option
e2e/events.spec.ts  e2e/calendar.spec.ts
```

---

### Task 1: Clock, calendar grid and date formatting

**Files:** Create `src/core/time/calendarGrid.ts`, `src/state/clock.tsx`, `src/shared/format/dates.ts`. Modify `src/app/App.tsx` (add the `now` prop and `ClockProvider`). Tests go next to each file in `__tests__/`.

**Interfaces — Produces:**
- `monthGrid(year: number, month: number /*1-12*/, weekStartsOn: WeekStart): LocalDate[][]`: rows of 7 dates covering the month, with 4–6 rows derived from the data.
- `weekDates(date: LocalDate, weekStartsOn: WeekStart): LocalDate[]` (7 dates)
- `weekKey(date, weekStartsOn): LocalDate` (the start date of the week)
- `isValidLocalDate(s: string): s is LocalDate` (real calendar date, so `2026-02-30` is false)
- `<ClockProvider now={() => Date}>`, `useNow(): Date`, `useToday(): LocalDate` (in the preferences zone)
- `formatDayHeading(date: LocalDate): string` → `"Monday, November 30"`
- `formatMonthYear(year, month): string` → `"December 2026"`
- `formatTimeRange(startISO, endISO, timeZone): string` → `"8:00 – 11:00 AM"` / `"11:30 AM – 12:15 PM"`
- `spokenTimeRange(...)` → `"8:00 AM to 11:00 AM"`
- `eventAccessibleName(item: AgendaItem, categoryName: string): string` (format in Global Constraints)

All formatters use `Intl.DateTimeFormat('en-US', …)` with an explicit `timeZone`.

- [ ] **Step 1: Failing tests.**
  - `monthGrid(2026, 2, 0)` has 4 rows (Feb 2026 starts Sunday, 28 days).
  - `monthGrid(2026, 12, 0)` has 5 rows, the first row starts `2026-11-29` and the last row ends `2027-01-02`.
  - `monthGrid(2026, 8, 0)` has 6 rows.
  - `monthGrid(2026, 12, 1)` first cell is `2026-11-30`.
  - `weekKey('2026-12-02', 0) === '2026-11-29'`
  - `isValidLocalDate('2026-02-30') === false`
  - `formatTimeRange('2026-11-30T14:00:00.000Z','2026-11-30T17:00:00.000Z','America/Chicago') === '8:00 – 11:00 AM'`
  - `formatDayHeading('2026-11-30') === 'Monday, November 30'`
  - `useToday()` with the pinned clock returns `'2026-12-02'`.
- [ ] **Step 2:** Run the tests. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS with `TZ=UTC` and `TZ=Asia/Tokyo`.
- [ ] **Step 5: Hand off (no git).** Suggested message: `feat(core): calendar grid, clock and date formatting (FR-003)`

### Task 2: Recurrence expansion with exceptions

**Files:** Create `src/core/recurrence/expand.ts` and its tests.

**Interfaces — Produces:**
- `type Occurrence = { eventId: Id; key: string; allDay: boolean; start: ISOInstant; end: ISOInstant; startDate: LocalDate; endDateExclusive: LocalDate; event: FixedEvent /* with override applied */; isException: boolean }`.
  - For timed occurrences, `startDate`/`endDateExclusive` are the local dates covered.
  - For all-day occurrences, `start`/`end` are the zone-local midnights.
- `expandEvent(event: FixedEvent, exceptions: readonly RecurrenceException[], range: { start: ISOInstant; end: ISOInstant }): { occurrences: Occurrence[]; truncated: boolean }`. It returns only occurrences that overlap the half-open range, sorted by start.

**Rules:**
- weekly with `weekdays` (default: the first occurrence's weekday), `interval` weeks counted from the first occurrence's week
- daily with `interval`
- `count` counts every generated occurrence, including cancelled ones
- `untilDate` is inclusive by local date
- an exception with `cancelled: true` removes its occurrence
- `override` merges title, location, description, priority, busy and span (a moved occurrence keeps its original key)

- [ ] **Step 1: Failing tests** (`describe('AT-10 recurrence')`):
  - **Sample week:** demo "Class 1, 2" expanded over 2026-11-30..2026-12-07 gives 3 occurrences starting `14:00Z` on 11-30, 12-02, 12-04.
  - **Weekday filter:** "Job" over the same range gives 5 occurrences.
  - **DST:** a weekly Mon 08:00 Chicago event starting 2026-10-19, over 10-19..11-10, gives starts `13:00Z` (10-19, 10-26) and `14:00Z` (11-02, 11-09).
  - **Count and until:** `count: 2` gives exactly 2 occurrences. `untilDate: '2026-12-02'` with MWF includes 12-02 and not 12-04.
  - **Interval:** `interval: 2` weekly Thu gives every other week.
  - **Daily:** daily `interval: 1` over 3 days gives 3 occurrences.
  - **All-day:** an all-day weekly event yields `startDate` values and never shifts under `TZ=Asia/Tokyo`.
  - **Cancelled exception:** removes exactly that key.
  - **Moved exception:** an override moving 12-02 to 15:00 local yields start `21:00Z` with `key === '2026-12-02T14:00:00.000Z'` and `isException: true`.
  - **Non-recurring event:** returns itself if it overlaps the range, otherwise `[]`.
  - **Range edge:** an occurrence ending exactly at `range.start` is excluded.
  - **Cap:** a daily event with no end over a 10-year range gives `truncated: true` and 1,000 occurrences.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement by iterating local dates from `max(firstDate, rangeStartLocalDate − event duration in days)` and building each start with `instantFromLocal(date, firstLocalTime, zone)`. The duration is preserved in minutes for timed events and in days for all-day events.
- [ ] **Step 4:** Run the tests. Expected: PASS under three host zones.
- [ ] **Step 5: Hand off.** `feat(core): recurrence expansion with exceptions and DST-safe wall time (FR-009, AT-10)`

### Task 3: Agenda selector and free-time gaps

**Files:** Create `src/core/agenda/agenda.ts` and its tests. Re-export UI-facing selectors from `src/state/selectors.ts`.

**Interfaces — Consumes:** `expandEvent` (Task 2).

**Produces:**
- `type AgendaItem = { kind: 'event'; id: string /* `${eventId}|${key}` */; occurrence: Occurrence; calendarId: Id; categoryId: Id; title: string; priority: Priority; allDay: boolean; start: ISOInstant; end: ISOInstant; busy: boolean }`. Phase 2 adds `kind: 'block'`.
- `itemsInRange(s: AppSnapshot, startDate: LocalDate, endDateExclusive: LocalDate, opts: { visibleOnly: boolean }): Map<LocalDate, AgendaItem[]>`
  - Every date key in the range is present, even when it has no items.
  - Items spanning several days appear under each date they cover.
  - Sorting: all-day first, then by start, then title, then id.
- `buildDayAgenda(s, date): { allDay: AgendaItem[]; timed: AgendaItem[]; freeGaps: { start: ISOInstant; end: ISOInstant }[] }`
  - Visible items only for `allDay`/`timed`.
  - `freeGaps` = (that day's scheduling windows from `preferences.schedulingWindows`) − (all busy timed items, including hidden calendars), keeping only gaps of at least 15 minutes.

- [ ] **Step 1: Failing tests** (`describe('AT-02 day agenda')`, demo snapshot):
  - **Monday 11-30:** timed titles in order `['Class 1, 2', 'Club Meeting', 'Job']`, and free gaps 07:00–08:00, 11:00–18:00 and 21:30–24:00 local (assert ISO values).
  - **Tuesday 12-01:** `['Class 3, 4', 'Job']`.
  - **Hidden calendar:** hiding the Work calendar removes "Job" from `timed` but keeps the gap ending at 20:00 (it's still busy).
  - **Free event:** a `busy:false` event does not split gaps.
  - **All-day event:** goes in `allDay`, never in `timed`.
  - **Past midnight:** a 21:00–00:30 event appears on both dates from `itemsInRange`.
  - **Month range:** `itemsInRange` for Dec 2026 has 31 keys and Mondays have 3 items.
  - **DST day (2026-11-01):** gaps sum to the window length minus the busy time, with no hour lost.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement using `mergeIntervals`/`subtractIntervals` from Phase 0.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(core): shared agenda selector with free-time gaps (FR-002, FR-003)`

### Task 4: Fixed event commands and validation

**Files:** Create `src/core/services/events.ts` and its tests.

**Interfaces — Produces:**
- `type RepeatDraft = { kind: 'none' } | { kind: 'daily' | 'weekly'; interval: number; weekdays: number[]; ends: { kind: 'never' } | { kind: 'on'; date: LocalDate } | { kind: 'after'; count: number } }`
- `type EventDraft = { title: string; calendarId: Id; categoryId: Id; priority: Priority; allDay: boolean; date: LocalDate; endDate: LocalDate /* all-day inclusive last day */; startTime: LocalTime; endTime: LocalTime; endsNextDay: boolean; busy: boolean; repeat: RepeatDraft; location: string; description: string; tags: string[] }`
- `type FieldErrors = Partial<Record<keyof EventDraft | 'repeat.weekdays' | 'repeat.count' | 'repeat.date', string>>`
- `validateEventDraft(d: EventDraft, s: AppSnapshot): FieldErrors`. Exact messages:
  - `"Enter a title"`
  - `"Choose a calendar"`
  - `"End time must be after start time"`
  - `"End date must be on or after the start date"`
  - `"Choose at least one day"`
  - `"Enter a number from 1 to 365"`
  - `"End date must be after the first event"`
- `draftFromEvent(e: FixedEvent, occurrence?: Occurrence, timeZone: string): EventDraft` and `emptyDraft(date: LocalDate, s: AppSnapshot): EventDraft` (default calendar = first visible; category = that calendar's category; 09:00–10:00; busy true)
- `createEvent(d: EventDraft, ctx: { id: Id; now: ISOInstant; timeZone: string }): SnapshotCommand`
- `type EditScope = 'series' | 'occurrence'`
- `updateEvent(eventId: Id, d: EventDraft, scope: EditScope, occurrenceKey: string | null, ctx): SnapshotCommand`
  - `occurrence` writes/merges a `RecurrenceException.override`.
  - `series` updates the event, and if the series timing or pattern changed, removes exceptions whose keys no longer match a series occurrence. The result reports `removedExceptions: number` for the UI notice.
- `deleteEvent(eventId, scope, occurrenceKey | null): SnapshotCommand` (`occurrence` adds a cancelled exception; `series` removes the event and its exceptions)
- `findOverlaps(s, d: EventDraft, ignoreEventId: Id | null, timeZone): AgendaItem[]` (busy timed overlaps for the draft's first 8 weeks of occurrences)

- [ ] **Step 1: Failing tests** (`describe('AT-07 fixed events')`, `describe('AT-10 occurrence edits')`):
  - **Create:** `createEvent` with a valid draft adds one event with UTC span `14:00Z–17:00Z` for 08:00–11:00 Chicago on 11-30 and sets `createdAt`/`updatedAt` to `ctx.now`.
  - **End before start:** gives `{ endTime: 'End time must be after start time' }`, and the input draft is unchanged.
  - **Overnight:** `endsNextDay: true` with 21:00–00:30 is valid and the span ends the next day.
  - **Weekly with no days:** gives a `repeat.weekdays` error.
  - **Edit one occurrence:** `updateEvent(..., 'occurrence', key)` on the demo Club Meeting changes only that date's title (expansion check), and the series keeps its title.
  - **Ghost check (Review Focus 3):** override 12-02 for MWF Class, then a series update to 09:00. The exception is removed, `removedExceptions === 1`, and the 12-02 occurrence is at 09:00 with the series title.
  - **Delete one occurrence:** adds a cancelled exception, and expansion lacks that date.
  - **Delete the series:** removes the event and its exceptions.
  - **Overlaps:** `findOverlaps` for Mon 10:00–12:00 in the demo returns "Class 1, 2". A `busy:false` existing event is never returned.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(core): fixed event commands with occurrence/series scope (FR-006, FR-009)`

### Task 5: Calendar commands

**Files:** Create `src/core/services/calendars.ts` and its tests.

**Interfaces — Produces:**
- `createCalendar(name: string, categoryId: Id, id: Id): SnapshotCommand` (also makes it visible)
- `renameCalendar(id, name)`
- `setCalendarCategory(id, categoryId)` (updates only the calendar default, not existing items)
- `setCalendarVisible(id, visible: boolean)`
- `deleteCalendar(id, mode: { kind: 'move'; targetCalendarId: Id } | { kind: 'delete-items' })`, atomic over events, exceptions and (Phase 2) tasks/blocks
- `calendarItemCount(s, id): number`

Validation: trimmed name 1–60 characters, unique case-insensitively → `"A calendar with this name already exists"`. The move target can't be the same calendar or missing.

- [ ] **Step 1: Failing tests** (`describe('AT-04 calendars')`):
  - **Create:** the calendar appears in `visibleCalendarIds`.
  - **Duplicate name:** "class" against "Class" is rejected with that message.
  - **Hiding:** `setCalendarVisible(false)` leaves the events array identical.
  - **Delete with move:** deleting Class with move → Homework re-points 2 events and their exceptions.
  - **Delete items:** removes the events and exceptions of that calendar only.
  - **Missing calendar:** deleting it is an error, not a silent success.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(core): calendar management commands (FR-004)`

### Task 6: EventCard and DateNavigator

**Files:** Create `src/shared/ui/EventCard.tsx`, `src/shared/ui/DateNavigator.tsx` and their tests.

**Interfaces — Produces:**
- `<EventCard item: AgendaItem category: Category calendarName: string density: Density onOpen(item) compact?: boolean />`
  - Renders one `<button>` whose accessible name is `eventAccessibleName`.
  - Visual layout: 4 px category stripe on the inline-start side, category tint background (12% mix via `color-mix(in srgb, <color> 12%, white)`), and `CategoryIcon`.
  - **Minimal** = time + icon + title. **Balanced** adds location/tags. **Detailed** adds category name, priority label, calendar name and description (2-line clamp).
  - Priority is shown as text ("High priority") when not unlisted. Empty fields are omitted.
  - `compact` (month cells) shows only the time and title, in one line.
- `<DateNavigator date: LocalDate today: LocalDate onChange(date) unit: 'day' | 'week' | 'month' label: string />`
  - Buttons named "Previous day/week/month" and "Next day/week/month", plus "Today".
  - The label is a live heading region (`aria-live="polite"`).
  - A "Go to date" `<input type="date">` with a label.

- [ ] **Step 1: Failing tests:**
  - EventCard Minimal shows no location text even when the event has one. Detailed shows location, "Class" and "High priority".
  - The button's name equals `"Monday November 30, Class 1, 2, Class category, 8:00 AM to 11:00 AM"`.
  - The icon is `aria-hidden`.
  - DateNavigator: "Next day" calls `onChange('2026-12-03')`. "Today" is disabled when `date === today`. Typing a date in "Go to date" calls `onChange`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(shared): density-aware EventCard and DateNavigator (FR-014, A11Y-003, A11Y-008)`

### Task 7: Shell layout — detail panel, editor provider, My Calendars slot

**Files:** Modify `src/app/AppShell.tsx` and `src/app/App.tsx`. Create `src/features/event-editor/{index.ts,EventEditorProvider.tsx}` (provider plus an empty dialog shell, completed in Task 10), `src/features/event-preview/{index.ts,EventPreview.tsx,PreviewContext.tsx}` and `src/features/calendars/{index.ts,MyCalendars.tsx}` (read-only checkbox list; management comes in Task 11).

**Interfaces — Produces:**
- `useEventEditor(): { openCreate(opts?: { date?: LocalDate }): void; openEdit(eventId: Id, occurrenceKey: string | null): void }`
- `usePreview(): { open(item: AgendaItem): void; close(): void; current: AgendaItem | null }`
- `EventPreview`
  - On desktop (≥1024 px) it renders as `<aside aria-label="Event details">` in the right column.
  - Below that width it renders in a `Dialog` titled with the event title.
  - Content: full time, calendar, category, priority, location, description, tags and repeat summary ("Repeats weekly on Mon, Wed, Fri"), with Edit and Delete buttons and a Close button.
  - Closing returns focus to the card that opened it.
- The header "Add event" button is enabled and calls `openCreate({ date: selected date or today })`. The Phase 0 hint is removed.
- `MyCalendars` renders under the nav: `<section aria-labelledby>` "My calendars", with one checkbox per calendar labelled "<name> (<category>)" plus icon and swatch. Toggling it calls `setCalendarVisible`.

- [ ] **Step 1: Failing tests:**
  - Add event is enabled and opens a dialog named "Add event".
  - Selecting a card opens an aside named "Event details" containing the title. Escape or Close returns focus to the card.
  - Narrow viewport: the preview is a dialog.
  - Unchecking "Work (Work)" hides "Job" on Today and the repository still has the event (AT-04 and SPEC §6.2).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(app): detail panel, editor entry point and calendar visibility (FR-001, FR-004)`

### Task 8: Today agenda with time spine

**Files:** Rewrite `src/features/today/TodayPage.tsx`. Create `src/features/today/components/{TimeSpine.tsx,FreeGapRow.tsx,NowMarker.tsx}`.

**Interfaces — Consumes:** `buildDayAgenda`, `EventCard`, `DateNavigator`, `usePreview`, `useEventEditor`, `useToday`, `useNow`.

**Behavior (SPEC §5.1 signature element):**
- `h1` "Today" when the date is today, otherwise the formatted day heading. A `DateNavigator` with unit day. The density control stays.
- An "All day" `<section>` with an h2, shown only if there are all-day items.
- The time spine is an `<ol aria-label="Schedule for <day heading>">`. Each `<li>` holds a time label (`<time>` with tabular numbers) and an EventCard. Free gaps are `<li>` rows with the text "Free · 11:00 AM – 6:00 PM" (plain text, no button), styled quiet.
- The "now" marker is shown only when the date is today: `<li>` text "Now · 9:00 AM", placed by time.
- Empty day: "Nothing scheduled for <day>." plus an "Add event" button that opens the editor with that date.
- The Phase 0 calendars list is removed (it now lives in the sidebar).

- [ ] **Step 1: Failing tests** (`describe('AT-02')`, demo, clock pinned to Mon 2026-11-30 06:00 Chicago):
  - The list items read in order:
    1. "Free · 7:00 – 8:00 AM"
    2. the Class card
    3. "Free · 11:00 AM – 6:00 PM"
    4. Club
    5. Job
    6. "Free · 9:30 PM – 12:00 AM"
  - "Next day" shows Tuesday with Class 3, 4. "Today" returns.
  - The URL holds `?date=2026-12-01`, and a reload of that URL shows Tuesday.
  - An empty day shows the empty message, and its Add button opens the editor prefilled with that date.
  - No duplicated items across navigation.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(today): chronological agenda with time spine and free gaps (FR-002, AT-02)`

### Task 9: Calendar month, week and agenda views

**Files:** Rewrite `src/features/calendar-views/CalendarPage.tsx`. Create `components/{MonthView,WeekView,AgendaView,DayCell}.tsx`. Modify `src/app/routes.tsx` (`calendar/:view`).

**Behavior:**
- `h1` "Calendar". A view selector `SegmentedControl` with Month/Week/Agenda that updates the URL. A `DateNavigator` whose unit follows the view, with a label of "December 2026" (month) or "Nov 29 – Dec 5, 2026" (week/agenda).
- **Month:**
  - A `<table>` with `<caption>` = month label.
  - Each cell has a day-number button named "Tuesday, December 1, 3 events", which navigates to `/today?date=`.
  - Up to 3 compact cards per cell, then a button "+ N more" named "Show all N events on Tuesday, December 1", which also navigates to `/today?date=`.
  - Outside-month days are visually muted but still labelled.
  - Today's cell has `aria-current="date"` and the visible text "Today".
- **Week:** 7 `<section>`s, each with an h2 day heading and a card list (or "Nothing scheduled").
- **Agenda:** 14 days from the selected date, showing only days with items, each with an h2 and a list.
- **Narrow width:** the month table sits in a horizontally scrollable region (`role="region"`, `tabindex=0`, labelled "Month grid, scroll sideways") plus a visible link "Switch to agenda view" (A11Y-007).

- [ ] **Step 1: Failing tests** (`describe('AT-03')`):
  - Dec 2026 month has 5 rows. Feb 2026 has 4 rows. Aug 2026 has 6 rows. `weekStartsOn: 1` puts Monday first.
  - "Next month" from Dec 2026 shows January 2027 (year edge).
  - The 12-02 cell has `aria-current="date"`.
  - A crowded day (6 events) shows 3 cards and "+ 3 more". Activating it lands on Today for that date.
  - Week view of 2026-11-30 lists Monday's 3 events.
  - Switching views never changes the repository revision.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(calendar): month, week and agenda views over shared selector (FR-003, AT-03)`

### Task 10: Event editor dialog and delete flow

**Files:** Complete `src/features/event-editor/`: `EventEditorDialog.tsx`, `components/{RepeatFields,MoreDetails,ScopeChoice,ErrorSummary}.tsx`, `DeleteEventDialog.tsx`.

**Behavior (SPEC §2.4, fixed-event fields only; the flexible tab comes in Phase 2):**
- The dialog title is "Add event" or "Edit event".
- **Fields, all via `Field`:**
  - Title (required)
  - Calendar `<select>`; changing it sets the category to that calendar's default unless the user changed the category
  - Category `<select>`
  - Priority `<select>`
  - "All day" checkbox
  - Date
  - Start and End times (`<input type="time">`) and the "Ends next day" checkbox, or a Last day date when all day
  - Repeat `<fieldset>`: None/Daily/Weekly radios; for Weekly a weekday checkbox `fieldset` named "Repeat on"; "Every N days/weeks"; an Ends fieldset with Never/On date/After N times
  - "More details" (a `<details>`/`<summary>` disclosure): Location, Description (`<textarea>`), Tags (comma-separated text input), and a "Show as busy" checkbox (default on)
- **Submit:**
  - Run `validateEventDraft`. On errors, show an `ErrorSummary` (`role="alert"`, h2 "Fix 2 problems", links to the field ids), move focus to the summary, and keep the inputs as typed.
  - If `findOverlaps` returns items, show an inline warning listing them, and the primary button text becomes "Save anyway". A second activation saves (§4.2 explicit overlap confirm).
- **Editing a recurring occurrence:** before saving, a `ScopeChoice` radio fieldset "Apply changes to" offers "Only this event" or "All events in the series" (required).
- **Save:** announce "Event saved" / "Changes saved", close, and restore focus. If `removedExceptions > 0`, announce "Changes saved. N edited occurrences were reset to match the series."
- **Delete (from preview):**
  - Non-recurring: delete immediately with the toast "Deleted <title>" + Undo.
  - Recurring: `DeleteEventDialog` (alertdialog) with scope radios "Only this event" / "All events in the series"; the confirm button is "Delete". Then an undo toast.
- Cancel/Escape applies no change.

- [ ] **Step 1: Failing tests** (`describe('AT-07')`, `describe('AT-10')`, `describe('AT-29')`):
  - Create an event via keyboard only (`userEvent.type` and Tab): it appears on Today and in Month without reload.
  - An end time before the start shows the summary with focus on it. The link "End time must be after start time" focuses the End field, and the Title text is preserved.
  - Editing the Wed occurrence of the demo Class with "Only this event" changes only Wednesday.
  - "All events" changes all three days.
  - Delete with Undo restores the event (revision +2).
  - An overlap shows the warning, and "Save anyway" saves.
  - Cancel leaves the revision unchanged.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(event-editor): accessible fixed event form, occurrence scope, overlap confirm, undo delete (FR-006, FR-009, FR-022, AT-07, AT-10)`

### Task 11: Calendar management dialogs

**Files:** Create `src/features/calendars/{AddCalendarDialog,ManageCalendarDialog}.tsx` and extend `MyCalendars.tsx` with "Add calendar" and per-calendar "Manage <name>" buttons.

**Behavior:**
- **Add:** Name (required) + Category select. Save, then announce "Calendar <name> added".
- **Manage:** Rename (Field) and Category select, with Save.
- **Delete:**
  - With 0 items: confirm, then delete with an undo toast.
  - With items: an alertdialog "Delete <name>?" stating "This calendar has N items." It has a required radio fieldset "What should happen to its items?" with "Move them to [select]" or "Delete them too", and a Delete button. Then an undo toast.
- Cancel changes nothing.

- [ ] **Step 1: Failing tests** (`describe('AT-04')`):
  - Create "Lab" → add an event to it → hide it → rename it to "Labs". Today, Month and the sidebar all agree.
  - Deleting Class with "Move to Homework" keeps Monday's 3 events.
  - Cancel at the delete dialog leaves the revision unchanged.
  - Undo after deletion restores the calendar and its items.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(calendars): add, rename, recategorize and delete with item policy (FR-004, AT-04)`

### Task 12: Example data (events), workspace options, E2E and tracker

**Files:** Create `src/data/fixtures/exampleData.ts` and its tests. Modify `CalendarRepository.ts` (`WorkspaceSeed = 'empty' | 'demo' | 'example'`), `snapshotCodec.buildSeed` (it needs `today`; add a `today: () => LocalDate` dependency to the repositories and `createRepository`), `WelcomeChoice` (third card "Explore with example data") and `ResetWorkspace` ("Reset to example data"). Create `e2e/events.spec.ts` and `e2e/calendar.spec.ts`. Update `docs/requirements-tracker.md`.

**Interfaces — Produces:** `buildExampleSnapshot(today: LocalDate, timeZone: string): AppSnapshot`. It is deterministic. Ids are prefixed `ex-`. The week anchor is `W = startOfWeek(today, 1)`.

**Events** (days relative to W; Mon = W+0):

| Title | Calendar | Timing | Recurrence | Extras |
|---|---|---|---|---|
| "CSCE 436 · HCI" | Class | Mon/Wed/Fri 10:00–10:50 | weekly, no end | location "Room 120", priority high, tags ["course"]; occurrence on W+2 **cancelled** |
| "Data Structures" | Class | Tue/Thu 13:00–14:15 | weekly, until W+27 | location "Room 210" |
| "Lab section" | Class | Wed 15:00–16:50 | weekly, count 4 | — |
| "Team standup" | Meetings | 09:00–09:15 weekdays | weekly [1–5] | occurrence on W+3 **moved** to 09:30–09:45 |
| "Office hours" | Meetings | Thu 15:00–16:00 | weekly, interval 2 | — |
| "Part-time job" | Work | Sat 10:00–14:00 | weekly | — |
| "Gym · strength" | Exercise | Tue/Thu 07:00–08:00 | weekly | priority low |
| "Dentist appointment" | Personal | W+4 11:30–12:15 | one-off | location, description, priority medium |
| "Coffee with Sam" | Personal | W+1 16:00–16:30 | one-off | `busy:false` |
| "Study group" | Homework | W+4 10:30–11:30 | one-off | overlaps the Friday CSCE 436 class on purpose (a confirmed overlap) |
| "Concert" | Personal | W+5 21:00 – W+6 00:30 | one-off | crosses midnight |
| "Project deadline" | Homework | all-day W+9 | one-off | priority high |
| "Design conference" | Other | all-day W+15 to W+17 | one-off | multi-day |
| "Campus holiday" | Holidays | all-day W+18 | one-off | — |
| Crowded day W+8 | various | 6 short events 08:00–18:00 | one-off | "Advising", "Library shift", "Group call", "Peer review", "Errands", "Yoga" |

- [ ] **Step 1: Failing tests** (`describe('AT-34 example data')`):
  - `parseSnapshot` succeeds for `today` values `2026-12-02` and `2027-03-10` (DST week).
  - The two builds for the same date are deep-equal.
  - W+8 has 6 or more items.
  - The cancelled and moved occurrences behave in `expandEvent`.
  - `itemsInRange` shows the Concert on W+5 and W+6.
  - Every priority value is present.
  - At least one recurrence of each kind exists: weekdays, interval 2, count, until, no end.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement and wire the third start option and the reset option (ConfirmDialog copy: "Reset to example data?" / "This replaces everything in this browser with example events for exploring ClearCal…").
- [ ] **Step 4: E2E (keyboard only):**
  - `events.spec.ts`:
    - create, edit one occurrence, edit the series, delete and undo
    - the overlap confirm
    - the error summary focus
  - `calendar.spec.ts`:
    - Month → "+ more" → Today
    - views across the year edge
    - My Calendars hide/show
    - create, rename and delete a calendar with "move"
  - axe scans of Today, Month, Week, Agenda, the editor dialog, the preview aside and the delete-calendar dialog
  - 375 px: month region scrollable + agenda link, no page horizontal scroll
- [ ] **Step 5: Phase gate.** Run `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`. Expected: all pass. Update the tracker:
  - **done:** FR-002, FR-003, FR-004, FR-006, FR-009 and AT-02/03/04/07/10
  - **partial:** AT-34 (tasks part pending)
- [ ] **Step 6: Hand off (no git).** List the files and suggest `feat: Phase 1 calendar views, fixed events, recurrence and example data`. **Stop.** Phase 2 needs approval.

---

## Self-Review Notes

- **Coverage:** FR-002 (T8), FR-003 (T1, T9), FR-004 (T5, T7, T11), FR-006 (T4, T10), FR-009 (T2, T4, T10), FR-022 (T10, T11), FR-023 example (T12). The FR-014 card basics are in T6; Phase 4 completes "expand any card".
- **Deferred on purpose:** the flexible tab, task blocks in the agenda (Phase 2); week and priority filters, the legend and palette (Phase 4); drag-and-drop (MAY, never the only way).
- **Builder's calls to log as ADRs:**
  - week view = day sections, not an hour grid
  - month cell max 3 cards
  - editing the series time resets orphaned exceptions, with a notice
  - free gaps ≥15 min, computed from all busy items
  - the preview is an aside at ≥1024 px and a dialog below that
  - the agenda view covers 14 days
  - example data is anchored to the current week
