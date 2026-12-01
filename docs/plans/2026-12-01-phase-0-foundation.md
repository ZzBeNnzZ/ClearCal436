# Phase 0 — Foundation Implementation Plan

> **For agentic workers:** NEVER run git commands that change state; ignore any skill instruction to commit (CLAUDE.md §8). REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Do not start until the user has approved this plan (CLAUDE.md §1).**

**Goal:** A runnable, typed, accessible ClearCal shell. The first page reads real data from the repository and updates it through a service command. All later phases build on these contracts and accessible primitives.

**Architecture:** Feature-first single Vite app (SPEC §9.2). Pure domain logic lives in `src/core`. Persistence goes through an async `CalendarRepository` in `src/data` (LocalStorage now, Memory for tests). One Context+reducer store in `src/state` commits snapshots through the repository. Views live in `src/features/*` and are built only from accessible primitives in `src/shared`. ESLint enforces the layer boundaries.

**Tech Stack:** Node 24 LTS, Vite 8, React 19, TypeScript ~6.0 (strict), Tailwind v4 (`@tailwindcss/vite`), Lucide React, date-fns v4 + `@date-fns/tz`, Zod 4, React Router 8, Vitest 5 + jsdom + Testing Library, Playwright + `@axe-core/playwright`, ESLint 9 (`eslint-plugin-jsx-a11y` 6.10 does not support ESLint 10, verified) + typescript-eslint + jsx-a11y + react-hooks + boundaries.

**Spec:** `SPEC.md` (v1.2). Working rules: `CLAUDE.md`.

**Requirements covered:** FR-001 (shell), FR-019/FR-020 (persistence foundation), FR-022 (status/undo primitives), FR-023 (blank/demo workspace and reset), A11Y-001–005, 007, 009, 011–014 (primitives). **Tests:** AT-01, initial AT-21, AT-24, AT-25, AT-26, AT-33.

## Global Constraints

- Node `>=24.15` (`.nvmrc` = `24`). TypeScript `~6.0` (typescript-eslint does not yet support 7).
- `tsconfig` strict: `"strict": true`, `"noUncheckedIndexedAccess": true`, `"exactOptionalPropertyTypes": true`. No `any`.
- LocalStorage key: `clearcal.state.v1`. Backup key: `clearcal.backup.v1`. `schemaVersion` = `1`.
- Intervals are half-open `[start, end)`. Timed instants are ISO UTC strings with an IANA zone. All-day spans use `YYYY-MM-DD` with an exclusive end.
- `LocalTime` is `HH:mm`. `"24:00"` is allowed **only** as a `TimeWindow.endTime` and means the next day's 00:00 (SPEC §10.1 "until midnight").
- Fixture zone is `America/Chicago`. The sample week runs Mon 2026-11-30 to Sun 2026-12-06. Tests use a fixed clock of `2026-11-30T12:00:00Z` (06:00 Chicago) unless stated otherwise.
- Default preferences: density `minimal`, highContrast `false`, paletteId `default`, weekStartsOn `0`, focusMode `false`, schedulingWindows = every day 07:00–24:00, all priorities visible, all weeks visible (`visibleWeekKeys: []` = all).
- No component imports `src/data/**` or touches `localStorage`. Only `src/state` and `src/app` may build the repository, via `createRepository`.
- Use native elements first (`button`, `a`, `input`, `select`, `fieldset`, `dialog`). No click handlers on non-interactive elements. No positive `tabindex`.
- Focus ring: `outline: 2px solid var(--focus-ring); outline-offset: 2px` on `:focus-visible`, in every theme.
- Interactive targets are at least 24×24 px (`min-h-6 min-w-6`). Primary actions are at least 44 px tall.
- Category catalog and starting colors come from SPEC §5.1: Class `#2563A9` BookOpen, Homework `#087F5B` FileText, Meetings `#7048B5` Users, Personal `#B45309` User, Exercise `#A16207` Dumbbell, Work `#526078` Briefcase, Other `#6B7280` Calendar.
- Light tokens come from SPEC §5.1: `--surface-page #F6F7FB`, `--surface-card #FFFFFF`, `--text-primary #242437`, `--text-muted #52566A`, `--accent #5B46C5`, `--border #D5D8E1` (decorative only), `--border-control #80859A` (inputs/controls, ≥3:1), `--focus-ring #1748AB`.
- **No git actions by the implementer** (CLAUDE.md §1.2, §8): no `git init`, add, commit, branch or push. Each task ends with a hand-off listing the changed files and a *suggested* Conventional Commit message. The user commits.

## Review Focus

1. **Storage unavailable** (private mode, or `localStorage` access throws `SecurityError`): the app shows a plain-language error with "Continue without saving" (Memory fallback). It never shows a blank screen. *Pinned in Task 4 and Task 9.*
2. **Corrupt saved data** (unparseable JSON or schema-invalid): load reports `CorruptSnapshotError`. The raw string is never overwritten automatically. The user sees "Download the damaged data" and "Start over" (with confirmation). *Pinned in Task 4 and Task 9.*
3. **Second tab wrote first** (stale `expectedRevision`): commit rejects with `RevisionConflictError`. The UI keeps the previous state and offers "Reload latest". *Pinned in Task 4 and Task 6.*
4. **Dialog trigger removed while open** (e.g. the item was deleted): on close, focus falls back to the page `<h1>` instead of `<body>`. *Pinned in Task 7.*
5. **Undo toast timing**: the toast stays at least 10 s, pauses while hovered or focused, never takes focus automatically, and Undo is reachable by keyboard (F6 not required; it's in Tab order at the end of `main`). *Pinned in Task 8.*

---

## File Structure

```text
.nvmrc  .gitignore  .env.example  package.json  tsconfig*.json  vite.config.ts
eslint.config.js  playwright.config.ts  index.html  README.md
docs/decisions.md  docs/requirements-tracker.md  docs/accessibility-checks.md
src/main.tsx
src/app/App.tsx  src/app/router.tsx  src/app/AppShell.tsx  src/app/NavMenu.tsx
src/core/model/types.ts         # SPEC §6 types (v1.2)
src/core/model/schemas.ts       # Zod schemas + parseSnapshot + reference validation
src/core/model/defaults.ts      # createEmptySnapshot, DEFAULT_PREFERENCES, DEFAULT_CATEGORIES
src/core/model/ids.ts           # newId()
src/core/time/dates.ts          # zone-aware conversions
src/core/time/intervals.ts      # half-open interval math
src/core/services/preferences.ts# setDensity, setWeekStartsOn (pure snapshot commands)
src/core/services/result.ts     # Result<T,E>
src/data/repository/CalendarRepository.ts  errors.ts  MemoryRepository.ts
src/data/repository/LocalStorageRepository.ts  migrations.ts  createRepository.ts
src/data/repository/__tests__/repositoryContract.ts  (+ per-adapter test files)
src/data/fixtures/demoSchedule.ts
src/state/AppStore.tsx  src/state/reducer.ts  src/state/selectors.ts
src/shared/styles/tokens.css  src/shared/styles/index.css
src/shared/a11y/contrast.ts  src/shared/a11y/focus.ts
src/shared/ui/{Button,Dialog,ConfirmDialog,Field,SegmentedControl,SkipLink,VisuallyHidden,Announcer,Toast}.tsx
src/features/workspace/   # WelcomeChoice, StorageErrorScreen, ResetWorkspace (index.ts)
src/features/today/       # TodayPage (Phase 0: calendars list + density control)
src/features/settings/    # SettingsPage (Phase 0: reset workspace, week start)
src/features/{calendar-views,tasks,focus-mode}/  # route pages with honest "Coming in Phase N" empty state
src/test/setup.ts  src/test/render.tsx  src/test/keyboard.ts
e2e/shell.spec.ts  e2e/a11y.spec.ts
```

---

### Task 1: Toolchain scaffold, quality gates, docs skeleton

**Files:**
- Create: `.nvmrc`, `.gitignore`, `.env.example`, `package.json`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `vite.config.ts`, `eslint.config.js`, `index.html`, `src/main.tsx`, `src/app/App.tsx`, `src/shared/styles/index.css`, `src/test/setup.ts`, `README.md`, `docs/decisions.md`, `docs/requirements-tracker.md`, `docs/accessibility-checks.md`
- Test: `src/app/__tests__/App.smoke.test.tsx`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `preview`, `typecheck` (`tsc -b --noEmit`), `lint` (`eslint .`), `test` (`vitest run`), `test:watch`, `test:e2e` (`playwright test`). A Vitest jsdom environment with `@testing-library/jest-dom/vitest` loaded in `src/test/setup.ts`.

- [ ] **Step 1:** Do **not** run `git init` (the user handles git, CLAUDE.md §8). Write `.nvmrc` (`24`) and run `nvm use`. Scaffold with `npm create vite@latest . -- --template react-ts` in the repo root, keeping `CLAUDE.md`, `SPEC.md` and `docs/`. Install the packages listed in SPEC §9.1, with `typescript@~6.0`, `eslint@^9` and `@eslint/js@^9`. Both installs were verified to resolve and run on Node 24.16 on 2026-12-01. Set `engines.node` to `>=24.15`.
- [ ] **Step 2:** Configure `vite.config.ts` with the `react()` and `tailwindcss()` plugins and a `test` block (`environment: 'jsdom'`, `setupFiles: ['src/test/setup.ts']`, `include: ['src/**/*.test.{ts,tsx}']`). `index.css` = `@import "tailwindcss";` plus `@import "./tokens.css";` (tokens added in Task 7). Set the `<html lang="en">` and `<title>ClearCal</title>`.
- [ ] **Step 3:** Configure `eslint.config.js`: typescript-eslint `strictTypeChecked`, `jsx-a11y` `strict`, `react-hooks` recommended, and `boundaries` elements `app, core, data, state, features, shared, test`, using **v7 syntax**: rule `boundaries/dependencies` with `default: 'disallow'` and `policies: [{ from: { element: { type } }, allow: [{ to: { element: { type } } }] }]` encoding the allow-table from SPEC §9.2 (the legacy `element-types`/`rules` syntax is deprecated and failed to report violations in verification). Features may import another feature only through its `index.ts` (boundaries `entry-point` policy). Add `no-restricted-globals` for `localStorage`/`sessionStorage` everywhere except `src/data/repository/LocalStorageRepository.ts`.
- [ ] **Step 4: Write the failing smoke test.** `App.smoke.test.tsx`: `render(<App />)` and expect `getByRole('heading', { level: 1, name: /clearcal/i })`.
- [ ] **Step 5:** Run `npm test`. Expected: FAIL, because the heading is missing.
- [ ] **Step 6:** Make `App` render `<h1>ClearCal</h1>`. This is temporary until Task 9.
- [ ] **Step 7: Verify the quality gates.** Run `npm run typecheck && npm run lint && npm test && npm run build`. Expected: all pass. Then prove the boundaries rule works: temporarily add `src/core/bad.ts` with `import React from 'react'`, run `npm run lint`, and expect a boundaries error. Delete the file.
- [ ] **Step 8:** Write the docs skeletons:
  - `decisions.md`: ADR-001…ADR-010 copied from SPEC §0 v1.2 rows, §14.4, and §9.1 toolchain floors (date, decision, why).
  - `requirements-tracker.md`: a table of every FR, A11Y and AT ID with columns Status (`not started`), Phase, Tests, Notes.
  - `accessibility-checks.md`: a per-phase manual checklist (keyboard-only pass, NVDA/VoiceOver pass, 200%/400% zoom, 320 px width, reduced motion, high contrast once it exists).
  - `.env.example`: `VITE_GOOGLE_CLIENT_ID=`.
  - `.gitignore`: add `.env.local`, `playwright-report/`, `test-results/`.
- [ ] **Step 9: Hand off (no git).** List the files changed in this task and suggest the commit message `chore: scaffold Vite React TS app with strict quality gates (FR-001)`. The user commits.

### Task 2: Domain model and runtime validation

**Files:**
- Create: `src/core/model/{types,schemas,defaults,ids}.ts`, `src/core/services/result.ts`
- Test: `src/core/model/__tests__/schemas.test.ts`

**Interfaces:**
- Produces:
  - `types.ts`: every SPEC §6 type **exactly as written in v1.2** (no `categoryColors`, no `TaskBlock.completedAt`, with `weekStartsOn` and `focusRestore`).
  - `type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }`, plus `ok(v)` and `err(e)`.
  - `newId(): Id`, using `crypto.randomUUID()`.
  - `DEFAULT_PREFERENCES(timeZone: string): Preferences`
  - `DEFAULT_CATEGORIES: readonly Category[]`, with stable ids `cat-class`, `cat-homework`, `cat-meetings`, `cat-personal`, `cat-exercise`, `cat-work`, `cat-other` and the colors and icons from Global Constraints.
  - `createEmptySnapshot(timeZone: string): AppSnapshot`: schemaVersion 1, revision 0, default categories, **no** calendars or items, and `visibleCalendarIds: []`.
  - `appSnapshotSchema` (Zod).
  - `type ValidationIssue = { path: string; message: string }`
  - `parseSnapshot(input: unknown): Result<AppSnapshot, ValidationIssue[]>`, which runs the schema and then the reference checks.

- [ ] **Step 1: Write the failing tests** (`describe('AT-21 snapshot validation')`):
  - `createEmptySnapshot('America/Chicago')` passes `parseSnapshot`, and `value.preferences.schedulingWindows` equals `[{ daysOfWeek: [0,1,2,3,4,5,6], startTime: '07:00', endTime: '24:00' }]`.
  - A timed FixedEvent with `end <= start` fails, with an issue path containing `span`.
  - A TaskBlock with `end === start` fails (positive duration required).
  - A FlexibleTask with `durationMinutes: 0` fails. A FixedEvent whose `calendarId` is not in `calendars` fails with path `fixedEvents.0.calendarId`.
  - A TaskBlock whose `taskId` is unknown fails.
  - `startTime: '24:00'` fails, `endTime: '24:00'` passes, and `'7:00'` fails.
  - An AllDaySpan with `endDateExclusive <= startDate` fails.
  - `schemaVersion: 2` fails with the message `Unsupported schema version 2`.
  - `parseSnapshot('not an object')` returns `ok: false` and does not throw.
- [ ] **Step 2:** Run `npx vitest run src/core/model`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `types.ts`, `ids.ts`, `defaults.ts`, `result.ts`, and `schemas.ts` (Zod 4: `z.iso.datetime()` for instants, regex `^\d{4}-\d{2}-\d{2}$` for LocalDate, `^([01]\d|2[0-3]):[0-5]\d$` for LocalTime with a separate end-time schema that also allows `24:00`). Do the reference checks (calendarId, categoryId, taskId, recurrence exception eventId) in `parseSnapshot` after the schema succeeds.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off (no git).** List the files changed in this task and suggest the commit message `feat(core): domain types and runtime snapshot validation (FR-020, AT-21)`. The user commits.

### Task 3: Time and interval helpers

**Files:**
- Create: `src/core/time/dates.ts`, `src/core/time/intervals.ts`
- Test: `src/core/time/__tests__/dates.test.ts`, `intervals.test.ts`

**Interfaces:**
- Produces:
  - `instantFromLocal(date: LocalDate, time: LocalTime | '24:00', timeZone: string): ISOInstant`. `'24:00'` resolves to the next day's 00:00. A nonexistent DST local time shifts forward by the gap length (Temporal `compatible` disambiguation, same as `@date-fns/tz` and native `Date`): 02:30 on spring-forward day becomes 03:30.
  - `localDateOf(instant: ISOInstant, timeZone: string): LocalDate`
  - `localTimeOf(instant: ISOInstant, timeZone: string): LocalTime`
  - `addDaysToLocalDate(date: LocalDate, days: number): LocalDate`
  - `weekdayOf(date: LocalDate): number` (0 = Sunday)
  - `startOfWeek(date: LocalDate, weekStartsOn: WeekStart): LocalDate`
  - `type Interval = { start: number; end: number }` (epoch ms, half-open)
  - `overlaps(a: Interval, b: Interval): boolean`, `mergeIntervals(list: Interval[]): Interval[]`, `subtractIntervals(from: Interval[], remove: Interval[]): Interval[]`, `durationMinutes(i: Interval): number`

- [ ] **Step 1: Write the failing tests:**
  - `instantFromLocal('2026-11-30','08:00','America/Chicago')` returns `'2026-11-30T14:00:00.000Z'`.
  - `instantFromLocal('2026-12-06','24:00','America/Chicago')` returns `'2026-12-07T06:00:00.000Z'`.
  - DST spring-forward: `instantFromLocal('2026-03-08','02:30','America/Chicago')` returns `'2026-03-08T08:30:00.000Z'` (03:30 CDT, verified against `@date-fns/tz` 1.5).
  - DST fall-back: `localTimeOf('2026-11-01T06:30:00.000Z','America/Chicago')` returns `'01:30'` (first occurrence, CDT).
  - `startOfWeek('2026-12-02', 0)` returns `'2026-11-29'`, and `startOfWeek('2026-12-02', 1)` returns `'2026-11-30'`.
  - `addDaysToLocalDate('2026-12-31', 1)` returns `'2027-01-01'`.
  - Intervals:
    - back-to-back `[0,10)` and `[10,20)` do **not** overlap
    - `mergeIntervals([[5,10],[0,6],[20,30]])` returns `[[0,10],[20,30]]`
    - `subtractIntervals([[0,100]], [[10,20],[50,60]])` returns `[[0,10],[20,50],[60,100]]`
    - subtracting the full range returns `[]`
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement with `TZDate` from `@date-fns/tz` and date-fns v4 functions. LocalDate arithmetic is done on UTC-noon dates to avoid zone drift.
- [ ] **Step 4:** Run the tests with `TZ=UTC` and with `TZ=Asia/Tokyo` (`TZ=Asia/Tokyo npx vitest run src/core/time`). Expected: PASS both times, which proves no host-zone leakage.
- [ ] **Step 5: Hand off (no git).** List the files changed in this task and suggest the commit message `feat(core): zone-aware date and half-open interval helpers (SPEC §4.2)`. The user commits.

### Task 4: Repository contract and adapters

**Files:**
- Create: `src/data/repository/{CalendarRepository,errors,MemoryRepository,LocalStorageRepository,migrations,createRepository}.ts`
- Test: `src/data/repository/__tests__/repositoryContract.ts` (shared suite), `MemoryRepository.test.ts`, `LocalStorageRepository.test.ts`

**Interfaces:**
- Consumes: `AppSnapshot`, `parseSnapshot`, `createEmptySnapshot` (Task 2); `buildDemoSnapshot` (Task 5). Implement Task 5 first, or stub `reset('demo')` until Task 5 lands.
- Produces:
  - `interface CalendarRepository`: exactly as in SPEC §8.1 (`load`, `commit`, `exportBackup`, `importBackup`, `reset`), plus `subscribe(listener: () => void): () => void` for external changes (LocalStorage `storage` events; a no-op in Memory).
  - Errors extend `RepositoryError` (with a `code`): `RevisionConflictError` (`'conflict'`), `CorruptSnapshotError` (`'corrupt'`, carries `raw: string` and `issues`), `StorageUnavailableError` (`'unavailable'`), `QuotaExceededError` (`'quota'`).
  - `migrate(raw: unknown): Result<unknown, ValidationIssue[]>`: a version registry, currently identity for v1. Unknown or future versions return an error.
  - `type RepositoryConfig = { kind: 'local' } | { kind: 'memory'; initial?: AppSnapshot }`
  - `createRepository(config: RepositoryConfig, deps: { timeZone: string; now: () => Date; storage?: Storage }): CalendarRepository`
  - `commit` sets `revision = expectedRevision + 1` and returns the stored snapshot.

- [ ] **Step 1: Write the shared contract suite** `runRepositoryContract(name, makeRepo)` (`describe('AT-21 repository contract: <name>')`):
  - A fresh repo `load()` resolves `null`.
  - `reset('empty')` returns revision 0 with no calendars. `load()` then equals it.
  - `commit(next, 0)` returns revision 1, and `load().revision === 1`.
  - `commit(x, 0)` again rejects `RevisionConflictError`, and `load().revision` is still 1.
  - The `exportBackup()` → `reset('empty')` → `importBackup(backup)` round trip equals the original snapshot.
  - `importBackup('{bad')` rejects `CorruptSnapshotError` and `load()` is unchanged.
  - `importBackup` with an unknown `calendarId` reference rejects `CorruptSnapshotError`.
  - `reset('demo')` twice gives deep-equal snapshots.
- [ ] **Step 2:** Write the LocalStorage-only tests, using an injected fake `Storage`:
  - The key `clearcal.state.v1` holding `'{not json'` makes `load()` reject `CorruptSnapshotError` with `raw === '{not json'`, and the stored string is unchanged.
  - When `setItem` throws `DOMException('...', 'QuotaExceededError')`, `commit` rejects `QuotaExceededError` and `load()` returns the previous snapshot.
  - When accessing storage throws `SecurityError`, `load()` rejects `StorageUnavailableError`.
  - Simulate another tab writing revision 5 directly to storage. `commit(x, 1)` rejects `RevisionConflictError`, because it re-reads before writing.
  - Dispatching a `storage` event for the key calls the `subscribe` listener once.
- [ ] **Step 3:** Run `npx vitest run src/data`. Expected: FAIL.
- [ ] **Step 4:** Implement. LocalStorage `commit` order: read the current raw → parse → compare revision → write the new JSON in a single `setItem`. `exportBackup` returns pretty JSON of the current snapshot. Memory stores a `structuredClone`.
- [ ] **Step 5:** Run the tests. Expected: PASS for both adapters.
- [ ] **Step 6: Hand off (no git).** List the files changed in this task and suggest the commit message `feat(data): async repository contract with Memory and LocalStorage adapters (FR-020, AT-21)`. The user commits.

### Task 5: Demo and blank workspace fixtures

**Files:**
- Create: `src/data/fixtures/demoSchedule.ts`
- Test: `src/data/fixtures/__tests__/demoSchedule.test.ts`

**Interfaces:**
- Consumes: `createEmptySnapshot`, `instantFromLocal`, `parseSnapshot`.
- Produces: `buildDemoSnapshot(): AppSnapshot`. It is deterministic: fixed ids (`demo-cal-class`, `demo-evt-class12`, `demo-task-study`, …) and a fixed `createdAt`/`updatedAt` of `2026-11-30T06:00:00.000Z`. The zone is always `America/Chicago`.

Content (SPEC §10.1):
- One calendar per category Class, Homework, Meetings, Personal, Exercise, Work.
- Weekly recurring fixed events, first occurrence in the week of 2026-11-30, **no end date** (builder's call, logged as an ADR: participants may run the study after that week and navigate to it):
  - "Class 1, 2": weekdays [1,3,5], 08:00–11:00
  - "Class 3, 4": [2,4], 10:30–12:00
  - "Club Meeting": [1], 18:00–20:00
  - "Job": [1,2,3,4,5], 20:00–21:30
- Flexible tasks, all `priority: 'unlisted'` (no hidden study variable), `allowSplit: false`, `earliestStart` = `2026-11-30T06:00:00.000Z`:
  - "Study for a test": 180 min, due 2026-12-04 10:00
  - "Gym": 180 min, due 2026-12-06 20:00
  - "Grocery Shopping": 60 min, due 2026-12-01 17:00
  - "Assignment": 120 min, due 2026-12-02 23:59
- No task blocks. Preferences are the defaults for `America/Chicago`, with all demo calendars visible.

- [ ] **Step 1: Write the failing tests** (`describe('AT-24 demo workspace')`):
  - `parseSnapshot(buildDemoSnapshot()).ok === true`
  - 4 fixed events, each with `recurrence.frequency === 'weekly'` and the weekdays above
  - Class 1,2 `span.start === '2026-11-30T14:00:00.000Z'` and `span.end === '2026-11-30T17:00:00.000Z'`
  - 4 flexible tasks with the durations and deadlines above (Study deadline `'2026-12-04T16:00:00.000Z'`, Assignment `'2026-12-03T05:59:00.000Z'`)
  - `taskBlocks.length === 0`
  - two calls are deep-equal
  - `createEmptySnapshot` has 0 fixed events and 0 tasks
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement `buildDemoSnapshot`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off (no git).** List the files changed in this task and suggest the commit message `feat(data): deterministic fictional demo workspace (FR-023, AT-24)`. The user commits.

### Task 6: App store and first service commands

**Files:**
- Create: `src/core/services/preferences.ts`, `src/state/{AppStore.tsx,reducer.ts,selectors.ts}`
- Test: `src/core/services/__tests__/preferences.test.ts`, `src/state/__tests__/AppStore.test.tsx`

**Interfaces:**
- Consumes: `CalendarRepository` and its errors (Task 4).
- Produces:
  - `type SnapshotCommand = (s: AppSnapshot) => Result<AppSnapshot, ValidationIssue[]>`
  - Pure commands: `setDensity(d: Density): SnapshotCommand` and `setWeekStartsOn(w: WeekStart): SnapshotCommand`. They return a new snapshot and do not change the revision.
  - `type StoreStatus = 'loading' | 'needs-setup' | 'ready' | 'error'`
  - `type StoreState = { status: StoreStatus; snapshot: AppSnapshot | null; error: RepositoryError | null; pending: boolean }`
  - `<AppStoreProvider repository={CalendarRepository}>`
  - `useAppSnapshot(): AppSnapshot` (throws outside `ready`) and `useStoreStatus(): Pick<StoreState,'status'|'error'|'pending'>`
  - `useCommands(): { run(cmd: SnapshotCommand): Promise<Result<AppSnapshot, RepositoryError | ValidationIssue[]>>; startWorkspace(seed: 'empty'|'demo'): Promise<void>; reload(): Promise<void>; undo: { available: boolean; apply(): Promise<void> } }`
  - `run` validates the next snapshot with `parseSnapshot`, then `commit(next, current.revision)`. On success it keeps the previous snapshot as the single-level `undo` target. On failure the state is unchanged and the error is returned.
  - Selectors: `selectCalendars(s)`, `selectCategoryById(s, id)`, `selectPreferences(s)`.

- [ ] **Step 1: Write the failing tests:**
  - `setDensity('detailed')(empty)` returns `value.preferences.density === 'detailed'`, and the input object is not mutated.
  - Provider with a Memory repo returning `null` → status `needs-setup`. After `startWorkspace('demo')` → `ready` with 6 calendars.
  - `run(setDensity('balanced'))` → snapshot revision +1 and the repository `load()` agrees.
  - With a repo whose `commit` rejects `RevisionConflictError`: `run` returns `ok: false`, the snapshot is unchanged, and `status` stays `ready` (Review Focus 3).
  - After `run`, `undo.apply()` restores the previous density through a commit (revision +2 total).
  - A repo whose `load` rejects `CorruptSnapshotError` → status `error` with `error.code === 'corrupt'`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement the reducer (actions `loaded`, `needsSetup`, `committed`, `failed`, `pending`) and the provider. Commands go through `run` only.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off (no git).** List the files changed in this task and suggest the commit message `feat(state): canonical store committing through repository with single-level undo (FR-019, FR-020, FR-022)`. The user commits.

### Task 7: Theme tokens, contrast utilities, Dialog and ConfirmDialog

**Files:**
- Create: `src/shared/styles/tokens.css`, `src/shared/a11y/contrast.ts`, `src/shared/a11y/focus.ts`, `src/shared/ui/Dialog.tsx`, `src/shared/ui/ConfirmDialog.tsx`, `src/shared/ui/Button.tsx`, `src/shared/ui/VisuallyHidden.tsx`
- Test: `src/shared/a11y/__tests__/contrast.test.ts`, `src/shared/ui/__tests__/Dialog.test.tsx`, `ConfirmDialog.test.tsx`

**Interfaces:**
- Produces:
  - `parseColor(input: string): { r: number; g: number; b: number } | null` (accepts `#RGB`, `#RRGGBB`, `rgb(r, g, b)`)
  - `contrastRatio(a: string, b: string): number`
  - `readableTextColor(bg: string): '#000000' | '#FFFFFF'` (picks the higher ratio)
  - `focusFallback(): void` (focuses `main h1`, after giving it `tabindex=-1` if needed)
  - `<Button variant="primary"|"secondary"|"danger" ...nativeProps>` (min height 44 px for primary)
  - `<Dialog open onClose title description? initialFocusRef? children>`: native `<dialog>` with `showModal()`, `aria-labelledby` pointing to its `<h2>`, Escape → `onClose`, a visible "Close" button with an accessible name, and focus restored to the opener on close (or `focusFallback()` if the opener is gone)
  - `<ConfirmDialog open title message confirmLabel cancelLabel="Cancel" destructive? onConfirm onCancel>`, where initial focus is **Cancel**
  - Font: install `@fontsource-variable/atkinson-hyperlegible-next` and import it in `index.css`. Set `--font-sans: 'Atkinson Hyperlegible Next Variable', system-ui, sans-serif` and apply `font-variant-numeric: tabular-nums` on time elements. `tokens.css`: `:root` light tokens from Global Constraints, plus `--danger`, `--success`, `--surface-muted`. A `[data-theme="high-contrast"]` block is a stub that gets filled in Phase 4. `@media (prefers-reduced-motion: reduce)` disables transitions. There is a global `:focus-visible` ring.

- [ ] **Step 1: Write the failing tests:**
  - `contrastRatio('#FFFFFF','#000000')` is ≈21 (`toBeCloseTo(21, 1)`)
  - **every** light token text pair meets the target: `contrastRatio(textPrimary, surfacePage) >= 4.5`, `textMuted` on `surfaceCard` ≥4.5, white on `accent` ≥4.5, `focusRing` on `surfacePage` ≥3, `borderControl` on both `surfaceCard` and `surfacePage` ≥3, and white text on every default category color ≥4.5 (token values imported from a TS mirror `tokens.ts` so tests and CSS share them)
  - `parseColor('rgb(8, 127, 91)')` returns `{r:8,g:127,b:91}`, and `parseColor('#GGG')` returns `null`
  - `readableTextColor('#087F5B')` returns `'#FFFFFF'`
  - Dialog (`describe('AT-26 dialog focus')`):
    - opening moves focus inside the dialog
    - `userEvent.keyboard('{Escape}')` calls `onClose`
    - after close, the opener button has focus
    - when the opener is unmounted while open, closing focuses the page `h1` (Review Focus 4)
    - `getByRole('dialog', { name: 'Title' })` is found
  - ConfirmDialog: initial focus is on Cancel, Enter on Cancel calls `onCancel` and not `onConfirm`, and Tab cycles only between Close/Cancel/Confirm
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement. jsdom lacks `HTMLDialogElement.showModal`, so `src/test/setup.ts` adds a minimal polyfill (sets `open`, dispatches `close`). Tab cycling is enforced in the component with a keydown handler on the first and last focusable elements. Don't rely on native behavior, which lets focus escape to browser chrome.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off (no git).** List the files changed in this task and suggest the commit message `feat(shared): accessible tokens, contrast utils, Dialog and ConfirmDialog (A11Y-002, A11Y-004, AT-26)`. The user commits.

### Task 8: Field, SegmentedControl, SkipLink, Announcer and Toast

**Files:**
- Create: `src/shared/ui/{Field,SegmentedControl,SkipLink,Announcer,Toast}.tsx`, `src/test/keyboard.ts`, `src/test/render.tsx`
- Test: `src/shared/ui/__tests__/{Field,SegmentedControl,SkipLink,Announcer,Toast}.test.tsx`

**Interfaces:**
- Produces:
  - `<Field label hint? error? required? children: (props: { id; 'aria-describedby'; 'aria-invalid'; required }) => ReactNode>`. Required fields are marked by the text "(required)", not just `*`.
  - `<SegmentedControl<T extends string> legend options={{ value: T; label: string; icon?: LucideIcon }[]} value onChange>`. It renders a `fieldset`/`legend` with native radio inputs styled as segments. Arrow keys come from the native radio behavior.
  - `<SkipLink targetId="main-content" />` with the text "Skip to main content". It's visually hidden until focused.
  - `<AnnouncerProvider>` with two visually hidden live regions (`role="status"` polite and `role="alert"` assertive), and `useAnnounce(): (message: string, politeness?: 'polite' | 'assertive') => void`. Re-announcing the same text still triggers (clear, then set on the next tick).
  - `<ToastProvider>` and `useToast(): (t: { message: string; actionLabel?: string; onAction?: () => void; durationMs?: number }) => void`. The default `durationMs` is 10000. The timer pauses on `mouseenter`/`focusin`. The toast never moves focus. Its message is also sent to `useAnnounce` (polite). It is rendered in a region placed after `main` so it never overlaps the focused element (bottom-inline, with `main` padding reserved).
  - `test/render.tsx`: `renderWithProviders(ui, { repository?, route? })`
  - `test/keyboard.ts`: `tabTo(user, name: RegExp)`, which Tabs until the active element's accessible name matches, with a 50-press cap that throws.

- [ ] **Step 1: Write the failing tests:**
  - Field with an `error` gets an `aria-invalid="true"` input whose `toHaveAccessibleDescription` includes the error text. The label is associated (`getByLabelText`).
  - SegmentedControl (`describe('AT-25 keyboard')`):
    - `getByRole('radiogroup')` or the group is named by the legend
    - ArrowRight from "Minimal" selects "Balanced" and calls `onChange('balanced')`
    - only the checked radio is in the Tab order
  - SkipLink: it is the first Tab stop, and activating it moves focus to `#main-content`.
  - Announcer: `announce('Saved')` puts the text in the `status` region, and `'assertive'` puts it in the `alert` region.
  - Toast (Review Focus 5), with fake timers:
    - showing a toast does not change `document.activeElement`
    - the Undo button is reachable via `tabTo(/undo/i)` and calls `onAction`
    - the toast still exists after 9 s and is gone after 10 s
    - while it has focus, advancing 20 s keeps it visible
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off (no git).** List the files changed in this task and suggest the commit message `feat(shared): accessible Field, SegmentedControl, SkipLink, live announcer and undo toast (A11Y-001, A11Y-005, A11Y-012, FR-022)`. The user commits.

### Task 9: App shell, routing, workspace setup and first live data

**Files:**
- Create: `src/app/{App,router,AppShell,NavMenu}.tsx`, `src/features/workspace/{index.ts,WelcomeChoice.tsx,StorageErrorScreen.tsx,ResetWorkspace.tsx}`, `src/features/today/{index.ts,TodayPage.tsx}`, `src/features/settings/{index.ts,SettingsPage.tsx}`, `src/features/{calendar-views,tasks,focus-mode}/{index.ts,*Page.tsx}`
- Modify: `src/main.tsx` (builds `createRepository({ kind: 'local' }, …)`; on `StorageUnavailableError`, the user can choose a Memory fallback)
- Test: `src/app/__tests__/AppShell.test.tsx`, `src/features/workspace/__tests__/*.test.tsx`, `src/features/today/__tests__/TodayPage.test.tsx`

**Interfaces:**
- Consumes: the store (Task 6) and the primitives (Tasks 7–8).
- Produces:
  - Routes: `/` → redirect `/today`, plus `/today`, `/calendar`, `/tasks`, `/focus`, `/settings`. Unknown routes go to a NotFound page with a link to Today.
  - `AppShell` layout: `header` (brand link "ClearCal" → `/today`; an "Add event" button that is disabled with the visible hint "Available in Phase 1"; the persistent "Accessibility" settings link in the header's same right-hand slot on every page per A11Y-014), `nav` labelled "Main" (Today, Calendar, Tasks, Focus Mode, Settings; `aria-current="page"` on the active one), `main#main-content` (`tabindex=-1`) with exactly one `h1` per page, and an optional `aside` slot.
  - Below 768 px, the nav collapses behind a "Menu" button (`aria-expanded`, `aria-controls`). Escape closes it and returns focus to the Menu button, and choosing a link closes it.
  - On route change, focus moves to the page `h1` and `document.title` becomes `"<Page> · ClearCal"`.
  - The `features/workspace` index exports `WelcomeChoice`, `StorageErrorScreen` and `ResetWorkspace`:
    - **WelcomeChoice** appears when the store status is `needs-setup`: an `h1` "Welcome to ClearCal" and two buttons, "Start with an empty calendar" and "Load the sample week".
    - **StorageErrorScreen** appears when the status is `error`, with plain-language text per error code. For `corrupt`: "Download the damaged data" (saves `raw`) and "Start over" (ConfirmDialog → `startWorkspace('empty')`). For `unavailable`: "Continue without saving" (Memory repository) and "Try again".
    - **ResetWorkspace** lives on the Settings page: "Reset to sample week" and "Reset to empty", each going through ConfirmDialog. On success it announces "Workspace reset".
  - TodayPage (Phase 0 scope, real data): `h1` "Today", a SegmentedControl "Information density" bound to `preferences.density` via `run(setDensity(...))`, and a list of calendars, each with its Lucide icon (`aria-hidden`) + name + color swatch. An empty state reads "No calendars yet." Calendar, Tasks and Focus pages show `h1` plus "This view is being built (Phase N)" as an honest placeholder tracked in requirements-tracker.
  - SettingsPage: `h1` "Settings", a "Week starts on" SegmentedControl (Sunday/Monday) bound to `setWeekStartsOn`, and ResetWorkspace.

- [ ] **Step 1: Write the failing tests:**
  - `describe('AT-01 shell navigation')`: with the demo workspace, navigating via each nav link renders the matching `h1`, the active link has `aria-current="page"`, and after visiting all pages and returning to Today, density and calendars are unchanged and the repository revision is unchanged.
  - Landmarks: exactly one `banner`, one `navigation` named "Main", one `main`. The first Tab stop is "Skip to main content".
  - Route change focuses the new `h1`.
  - `describe('AT-24 workspace setup')`: an empty repo shows WelcomeChoice. "Load the sample week" leads to Today listing 6 calendars. Settings → "Reset to empty" → Confirm leads to Today showing "No calendars yet." Cancel on the confirm changes nothing (revision unchanged).
  - `describe('AT-21 persistence')`: change density to Detailed, unmount, re-render with the same LocalStorage-backed repo (fake Storage), and Detailed is still selected.
  - Review Focus 1–2: a corrupt repo shows "Download the damaged data" and does not call `commit`. An unavailable repo shows "Continue without saving", which leads to WelcomeChoice backed by Memory.
  - Mobile nav: with the viewport mocked narrow (`matchMedia` mock), the Menu button has `aria-expanded=false`, then `true` after clicking. Escape closes it and focus returns to Menu.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement with React Router `createBrowserRouter`. Add `vercel.json` with the SPA rewrite (`{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }`).
- [ ] **Step 4:** Run all the unit tests, then `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Hand off (no git).** List the files changed in this task and suggest the commit message `feat(app): accessible shell, routing, workspace setup and live density preference (FR-001, FR-019, FR-023, AT-01, AT-24)`. The user commits.

### Task 10: End-to-end keyboard and axe checks, phase verification

**Files:**
- Create: `playwright.config.ts`, `e2e/shell.spec.ts`, `e2e/a11y.spec.ts`
- Modify: `docs/requirements-tracker.md`, `docs/accessibility-checks.md`

**Interfaces:**
- Consumes: the running app (`npm run build && npm run preview`, `webServer` on port 4173). Each test starts with `localStorage` cleared.
- **Prerequisite (user action):** `npx playwright install --with-deps chromium`, which needs sudo.

- [ ] **Step 1: Write the E2E tests:**
  - `shell.spec.ts` (`AT-01`, `AT-25` keyboard-only, no `click()` anywhere in this file):
    - Tab to "Load the sample week" and press Enter.
    - Tab through the nav to each destination, verifying each `h1`.
    - Change density with the arrow keys.
    - Reload and verify the density persisted.
    - Open Settings → Reset to empty via Enter, then Escape the confirm dialog and verify nothing changed.
    - Repeat the reset and confirm it.
    - Verify focus is never on `body` after any navigation.
  - The same flow runs at a 375×812 viewport using the Menu button.
  - `a11y.spec.ts` (`AT-26`, `AT-33` partial):
    - `AxeBuilder` with tags `wcag2a, wcag2aa, wcag21aa, wcag22aa` reports zero violations on Welcome, Today, Calendar, Tasks, Focus, Settings, and the open ConfirmDialog.
    - Every `button, a, input` on Today at 375 px has a bounding box of at least 24×24.
- [ ] **Step 2:** Run `npm run test:e2e`. Expected: PASS. If anything fails, fix the app, not the test, unless the test is wrong, and say which.
- [ ] **Step 3: Phase gate.** Run `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`. Expected: all pass. Paste the summary output into the phase report.
- [ ] **Step 4:** Update the tracker:
  - AT-01: done.
  - AT-21: partial (export/import UI is Phase 6, migration from an old schema is pending until v2 exists).
  - AT-24: done.
  - AT-25 and AT-26: partial (shell only).
  - AT-33: partial.

  In `accessibility-checks.md`, record the manual Phase 0 checks the user or team performs: keyboard-only, NVDA or VoiceOver, 200%/400% zoom, 320 px, reduced motion. Leave results blank until they're actually done.
- [ ] **Step 5: Hand off (no git).** List the files changed in this task and suggest the commit message `test(e2e): keyboard-only shell flow and axe scans (AT-01, AT-25, AT-26, AT-33)`. The user commits.
- [ ] **Step 6:** Report to the user and **stop**. The Phase 1 plan requires new approval.

---

## Self-Review Notes

- **Spec coverage for Phase 0 (SPEC §12 row 0):**
  - scaffold, Tailwind, icons, tests, lint: Task 1
  - domain models: Task 2
  - date helper: Task 3
  - repository interface, Memory, LocalStorage, migration: Task 4
  - fixtures: Task 5
  - store and service command: Task 6
  - accessibility primitives: Tasks 7–8
  - shell: Task 9
  - axe and keyboard: Task 10
- **Deferred on purpose:**
  - Search, export/import backup UI, and the palette and high contrast themes are Phase 4/6.
  - The Add Event dialog is Phase 1. Its button is disabled with a visible reason in Phase 0, logged in the tracker so it isn't mistaken for a release placeholder.
  - Migration tests from an old schema wait until v2 exists. The registry and future-version rejection are tested now.
- **Builder's calls to log as ADRs:**
  - demo recurrences have no end date
  - `"24:00"` is allowed only as a window end
  - single-level undo
  - `subscribe()` is added to the repository contract
  - Tab-cycling is enforced in Dialog
  - the Accessibility link is placed in the header
