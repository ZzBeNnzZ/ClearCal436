# Phase 2 — Flexible Tasks Implementation Plan

> **For agentic workers:** NEVER run git commands that change state (CLAUDE.md §8). REQUIRED SUB-SKILL: superpowers:executing-plans (or subagent-driven-development). **Do not start until the user approves this plan.** This plan was written before Phase 1 was built: at phase start, re-read the Phase 1 interfaces it consumes (`AgendaItem`, `itemsInRange`, `buildDayAgenda`, `EventEditorDialog`, `usePreview`, `deleteCalendar`, `buildExampleSnapshot`) and amend names to match the code, recording each change as a ruling.

**Goal:** Users can create, edit, complete and delete flexible tasks (duration plus deadline), see their status and remaining time everywhere, set default and per-task scheduling windows, and place or move task blocks by hand using an accessible dialog. Automatic suggestions come in Phase 3.

**Architecture:**
- Task and block commands are pure `SnapshotCommand`s in `src/core/services/tasks.ts`.
- Status is **derived**, never stored: it comes from `completedAt` plus the accepted block minutes (SPEC §6).
- A shared `busyIntervals` function in `src/core/schedule/busy.ts` is the single definition of "busy". It covers all busy fixed occurrences, including hidden calendars, plus task blocks. Phase 3's solver reuses it.
- Task blocks join the agenda as `AgendaItem { kind: 'block' }`, so Today, Calendar and the preview show them with no per-view logic.

**Spec:** FR-007, FR-008, FR-010, FR-013 (the manual part), FR-022, FR-023 (example tasks), A11Y-001/005/010.

**Tests:** AT-08, AT-09, AT-11 (window configuration part), AT-14 (manual move part), AT-34 (tasks part).

## Global Constraints

- Phase 0 and Phase 1 constraints apply.
- Task duration is a whole number of minutes, from 1 to 10,080 (7 days). It is entered as Hours + Minutes number inputs, never a free-text "3h".
- The deadline is a date plus a time. It is stored as an ISO instant in the display zone. On create, the deadline must be in the future relative to the clock: `"Choose a deadline in the future"`. On edit, a past deadline is allowed but warned about.
- `earliestStart` must be before the deadline: `"Earliest start must be before the deadline"`.
- Status rules:
  - `completed` if `completedAt` is set
  - otherwise `scheduled` if scheduled minutes ≥ duration
  - `partial` if 0 < scheduled minutes < duration
  - `unscheduled` if scheduled minutes = 0
  - `overdue` is a separate flag: deadline ≤ now and not completed
- `remainingMinutes = max(0, duration − scheduledMinutes)`. Completed duration is **not** tracked separately (task-level completion only, §14.4 #5).
- Preferred windows on a task **replace** the default windows for that task. They are always intersected with `[max(now, earliestStart), deadline)` (FR-010).
- Manual blocks may overlap commitments or miss the deadline, but only after an explicit warning and "Save anyway" (FR-013). Blocks never overlap other blocks of the **same** task.
- Deleting a task with blocks is confirmed and deletes the blocks atomically, with an undo toast (SPEC §6.2).
- Labels: "Fixed event" and "Flexible task" type markers (text + icon) on every card, preview and list row (SPEC §5.1: type is separate from category).

## Review Focus

1. **Lowering the duration below the minutes already scheduled:** the edit dialog asks which blocks to keep (checkbox list). It never silently truncates (SPEC §4.4 step 5). *Pinned in Task 1 and Task 6.*
2. **Completing a task, then undo:** status, remaining minutes and the Today summary count all revert. *Pinned in Task 2 and Task 7.*
3. **Deleting a calendar that contains tasks:** the Phase 1 `deleteCalendar` must move or delete tasks *and their blocks*. *Pinned in Task 1.*
4. **A block at the deadline boundary:** a block ending exactly at the deadline is on time. Ending one minute after triggers the warning. *Pinned in Task 3.*
5. **Scheduling windows that end at midnight and DST days:** the window editor accepts "until midnight" (24:00) and round-trips it unchanged. *Pinned in Task 5.*

---

## File Structure

```text
src/core/services/tasks.ts            # TaskDraft, validateTaskDraft, createTask, updateTask, deleteTask, completeTask, reopenTask
src/core/services/blocks.ts           # addBlock, moveBlock, cancelBlock, blockWarnings
src/core/services/preferences.ts      # + setSchedulingWindows
src/core/schedule/busy.ts             # busyIntervals(snapshot, range, opts)
src/core/schedule/taskStatus.ts       # taskProgress, taskStatus, sortTasks
src/core/agenda/agenda.ts             # + kind: 'block' items, gaps subtract blocks
src/features/event-editor/            # + Flexible task tab (TaskFields, WindowsEditor reuse)
src/features/tasks/                   # TasksPage, TaskRow, TaskFilterTabs, DeleteTaskDialog
src/features/scheduling/              # BlockDialog (manual place/move); Phase 3 adds PlanPreview here
src/features/settings/                # + SchedulingWindowsSection
src/shared/ui/WindowsEditor.tsx       # days fieldset + start/end time rows (shared by settings and task form)
src/features/today/                   # + "Flexible tasks needing a time" summary
src/data/fixtures/exampleData.ts      # + tasks and blocks
e2e/tasks.spec.ts
```

---

### Task 1: Task commands and validation

**Files:** Create `src/core/services/tasks.ts` and its tests. Modify `src/core/services/calendars.ts` (`deleteCalendar` covers tasks and blocks).

**Interfaces — Produces:**
- `type TaskDraft = { title; calendarId; categoryId; priority; durationHours: number; durationMinutes: number; deadlineDate: LocalDate; deadlineTime: LocalTime; earliestDate: LocalDate | ''; earliestTime: LocalTime | ''; usePreferredWindows: boolean; preferredWindows: TimeWindow[]; allowSplit: boolean; location; description; tags: string[] }`
- `validateTaskDraft(d, s, now: Date, mode: 'create' | 'edit'): FieldErrors<TaskDraft>`. Exact messages:
  - `"Enter a title"`
  - `"Enter a duration of at least 1 minute"`
  - `"Duration can be at most 7 days"`
  - `"Choose a deadline in the future"` (create only)
  - `"Earliest start must be before the deadline"`
  - `"Choose at least one day"`
  - `"End time must be after start time"` (per window)
- `emptyTaskDraft(today: LocalDate, s): TaskDraft` (deadline today+1 at 17:00, 60 minutes)
- `taskDraftFrom(task, timeZone)`
- `createTask(d, ctx: { id; now: ISOInstant; timeZone }): SnapshotCommand`
- `updateTask(id, d, ctx, keepBlockIds?: Id[]): SnapshotCommand`. If the new duration < scheduled minutes and `keepBlockIds` is not given, it fails with issue code `'choose-blocks'` (path `blocks`). When given, it keeps only those blocks and fails again if they still exceed the duration.
- `deleteTask(id): SnapshotCommand` (task + blocks)
- `completeTask(id, now)` and `reopenTask(id)`

- [ ] **Step 1: Failing tests** (`describe('AT-08 flexible tasks')`):
  - **Create:** 180 min with deadline Fri 10:00 Chicago stores `deadline === '2026-12-04T16:00:00.000Z'`.
  - **Past deadline:** rejected on create, allowed on edit.
  - **Zero duration:** rejected.
  - **Earliest start:** after the deadline is rejected.
  - **Choose blocks:** with 120 scheduled minutes, `updateTask` to 60 min returns `'choose-blocks'`. With a valid `keepBlockIds` it succeeds and removes the other blocks.
  - **Delete:** `deleteTask` removes the task and its 2 blocks.
  - **Complete:** `completeTask` sets `completedAt`, and `reopenTask` clears it.
  - **Calendar delete:** `deleteCalendar` with move re-points tasks. With delete-items it removes the tasks and their blocks (Review Focus 3).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(core): flexible task commands and validation (FR-007)`

### Task 2: Busy intervals and task status

**Files:** Create `src/core/schedule/busy.ts` and `src/core/schedule/taskStatus.ts` with their tests.

**Interfaces — Produces:**
- `busyIntervals(s, range: { start: ISOInstant; end: ISOInstant }, opts?: { excludeTaskId?: Id; excludeBlockId?: Id }): Interval[]`. Merged, epoch ms. Covers busy fixed occurrences of **all** calendars (all-day events count as busy only if `busy: true`; imported transparency will map onto this later) plus task blocks.
- `taskProgress(s, taskId): { scheduledMinutes; remainingMinutes; blocks: TaskBlock[] }`
- `taskStatus(task, progress): 'unscheduled' | 'partial' | 'scheduled' | 'completed'`
- `isOverdue(task, now): boolean`
- `sortTasks(tasks, s)`: by deadline, then priority (high > medium > low > unlisted), then title, then id (matches the SPEC §4.3 batch order)

- [ ] **Step 1: Failing tests** (`describe('AT-09 task status')`):
  - **Unscheduled:** a demo task with no blocks.
  - **Partial:** one 60-min block on a 180-min task gives `partial` with remaining 120.
  - **Scheduled:** three 60-min blocks give `scheduled`.
  - **Completed:** `completedAt` set gives `completed`, even with 0 blocks.
  - **Overdue:** a deadline before the clock gives `isOverdue` true.
  - **Busy:** `busyIntervals` includes a hidden calendar's events, excludes `busy:false` events, includes blocks, and with `excludeTaskId` omits that task's blocks.
  - **Sorting:** demo tasks order Grocery, Assignment, Study, Gym.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(core): derived task status and shared busy intervals (FR-008)`

### Task 3: Manual block commands

**Files:** Create `src/core/services/blocks.ts` and its tests.

**Interfaces — Produces:**
- `type BlockWarning = { kind: 'overlap'; with: AgendaItem[] } | { kind: 'after-deadline' } | { kind: 'before-earliest' } | { kind: 'exceeds-duration'; overByMinutes: number } | { kind: 'in-past' }`
- `blockWarnings(s, taskId, start, end, now, ignoreBlockId?): BlockWarning[]`
- `addBlock(taskId, start, end, id): SnapshotCommand` and `moveBlock(blockId, start, end): SnapshotCommand`. Hard errors: `end > start`; no overlap with the same task's other blocks (`"This overlaps another block of the same task"`); the task exists and isn't completed.
- `cancelBlock(blockId): SnapshotCommand` (its duration goes back to remaining)

- [ ] **Step 1: Failing tests** (`describe('AT-14 manual blocks')`):
  - **Deadline edge:** a block ending exactly at the deadline has no `after-deadline` warning. One minute later does (Review Focus 4).
  - **Overlap:** a block over Mon 08:00–11:00 Class warns `overlap` naming "Class 1, 2".
  - **Same task:** overlapping a block of the same task is an error.
  - **Cancel:** `cancelBlock` raises remaining minutes by the block length.
  - **Hidden calendars:** an event on a hidden calendar still triggers the overlap warning.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(core): manual task block commands with warnings (FR-013)`

### Task 4: Task blocks in the shared agenda

**Files:** Modify `src/core/agenda/agenda.ts`, `src/shared/ui/EventCard.tsx` and `src/features/event-preview/EventPreview.tsx`.

**Interfaces — Changes:**
- `AgendaItem` gains `{ kind: 'block'; blockId; taskId; task: FlexibleTask; blockIndex: number; blockCount: number }`.
- `buildDayAgenda.freeGaps` now also subtracts blocks.
- EventCard shows a "Flexible task" marker for blocks. Its spoken name appends `", flexible task block 1 of 2"`.
- For a block, the preview shows the task title, remaining/total time, deadline and status, with the actions "Move block", "Cancel block" (undo toast) and "Open task".

- [ ] **Step 1: Failing tests:**
  - A block appears on Today, in the Month cell and in Week, with the right time.
  - The free gaps on that day shrink accordingly.
  - The preview of a block shows "Due Fri, Dec 4 at 10:00 AM" and "2 of 3 hours scheduled".
  - "Cancel block" + Undo restores it.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(agenda): task blocks in every view and preview (FR-008, SPEC §6.2)`

### Task 5: Scheduling windows — settings and shared editor

**Files:** Create `src/shared/ui/WindowsEditor.tsx` and `src/features/settings/components/SchedulingWindowsSection.tsx`. Modify `src/core/services/preferences.ts` (add `setSchedulingWindows`).

**Behavior:**
- `WindowsEditor` edits a list of rows. Each row is a `fieldset` named "Time window N" containing:
  - a days checkbox group (Sun–Sat, full names as labels, short names visible)
  - a Start time input
  - an End time input plus an "Until midnight" checkbox (sets `24:00`)
  - a "Remove window N" button

  An "Add another time window" button adds a row.
- The Settings section is titled "When can ClearCal suggest times?" with explanatory text. It saves with an explicit "Save scheduling hours" button (announce "Scheduling hours saved"). Cancel resets the edits.

- [ ] **Step 1: Failing tests** (`describe('AT-11 windows')`):
  - The default shows one window, all days, 7:00 AM until midnight ("Until midnight" checked).
  - Unchecking every day shows "Choose at least one day" on save.
  - Setting weekdays 09:00–17:00 and saving gives preferences equal to `[{ daysOfWeek:[1,2,3,4,5], startTime:'09:00', endTime:'17:00' }]`.
  - A reload keeps the setting (AT-20 part).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(settings): default scheduling windows editor (FR-010)`

### Task 6: Flexible task tab in the editor

**Files:** Modify `src/features/event-editor/EventEditorDialog.tsx`. Create `components/{TypeChoice,TaskFields,ChooseBlocksStep}.tsx`.

**Behavior (SPEC §2.4):**
- The top of the dialog has a `SegmentedControl` "Type" with "Fixed event" / "Flexible task". Only the active type's fields are rendered. Shared fields (title, calendar, category, priority, More details) keep their values when switching.
- **Flexible fields:**
  - Duration `fieldset` with Hours and Minutes number inputs
  - Deadline date + time
  - "Allow splitting into smaller blocks" checkbox, with the hint "ClearCal always tries one block first"
- **More details:**
  - Earliest start (date + time)
  - "Use different hours for this task" checkbox, which reveals a `WindowsEditor`
  - Location, Description and Tags
- The primary button is "Save task". (Phase 3 adds "Save and find times".)
- **Editing with too many scheduled minutes:** `ChooseBlocksStep` lists the blocks as checkboxes ("Mon, Nov 30, 11:00 AM – 12:00 PM") inside a fieldset named "Which blocks should stay?", with a live total "Keeping 60 of 60 minutes". Save stays disabled with an explanation until the total fits.
- The dialog is opened from Add event (choosing the type), from Tasks "+ Flexible task", and from "Edit" in a task row or the preview.

- [ ] **Step 1: Failing tests** (`describe('AT-08')`):
  - Create a 180-min task with the keyboard. It is saved unscheduled and appears in Tasks with "3 hours left".
  - Switching type keeps the title.
  - An invalid duration shows the error summary, with the inputs kept.
  - Editing a duration below the scheduled minutes shows the choose-blocks step, and saving with one block kept removes the others (Review Focus 1).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(event-editor): flexible task form with block reconciliation (FR-007, FR-010)`

### Task 7: Tasks page and Today summary

**Files:** Rewrite `src/features/tasks/TasksPage.tsx`. Create `components/{TaskRow,TaskFilterTabs,DeleteTaskDialog}.tsx`. Modify `src/features/today/TodayPage.tsx` (add the summary).

**Behavior:**
- `h1` "Tasks" and a "+ Flexible task" button.
- A filter `SegmentedControl` named "Show" with Unscheduled / Scheduled / Completed / All, each label carrying its count ("Unscheduled (4)"). Partial tasks count as Unscheduled because they still need time. The filter is kept in the URL `?show=`.
- Each `TaskRow` (an `<li>` with an h3 title) shows:
  - the category icon and name text
  - the "Flexible task" marker
  - "3 hours · 2 hours left", "Due Fri, Dec 4, 10:00 AM", the priority label, and a status text such as "Partly scheduled"; "Overdue" has an icon and text
  - buttons "Edit", "Add time manually" (BlockDialog), "Mark complete" / "Mark not complete", and "Delete"
- Mark complete applies immediately with an undo toast ("Marked Study for a test complete").
- Delete is confirmed if the task has blocks, otherwise it's immediate with undo.
- Empty states per filter, e.g. "No unscheduled tasks. Everything has a time." with an "Add a flexible task" button.
- Today shows, under the agenda, a `<section>` "Flexible tasks needing a time: N" with a "Review tasks" link to `/tasks?show=unscheduled`, shown only if N > 0.

- [ ] **Step 1: Failing tests** (`describe('AT-09')`):
  - The demo shows "Unscheduled (4)".
  - Completing Grocery moves it to Completed and the Today summary shows 3. Undo restores 4 (Review Focus 2).
  - Deleting a task with blocks asks for confirmation, and Cancel changes nothing.
  - Rows are ordered by deadline.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(tasks): task list with status filters, completion undo, Today summary (FR-008)`

### Task 8: Manual block dialog (place and move)

**Files:** Create `src/features/scheduling/{index.ts,BlockDialog.tsx}`.

**Behavior:**
- The title is "Schedule time for <task>" or "Move block". Fields: Date, Start time, End time (prefilled with the remaining duration, max 4 h), plus a live line "This block is 1 hour. 2 hours left after it."
- Warnings from `blockWarnings` are listed in a `role="status"` region with icon + text:
  - "Overlaps Class 1, 2 (8:00 – 11:00 AM)"
  - "Ends after the deadline (Fri 10:00 AM)"
- With warnings, the button changes to "Save anyway". Hard errors use the form error summary.
- Keyboard only. There is no drag (A11Y-010). It is opened from "Add time manually", "Move block" and Phase 3's alternatives.

- [ ] **Step 1: Failing tests** (`describe('AT-14')`):
  - Placing a 60-min block on Mon 11:00 has no warnings, saves, and appears on Today.
  - Moving it onto 18:00 warns about the overlap with Club Meeting, and "Save anyway" saves.
  - Cancel changes nothing.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): keyboard block placement and move with warnings (FR-013, A11Y-010)`

### Task 9: Example tasks, E2E and tracker

**Files:** Modify `src/data/fixtures/exampleData.ts` and its tests. Create `e2e/tasks.spec.ts`. Update the tracker.

**Example tasks** (relative to the week anchor W; `now` = the clock at load):

| Task | Duration | Deadline | Setup |
|---|---|---|---|
| "Read chapter 5" | 90 min | W+3 17:00 | unscheduled |
| "Write lab report" | 180 min | W+6 23:59 | `allowSplit`, one 60-min block on W+1 18:00, so partial |
| "Grocery run" | 45 min | W+5 12:00 | scheduled: one 45-min block W+2 17:00 |
| "Pay rent" | 15 min | W+0 09:00 | completed |
| "Prepare presentation" | 240 min | W+10 10:00 | priority high; preferred windows weekdays 13:00–18:00 |
| "Renew library book" | 15 min | W−1 12:00 | overdue, unscheduled |

The validation exception for "Renew library book" is fine: fixtures bypass create-time "future deadline" validation but still pass `parseSnapshot`.

- [ ] **Step 1: Failing tests** (`describe('AT-34 example tasks')`): one task of each status plus one overdue; one `allowSplit`; one with preferred windows; parse is OK; deterministic.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4: E2E** (keyboard only, `tasks.spec.ts`):
  - create a task
  - add a manual block
  - move it with an overlap warning
  - mark complete, then undo
  - delete a task with blocks
  - set the scheduling windows
  - axe scans of Tasks (each filter), the task form and BlockDialog
- [ ] **Step 5: Phase gate.** All commands pass. Tracker:
  - **done:** FR-007, FR-008, AT-08, AT-09, AT-34
  - **partial:** FR-010 / AT-11 (solver honoring windows is Phase 3) and FR-013 / AT-14 (alternatives are Phase 3)
- [ ] **Step 6: Hand off (no git).** `feat: Phase 2 flexible tasks, manual blocks, scheduling windows`. **Stop.**

---

## Self-Review Notes

- **Coverage:** FR-007 (T1, T6), FR-008 (T2, T4, T7), FR-010 (T5, T6; solver in Phase 3), FR-013 manual (T3, T8), FR-022 (T7, T8), example tasks (T9).
- **Calls to log:**
  - partial counts as Unscheduled in the filter
  - task windows replace the defaults
  - manual blocks may overlap after a warning
  - duration max 7 days
  - the default new task is 60 min due tomorrow at 17:00
