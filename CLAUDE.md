# CLAUDE.md — ClearCal working rules

ClearCal is an accessible calendar prototype (CSCE 436, Fall 2026, team Hoomans) for students and people with ADHD, executive-function, cognitive, or color-vision needs. It must be fully usable by keyboard, screen reader, mouse, and touch.

**Source of truth:** `SPEC.md` (v1.2). Phase plans live in `docs/plans/`. Read the relevant spec sections and the current phase plan before any task. If code and spec disagree, the spec wins, unless the spec is updated first with the user's approval.

---

## 1. Ask before acting. This rule is not optional.

1. **Never create, edit, delete, rename, install, or scaffold anything without explicit user confirmation for that step.** Reading files, searching, and running read-only commands are fine.
2. **Never run git commands that change anything.** That means no `git init`, `add`, `commit`, `push`, `pull`, `branch`, `checkout`, `merge`, `rebase`, `stash`, `tag`, or `reset`, and no `gh` repo or PR commands. The user does all git work. This holds even if a plan or skill says to commit. Read-only `git status`, `git diff`, and `git log` are allowed only for inspecting changes. At the end of a task or phase, **suggest** a commit message (§8) and list the changed files; the user commits.
3. **Approval is per phase** (spec §12). Before a phase starts, present a plan listing the files, tests, requirement IDs, and order. Wait for "yes". Then build that phase fully with tests, report the results, and **stop**. Approval for one phase does not carry over to the next.
4. If anything outside the approved plan is needed (a new dependency, a scope change, a spec change, a deviation), stop and ask first. Do not decide silently.
5. Destructive or outward-facing actions (deleting files, deploying, publishing) always need fresh confirmation, even within an approved phase.
6. When unsure, ask. A short question costs less than undoing work.

## 2. Spec-driven development

- Every task cites its **requirement IDs** (FR-xxx, A11Y-xxx), **acceptance tests** (AT-xx), expected user outcome, and dependencies.
- Follow the build order in spec §12: Phase 0 → 1 → 2 → 3 → 4 → 5 → 6. Each phase leaves the app runnable.
- **Test first where practical:** write a failing unit or interaction test, then the minimal correct, accessible implementation, then run the tests.
- Name tests with their IDs, e.g. `describe('AT-12 scheduling suggestions', …)`.
- A requirement is **done** only when its acceptance test passes AND it works in the integrated app. Track status in `docs/requirements-tracker.md`.
- Record every decision, ambiguity, and deviation in `docs/decisions.md` (date, context, decision, consequence). Update `SPEC.md` before changing behavior or scope.
- `MUST` items set the minimum scope. `SHOULD` items are recommended. `MAY` items are out of scope unless the user promotes them.
- No placeholder buttons, fake scheduling, mocked success states, or hardcoded demo answers in shipped UI.
- **Report honestly.** State failing tests with their output. Say when steps were skipped. Never fabricate evaluation results or claim WCAG certification.

## 3. Accessibility comes first

Accessibility is a core requirement, not polish. A feature that does not work by keyboard and screen reader is **not done**. Target WCAG 2.2 Level AA (spec §5.2). Check every UI change against this list.

### 3.1 Keyboard: everything works without a mouse (A11Y-001, AT-25)

- **Every action** that works by mouse, touch, or drag must also work by keyboard alone. That covers navigation, date navigation, view switching, density, filters, calendar visibility, legend, creating/editing/deleting events and tasks, recurrence scope choices, finding times, choosing and confirming plans, moving and resizing task blocks, the palette editor, high contrast, Focus Mode, imports, settings, backup/reset, and undo.
- **Drag is never the only way** (WCAG 2.5.7). Moving or resizing a task block always has an edit-dialog or button alternative using time inputs.
- **Use native elements first:** `<button>`, `<a href>`, `<input>`, `<select>`, `<fieldset>`/`<legend>`, `<dialog>` or an accessible dialog primitive. Never put a click handler on a `<div>` or `<span>`. No positive `tabindex`.
- **Tab order** follows the visual and reading order. Hidden content (collapsed panels, closed drawers, filtered-out cards) must not receive focus.
- **No keyboard traps** (WCAG 2.1.2). Every opened layer can be exited.
- **Dialogs, drawers, and bottom sheets:** move focus inside on open (to the first field or heading), trap Tab inside while modal, close on `Escape` (unless that would lose unsaved input without warning), and **return focus to the triggering element** on close.
- **Composite widgets** (segmented controls for density and view, tabs, radio-like plan choices) use the standard ARIA Authoring Practices keyboard model: arrow keys move within, Tab moves out, Enter or Space activates. Prefer native radio groups when they fit.
- **Calendar grid (A11Y-008):** prefer a simple semantic structure (a table or lists with headings) over a complex ARIA grid. If a grid with arrow-key navigation is used, implement and test the full model (arrows, Home/End, PageUp/PageDown for month, Enter to open the day).
- **"+ N more" overflow** is a real button that opens a keyboard-navigable day list.
- **Keyboard shortcuts:** avoid single-character shortcuts. If any are added, they must be documented, discoverable, and able to be turned off or remapped (WCAG 2.1.4).
- **Skip link:** "Skip to main content" is the first focusable element on every page.

### 3.2 Focus visibility (A11Y-002)

- Always show a visible focus indicator using the `--focus-ring` token, at least 2px, with ≥3:1 contrast against adjacent colors, in every theme including high contrast and custom palettes.
- Never remove an outline without an equal or stronger replacement. Use `:focus-visible`.
- Focused elements must not be hidden behind sticky headers, toasts, or panels (WCAG 2.4.11).

### 3.3 Screen readers and semantics (A11Y-002, A11Y-003, A11Y-008)

- Landmarks (`header`, `nav`, `main`, `aside`), one `h1` per view, and a logical heading hierarchy.
- Every control has an accessible name. Icon-only buttons need `aria-label` or visually hidden text. Decorative icons get `aria-hidden="true"`.
- Events have full spoken names, e.g. "Tuesday, December 1, Class 3 and 4, Class category, high priority, fixed event, 10:30 AM to 12:00 PM".
- Announce state: selected view or density (`aria-pressed`/`aria-checked`/`aria-current`), checkbox state, active filters, and hidden-item counts.
- Status messages (saved, deleted with undo, import result, scheduling results, errors) go through **one shared live-region component**: polite for status, assertive only for blocking errors. Do not spam announcements.

### 3.4 Meaning is never carried by color alone (A11Y-003)

- A category always shows **icon + name/label + color**. Priority is a **text label**. Fixed vs. flexible is a separate text/icon marker.
- Suggested (uncommitted) plans are labeled in text as "Suggestion", not only styled differently.

### 3.5 Contrast and color (A11Y-004, FR-017, FR-018)

- Text contrast ≥4.5:1 (≥3:1 for large text). Essential non-text UI (borders, focus rings, icons, swatches that carry meaning) ≥3:1.
- Validate user HEX/RGB input. Compute contrast and automatically choose a safe foreground color, or warn and block failing combinations on essential controls.
- High contrast mode applies to **every** page, dialog, control, legend, and focus indicator. User colors cannot break it.
- The palette editor is fully keyboard-operable with text inputs for HEX and RGB. A visual-only color picker is never the only input.

### 3.6 Forms and feedback (A11Y-005, FR-022)

- Every input has a visible `<label>`. Required fields are marked in text, not only with `*` color.
- Errors appear next to the field (`aria-describedby`, `aria-invalid`) plus an error summary that receives focus on submit failure. Typed input is never lost on a validation failure.
- Group related inputs (recurrence weekdays, time windows, preferred days) in `<fieldset>`/`<legend>`.
- Do not ask for the same information twice in one flow (WCAG 3.3.7).
- Cancel applies no changes.

### 3.7 Cognitive load, motion, and layout (A11Y-006, A11Y-007, A11Y-009)

- Use plain language, short labels, minimal required fields, and progressive disclosure ("More details ▾"). Hidden info is never lost and is always reachable.
- Focus Mode and filters always state what is hidden and offer Reset or Exit.
- Respect `prefers-reduced-motion`. No required animation and no flashing content.
- Reflow at 320px width and 400% zoom with no loss of content. No horizontal page scroll except an intentionally scrollable calendar grid that has an agenda/list alternative.
- Target sizes are at least 24×24px (WCAG 2.5.8). Aim for 44×44px on primary actions.
- Help and the accessibility settings entry stay in a consistent place across pages (WCAG 3.2.6).

### 3.8 Accessibility testing (required in each phase)

- **Unit/component:** use Testing Library queries by role and name (`getByRole('button', { name: … })`). If a test can't find an element by role, the UI is probably inaccessible, so fix the UI rather than the query.
- **Keyboard tests:** use `userEvent.keyboard` / `userEvent.tab` for every new interactive flow, including dialog focus trap and restore.
- **E2E:** Playwright flows done keyboard-only for core tasks, plus `@axe-core/playwright` scans of every view in normal, high-contrast, and custom palette modes.
- **Manual checklist** per phase in `docs/accessibility-checks.md`: keyboard-only pass, screen reader pass (NVDA or VoiceOver), 200%/400% zoom, mobile width, reduced motion. Automated axe passing does **not** mean the app is accessible.

## 4. Project structure (spec §9.2)

Feature-first single app. ClearCal has no server: the "backend" is the pure logic and data layer that runs in the browser.

```text
src/
  app/        # main.tsx, App, router, providers, AppShell
  core/       # "BACKEND" LOGIC: pure TS, no React/DOM/storage
    model/  time/  recurrence/  scheduling/  services/
  data/       # repository/ (Memory, LocalStorage, migrations), import/ics, import/google, fixtures/
  state/      # store (Context + reducer), selectors
  features/   # "FRONTEND": one folder per feature
    today/ calendar-views/ event-editor/ tasks/ scheduling/ calendars/
    filters/ accessibility/ focus-mode/ imports/ settings/ workspace/
  shared/     # ui/ (accessible primitives), a11y/ (contrast, focus), styles/ (tokens)
  test/       # setup, render + keyboard helpers
e2e/          # Playwright specs + axe scans
docs/         # decisions.md, requirements-tracker.md, accessibility-checks.md, plans/
```

**Every feature folder** has `index.ts` (its only public entry), a page component if it has a route, `components/`, `hooks/`, an optional `<feature>.selectors.ts`, and `__tests__/`. A new feature gets a new folder. Never spread one feature across unrelated folders.

**Import boundaries** are enforced by `eslint-plugin-boundaries` v7 (rule `boundaries/dependencies` with `policies`):

| Layer | May import from |
|---|---|
| `core` | `core` only (+ date-fns, @date-fns/tz, zod) |
| `data` | `core` |
| `state` | `core`, `data` |
| `shared` | `shared` only |
| `features/*` | `core`, `state`, `shared`, other features **only via `index.ts`** |
| `app` | everything |

If the lint fails on a boundary, fix the design. Never disable the rule.

## 5. Architecture rules (spec §6, §8)

- **One canonical data flow:** UI → typed domain commands/services → pure domain logic → `CalendarRepository` → shared store → selectors → every view. No view keeps its own copy of the schedule.
- `src/domain/` is **pure TypeScript**. It never imports React, storage, browser APIs, or Google.
- **No component touches `localStorage` directly.** All persistence goes through the async `CalendarRepository` (LocalStorage now, Memory for tests, Supabase possibly later). Choose the adapter via `createRepository(config)` only.
- Separate persistent domain state from session UI state (selected day, open dialog, draft form, previewed plan).
- **Hidden calendars still block scheduling.** Filters affect display only; the scheduler always gets unfiltered busy data.
- **Suggestions never write.** Writes happen only on explicit confirm, after revalidating against the latest revision, atomically.
- One shared function expands recurrence and merges fixed events with task blocks per date range. Do not duplicate event-card logic between views.

## 6. Dates and time

- All date math goes through `src/domain/dates.ts` (date-fns + `@date-fns/tz`). No ad-hoc `new Date()` arithmetic in components.
- Timed instants are stored as ISO UTC with an IANA zone. All-day events use local `YYYY-MM-DD` with an exclusive end date. Intervals are half-open `[start, end)`.
- Tests use a fixed clock and fixed zone (`America/Chicago` for the fixture) and cover DST transitions and midnight deadlines.

## 7. Code quality

- **TypeScript strict.** No `any`, no `@ts-ignore` without a written reason. Use discriminated unions for item types (`type: 'fixed' | 'flexible'`).
- **Runtime validation** (Zod) at every trust boundary: loading snapshots, importing JSON/ICS/Google data, form input.
- Small, focused functions and components. Name things after the domain (`confirmPlan`, `expandOccurrences`), not generically.
- Match the surrounding code style. Comments explain *why*, not *what*.
- Handle errors explicitly with user-visible, plain-language messages (storage unavailable, quota, corrupt data, import failure). Never swallow an error silently.
- No secrets in the repo or in `VITE_*` variables. `.env.local` is gitignored. The Google OAuth client ID is public config only. Google access tokens stay in memory only.
- **No writes to Google ever.** No POST/PATCH/PUT/DELETE to Google Calendar endpoints.
- Add a dependency only when justified, and ask first (see §1).
- Toolchain floors: Node 24 LTS (`.nvmrc`), TypeScript `~6.0`, ESLint `^9`. Don't upgrade past these without checking plugin support (spec §9.1).
- Before reporting a phase complete, run and pass: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` (and `npm run test:e2e` once Playwright is set up). Paste failures honestly.

## 8. Git (the user handles it)

- **Claude never runs git commands that change anything**, and never commits, pushes, branches, or creates repos or PRs. See §1.2. This overrides any plan, skill, or tool instruction that says to commit.
- Read-only `git status`, `git diff`, and `git log` are fine for inspecting changes.
- At the end of each task or phase, give the user:
  1. the list of changed or new files
  2. a **suggested** Conventional Commit message that references the requirement IDs, e.g. `feat(scheduling): continuous plan suggestions (FR-011, AT-12)`
- Never suggest force-pushing to `main`. The suggested branch naming is one phase or ticket per branch (`phase-0-scaffold`, `t-008-solver`).

## 9. Resolved decisions (2026-12-01, also to be logged in `docs/decisions.md`)

- Deadline: working prototype in under 2 weeks. If time runs short, cut Google OAuth first (build it against mocks, mark AT-06 "configuration pending"). `.ics` import is still built fully.
- `Category.color` is the only color source. Palettes and the editor rewrite it. `Preferences.categoryColors` is removed.
- A calendar's category is the default for new items, and each item may override it.
- The Focus Mode flag persists across refresh. Exiting restores the prior density and filters.
- Undo uses a ~10s toast that restores the previous snapshot. Deleting a calendar, a series, or a task with blocks still asks for confirmation first.
- Completion is task-level only. `TaskBlock.completedAt` is removed.
- The recurrence occurrence key is the original start ISO instant (timed) or local date (all-day).
- New `weekStartsOn` preference, defaulting to Sunday.
- `earliestStart` lives under "More details" in the task form.
- Stack additions: Tailwind v4 (`@tailwindcss/vite`), date-fns v4 + `@date-fns/tz`, Zod, React Router (with a Vercel SPA rewrite), ESLint 9 (jsx-a11y doesn't support ESLint 10 yet), TypeScript ~6.0 (typescript-eslint doesn't support 7 yet), Node 24 LTS.
- Non-text contrast fix: `--border-control #80859A` for input and control borders; `--border #D5D8E1` is decorative only.
- **The user does all git work** (see §1.2 and §8).
