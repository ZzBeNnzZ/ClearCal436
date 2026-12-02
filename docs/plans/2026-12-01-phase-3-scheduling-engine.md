> **Superseded (2026-12-01).** Increment 3 replaced this single-task plan with the batch scheduling engine (SPEC §4.3, ADR-068 to ADR-071). Kept for history; Tasks 1 to 2 (windows, slot grid) and 6 to 7 (confirm, conflicts) inform the new design but their rules changed (splitting, ordering, candidate count, staleness).

# Phase 3 — Scheduling Engine Implementation Plan

> **For agentic workers:** NEVER run git commands that change state (CLAUDE.md §8). REQUIRED SUB-SKILL: superpowers:executing-plans (or subagent-driven-development). **Do not start until the user approves this plan.** Written before Phases 1–2 were built: at phase start, re-read `busyIntervals`, `taskProgress`, `sortTasks`, `blockWarnings`, `BlockDialog`, `EventEditorDialog` and `TaskRow` and amend names to match, recording each change as a ruling.

**Goal:** For any flexible task, ClearCal proposes up to three feasible, explained plans before the deadline, around every commitment. It prefers one continuous block, offers splitting only when needed and allowed, never writes before the user confirms, revalidates on confirm, and flags tasks whose blocks are hit by new commitments.

**Architecture:**
- A pure, deterministic solver in `src/core/scheduling/` that never imports React or storage. It works on merged epoch-ms intervals from the Phase 0 helpers and the Phase 2 `busyIntervals`.
- `suggestPlans` returns data only. `confirmPlan` is a `SnapshotCommand` that re-checks everything against the latest snapshot.
- UI lives in `src/features/scheduling/`.

**Spec:** SPEC §4 (all), FR-010 (solver part), FR-011, FR-012, FR-013, FR-022.

**Tests:** AT-11, AT-12, AT-13, AT-14, plus SPEC §4.4's case list. EVAL-2 must be completable with the sample data.

## Global Constraints

- Phase 0–2 constraints apply.
- **Slot grid:** candidate starts sit on **15-minute local wall-clock boundaries** (:00, :15, :30, :45 in the display zone). The duration is exact (a 50-minute task ends at :50).
- **Minimum split segment:** 30 minutes. Only the final segment may be shorter (but > 0).
- **Never earlier than now:** no candidate starts before `now` rounded up to the next 15-minute boundary.
- **Hard constraints for suggestions:** deadline, effective windows, earliest start, and no overlap with busy time (all busy fixed occurrences, including hidden calendars and `busy:true` all-day events, plus every accepted block). The only exception is explicit relaxation (Task 5).
- **Effective windows** = task `preferredWindows` if set, otherwise `preferences.schedulingWindows`, intersected with `[max(nowRounded, earliestStart), deadline)`.
- **Search horizon:** search week by week until enough plans are found or the deadline is reached, capped at **26 weeks**. If the cap is hit, the result says "Searched the next 26 weeks". Never silently drop a valid deadline window inside the cap.
- **Plans:** default 3 per request. "Show more" returns the next 3 (offset).
- **Diversity rule for continuous plans:** at most one plan per local day, earliest first. If fewer than 3 days have room, fill in with later non-overlapping slots on days already used.
- **Determinism:** the same snapshot + task + now + options give an identical result. `plan.id` = `${taskId}:${blocks.map(b => b.start).join(',')}`.
- **Copy:** suggestions are always labelled in text "Suggestion" / "Suggested times". "Nothing is added until you confirm." appears in the preview.

## Review Focus

1. **Stale preview:** open suggestions, add a conflicting fixed event in another tab, then confirm. The confirm must fail with an explanation and fresh suggestions, never a double booking. *Pinned in Task 6 and Task 8.*
2. **Double confirm:** pressing Confirm twice, or confirming after the task became fully scheduled, adds blocks only once. *Pinned in Task 6.*
3. **Midnight deadline / 24:00 windows:** a deadline of Sun 24:00 allows a block ending at 00:00 exactly. A window ending at 24:00 never yields a block crossing into the next day's 00:00–07:00. *Pinned in Task 1 and Task 3.*
4. **DST day (2026-11-01, 25 hours):** slots stay on local quarter hours, and nothing is shifted an hour. *Pinned in Task 2.*
5. **A partially scheduled task:** suggestions cover only the **remaining** minutes and never overlap the task's own existing blocks. *Pinned in Task 3.*

---

## File Structure

```text
src/core/scheduling/windows.ts        # effectiveWindowIntervals
src/core/scheduling/candidates.ts     # freeIntervals, slotStarts
src/core/scheduling/suggest.ts        # suggestPlans (continuous + split + diagnostics)
src/core/scheduling/explain.ts        # reason codes → plain-language description
src/core/scheduling/confirm.ts        # confirmPlan, rescheduleBlock
src/core/scheduling/conflicts.ts      # findBlockConflicts
src/core/scheduling/batch.ts          # suggestBatch (Task 10, optional)
src/features/scheduling/              # PlanPreviewDialog, NoPlanPanel, ConflictNotice, BlockDialog alternatives, BatchPlanDialog
src/features/event-editor/            # + "Save and find times"
src/features/tasks/                   # + "Find times" action, conflict badges
src/features/today/                   # + conflict notices on affected blocks
e2e/scheduling.spec.ts
```

---

### Task 1: Effective windows

**Files:** Create `src/core/scheduling/windows.ts` and its tests.

**Interfaces — Produces:** `effectiveWindowIntervals(task: FlexibleTask, prefs: Preferences, now: Date, range: { start: ISOInstant; end: ISOInstant }, opts?: { relax?: 'whole-day' }): Interval[]`. It expands each `TimeWindow` per local date in the range (honoring `startDate`/`endDate` and `daysOfWeek`). `24:00` means the next local midnight. The result is clipped to `[max(nowRounded, earliestStart), deadline)` and merged. `relax: 'whole-day'` replaces the windows with 00:00–24:00 every day.

- [ ] **Step 1: Failing tests** (`describe('AT-11 effective windows')`, now = Mon 2026-11-30 06:00 Chicago):
  - **Defaults:** the default windows for the demo Study task give the first interval `[Mon 07:00, Tue 00:00)` and the last ending at Fri 10:00 (the deadline).
  - **Task windows:** Mon/Wed 13:00–15:00 replace the defaults.
  - **Earliest start:** Wed 00:00 drops Mon/Tue.
  - **Midnight deadline:** a deadline of Sun 2026-12-06 24:00 lets the last interval end exactly at `2026-12-07T06:00:00.000Z`.
  - **DST:** on 2026-11-01 a 07:00–24:00 window is 17 hours long.
  - **Relax:** `relax: 'whole-day'` starts at `nowRounded`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): effective scheduling windows (FR-010)`

### Task 2: Free intervals and the slot grid

**Files:** Create `src/core/scheduling/candidates.ts` and its tests.

**Interfaces — Produces:**
- `freeIntervals(windows: Interval[], busy: Interval[]): Interval[]` (`subtractIntervals`)
- `slotStarts(free: Interval, durationMs: number, timeZone: string): Generator<number>`: local quarter-hour starts `s` with `s + duration ≤ free.end`, in order.

- [ ] **Step 1: Failing tests:**
  - **Snapping:** a free interval of `[11:07, 14:00)` for 120 min yields 11:15, 11:30 … 12:00 local.
  - **Exact fit:** `[11:00, 12:00)` for 60 min yields only 11:00.
  - **Too short:** `[11:00, 11:59)` for 60 min yields nothing.
  - **DST:** on the fall-back day, starts are local :00/:15/:30/:45 in both 01:xx hours.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): free intervals and local quarter-hour slot grid (SPEC §4.2)`

### Task 3: Continuous suggestions, ranking and explanations

**Files:** Create `src/core/scheduling/suggest.ts`, `src/core/scheduling/explain.ts` and their tests.

**Interfaces — Produces:**
- `type ReasonCode = 'continuous' | 'split' | 'no-conflicts' | 'before-deadline' | 'within-your-hours' | 'within-task-hours' | 'outside-usual-hours'`
- `type SuggestResult = { kind: 'plans'; plans: SchedulePlan[]; hasMore: boolean; searchedUntil: ISOInstant; horizonCapped: boolean } | { kind: 'already-scheduled' } | { kind: 'none'; diagnosis: Diagnosis }`
- `SchedulePlan` follows SPEC §6 plus `id: string; relaxed: boolean`.
- `suggestPlans(s: AppSnapshot, taskId: Id, now: Date, opts?: { offset?: number; limit?: number; relax?: 'whole-day'; durationMinutes?: number; excludeBlockId?: Id }): SuggestResult`
  - The required duration = `opts.durationMinutes ?? remainingMinutes`.
  - Busy = `busyIntervals(s, range, { excludeBlockId })`, which includes the task's own other blocks so suggestions never overlap them.
- `describePlan(plan, task, timeZone): string`, e.g. `"One 3-hour block on Monday, Nov 30, 11:00 AM – 2:00 PM. Fits your usual hours, has no conflicts, and finishes before Friday 10:00 AM."` (Split: `"2 blocks, 2 hours total: …"`.)

- [ ] **Step 1: Failing tests** (`describe('AT-12 suggestions')`, demo, now = Mon 06:00 Chicago, default windows):
  - **Study task (180 min):** exactly 3 plans:
    1. Mon 11:00–14:00
    2. Tue 07:00–10:00
    3. Wed 11:00–14:00

    Each is `continuous`, and its description contains "finishes before Friday 10:00 AM".
  - **No writes:** the snapshot is deep-equal before and after (no writes).
  - **Feasibility:** every block is inside the windows, ≥ now and ≤ the deadline, and doesn't overlap `busyIntervals`.
  - **Hidden calendar:** hiding the Class calendar does **not** change the plans (hidden still blocks).
  - **Back-to-back:** a plan may start exactly at 11:00 when Class ends at 11:00.
  - **Partial task:** with a 60-min block already on Mon 11:00, the plans cover 120 min and none overlaps 11:00–12:00 (Review Focus 5).
  - **Fully scheduled:** gives `already-scheduled`.
  - **Show more:** `offset: 3` returns the next 3 distinct plans, and `hasMore` is accurate.
  - **Clock:** now = Mon 12:10 makes the first plan start Mon 12:15.
  - **Midnight deadline:** a Gym task with deadline Sun 24:00 and the latest-only window available can end at 00:00 exactly.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the week-by-week search and the diversity rule from the Global Constraints.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): deterministic continuous plan suggestions with explanations (FR-011, AT-12)`

### Task 4: Split plans

**Files:** Modify `suggest.ts` and add tests.

**Algorithm (when no continuous plan exists and `allowSplit` is on):**
1. Collect the free intervals (≥30 min each, after snapping the start to the grid) up to the deadline.
2. **Plan A, fewest blocks:** take intervals in descending length (ties go to the earlier one), allocating `min(remaining, length)` until the requirement is met. Sort the chosen blocks chronologically.
3. **Plan B, earliest finish:** take intervals in chronological order, allocating the same way.
4. **Plan C:** Plan B starting from the second available day.
5. Drop duplicates. Order by block count, then the finish time of the last block.
6. Validity: each block except the last chronological one is ≥30 min, the total equals the required minutes exactly, and no block overlaps another.

- [ ] **Step 1: Failing tests** (`describe('AT-13 split')`):
  - **Split:** a 120-min task with windows Mon 07:00–09:00 and Mon 11:00–12:00 and a deadline of Mon 23:59 gives one plan: 07:00–08:00 + 11:00–12:00 (2 blocks, 120 min).
  - **Not allowed:** the same task with `allowSplit: false` gives `none` with diagnosis `no-continuous-slot`.
  - **Too long overall:** 180 min gives `none` with diagnosis `insufficient-total-time`, `availableMinutes: 120`.
  - **Rounding:** a 95-min task split never yields a non-final block under 30 min.
  - **Continuous first:** when a continuous plan exists, no split plan is returned.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): split plans only when needed and allowed (FR-012, AT-13)`

### Task 5: No-feasible diagnosis and explicit relaxation

**Files:** Modify `suggest.ts` and `explain.ts`.

**Interfaces — Produces:** `type Diagnosis = { code: 'deadline-passed' | 'no-time-before-deadline' | 'no-continuous-slot' | 'insufficient-total-time' | 'windows-too-narrow'; availableMinutes: number; requiredMinutes: number; suggestions: ('allow-split' | 'widen-hours' | 'change-deadline' | 'shorten-duration' | 'schedule-manually')[]; message: string }`

- `windows-too-narrow`: no plan fits within the effective windows, but one would fit with `relax: 'whole-day'`. Suggest `widen-hours`.
- Messages:
  - `"The deadline has passed."`
  - `"There's no single free stretch of 3 hours before Friday 10:00 AM. Allow splitting to use shorter blocks."`
  - `"Only 2 hours are free before the deadline, but this task needs 3."`
  - `"Nothing fits inside your usual hours, but times outside them are free."`
- Relaxed plans carry `relaxed: true`, the reason `outside-usual-hours`, and a description starting "Outside your usual hours:".

- [ ] **Step 1: Failing tests** for every diagnosis code with exact messages, plus relaxed plans being flagged.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): explain infeasible plans and support explicit relaxation (FR-010, FR-011)`

### Task 6: Confirm, revalidate and reschedule

**Files:** Create `src/core/scheduling/confirm.ts` and its tests.

**Interfaces — Produces:**
- `confirmPlan(plan: SchedulePlan, ctx: { now: Date; newIds: Id[]; allowRelaxed: boolean }): SnapshotCommand`. It fails with an issue `code` of:
  - `'task-missing'`
  - `'task-completed'`
  - `'already-scheduled'` (remaining < plan total)
  - `'conflict'` (any block now overlaps busy time; the message names the item)
  - `'outside-windows'` (unless `relaxed && allowRelaxed`)
  - `'past-deadline'`
  - `'in-past'`

  On success it adds every block atomically.
- `rescheduleBlock(blockId, plan, ctx): SnapshotCommand` atomically removes the old block and adds the new one(s). It validates with the old block excluded.

The UI keeps `plan.id` and disables Confirm while the commit is pending (the double-confirm guard is layered: the UI disables the button and `already-scheduled` is the backstop).

- [ ] **Step 1: Failing tests** (`describe('AT-14 confirm')`):
  - Confirming the first Study plan adds 1 block with 180 min.
  - Confirming the same plan again gives `already-scheduled` (Review Focus 2).
  - After adding a fixed event on Mon 12:00–13:00, confirming the stale plan gives `conflict` naming it, and the snapshot is unchanged (Review Focus 1).
  - A relaxed plan without `allowRelaxed` gives `outside-windows`.
  - `rescheduleBlock` moves a block, and the total minutes are unchanged.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): atomic, revalidated plan confirmation (FR-013, AT-14)`

### Task 7: Conflict detection for accepted blocks

**Files:** Create `src/core/scheduling/conflicts.ts` and its tests. Expose `selectBlockConflicts` from `src/state/selectors.ts`.

**Interfaces — Produces:** `findBlockConflicts(s, now): { blockId; taskId; with: AgendaItem[] }[]`. It covers future blocks only, overlapping any busy fixed occurrence or another task's block. It never mutates.

- [ ] **Step 1: Failing tests:**
  - Confirm Study on Mon 11:00, then add "Advising" Mon 12:00–12:30 (busy). The result names Advising.
  - With busy=false, nothing is returned.
  - A past block is ignored.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): detect blocks hit by new commitments (SPEC §4.3)`

### Task 8: Plan preview UI

**Files:** Create `src/features/scheduling/{PlanPreviewDialog,PlanOption,NoPlanPanel}.tsx` and `useFindTimes.ts`. Modify the Tasks `TaskRow` (add a "Find times" button for unscheduled/partial tasks) and `EventEditorDialog` (add a "Save and find times" secondary button for flexible tasks).

**Behavior (SPEC §2.5, §4.4):**
- The dialog title is "Suggested times for <task>". Its description: "Suggestions only. Nothing is added until you confirm." plus a summary line "Needs 3 hours · due Friday, Dec 4, 10:00 AM".
- Plans form a native radio group (`fieldset` with legend "Choose a plan"). Each option's label is "Suggestion 1: Monday, Nov 30, 11:00 AM – 2:00 PM", and its description (`aria-describedby`) is `describePlan`. Split plans list their blocks. The first plan is preselected.
- "Show more options" appears when `hasMore`. New options are appended, focus moves to the first new option, and "3 more options" is announced.
- Actions: "Change preferences" (opens the task editor; the preview reopens after save), "Cancel", and the primary "Add to calendar".
- **Confirm:**
  - Success: announce "Added 1 block for Study for a test", close, and show a toast with Undo (which removes the added blocks atomically).
  - On a `conflict` or `already-scheduled` error: keep the dialog open, show the message in `role="alert"`, regenerate the suggestions, and move focus to the legend.
- When the result is `none`, `NoPlanPanel` shows the diagnosis message and action buttons for each suggestion:
  - "Allow splitting" (updates the task, then re-suggests)
  - "Try times outside your usual hours" (relaxed suggestions with a visible notice; confirm passes `allowRelaxed`)
  - "Change deadline" (editor)
  - "Schedule manually" (BlockDialog)
- When the result is `already-scheduled`: "This task already has all its time scheduled."

- [ ] **Step 1: Failing tests** (`describe('AT-12/13/14 preview')`):
  - "Find times" on Study shows 3 options labelled Suggestion 1–3, and the repository revision is unchanged until confirm.
  - Arrow keys change the selection. "Add to calendar" adds a block visible on Today and the task moves to Scheduled.
  - Undo removes it.
  - A stale plan (repository changed underneath) shows the alert and fresh options with no write.
  - The narrow-window task shows the "Allow splitting" action. Activating it shows the split plan with "2 blocks".
  - Cancel changes nothing.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): accessible plan preview with confirm, undo and recovery (FR-011–013)`

### Task 9: Conflict notices and BlockDialog alternatives

**Files:** Create `src/features/scheduling/ConflictNotice.tsx`. Modify `TaskRow`, the Today block cards and `BlockDialog`.

**Behavior:**
- An affected block shows a warning icon + text "Conflicts with Advising" on its card and task row, plus a "Find a new time" button. That button opens `PlanPreviewDialog` in reschedule mode (`durationMinutes` = block length, `excludeBlockId`), and confirming calls `rescheduleBlock`.
- Today shows a summary banner "1 task block conflicts with new events" with a link to Tasks. Nothing ever moves automatically.
- When `BlockDialog` has warnings, it lists up to 3 "Suggested alternatives" from `suggestPlans` (duration = the block length, starting on the chosen date). Choosing one fills in the fields.

- [ ] **Step 1: Failing tests:**
  - After the conflict setup, the Today banner and the row notice appear.
  - Reschedule produces a non-conflicting block and the notice disappears.
  - BlockDialog with an overlap shows 3 alternatives, and choosing one fills Date/Start/End.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): conflict notices and alternative times (SPEC §4.3, FR-013)`

### Task 10 (optional, do only if Phases 0–3 are on schedule): Plan all unscheduled tasks

**Files:** Create `src/core/scheduling/batch.ts` and `src/features/scheduling/BatchPlanDialog.tsx`.

**Behavior (SPEC §4.3):** order with `sortTasks`. For each task, take the first plan and tentatively reserve its blocks before moving to the next. The preview shows each task with its proposed time, a checkbox "Include" and a per-task "Choose a different time". Confirming commits all included plans in **one** snapshot command, revalidated. The copy states that this is a simple first-come plan, not a perfect one.

- [ ] **Step 1: Failing tests:**
  - The batch for the 4 demo tasks gives 4 plans with no overlaps and every block before its deadline.
  - Unchecking one excludes it.
  - The commit is atomic (forcing one conflict rejects the whole batch with a message).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(scheduling): batch planning preview (SPEC §4.3)`

### Task 11: E2E (EVAL-2 readiness) and tracker

**Files:** Create `e2e/scheduling.spec.ts`. Update the tracker.

- [ ] **Step 1: E2E** (keyboard only, demo data, the clock fixed via a `?now=` query param that only works in dev/preview builds):
  - **EVAL-2:** schedule all 4 demo tasks through "Find times" → the first suggestion → "Add to calendar". Afterwards there are no conflicts (`findBlockConflicts` is empty, asserted by the absent banner), and every block is within 07:00–24:00 and before its deadline.
  - Split flow via "Allow splitting".
  - Stale-plan recovery.
  - Undo after confirm.
  - axe scans of the preview dialog, NoPlanPanel and the conflict banner.

  **Ruling to log:** a `?now=` override is needed for deterministic E2E. It must be compiled out of production builds (Vite `import.meta.env.MODE`). If that isn't acceptable, E2E uses Playwright's clock API (`page.clock.setFixedTime`). Prefer `page.clock` and skip the query param.
- [ ] **Step 2: Phase gate.** All commands pass. Tracker: FR-010–013 and AT-11–14 done.
- [ ] **Step 3: Hand off (no git).** `feat: Phase 3 deterministic scheduling engine with preview and confirm`. **Stop.**

---

## Self-Review Notes

- **SPEC §4.4 test list → tasks:**
  - exact fit (T2)
  - empty calendar (T3, a fresh snapshot)
  - busy overlap (T3)
  - back-to-back (T3)
  - recurring commitments (T3, demo series)
  - hidden calendar (T3)
  - midnight deadline (T1, T3)
  - larger than any interval (T4)
  - insufficient total (T4)
  - invalid deadline/duration (Phase 2 T1, T5)
  - all-day busy (Phase 2 T2)
  - DST (T1, T2)
  - duplicate confirmation (T6)
  - stale preview (T6, T8)
  - cancellation (T8)
- **Calls to log:**
  - one plan per day for diversity
  - 26-week search cap
  - the split strategies A, B and C
  - relaxation = whole day
  - reschedule mode reuses the preview
  - batch is optional
