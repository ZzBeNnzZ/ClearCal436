# ClearCal

An accessible calendar prototype that reduces planning effort: fixed events, flexible tasks with deadline-aware scheduling suggestions, adjustable information density, and color-independent category cues. Designed for students and people with ADHD, executive-function, cognitive or color-vision needs, and usable by everyone with keyboard, screen reader, mouse or touch.

CSCE 436 · Fall 2026 · Team Hoomans. The source of truth is [`SPEC.md`](SPEC.md); working rules for contributors and coding agents are in [`CLAUDE.md`](CLAUDE.md).

## Getting started

Requirements: Node.js 24 LTS.

```bash
nvm use            # reads .nvmrc (Node 24)
npm install
npm run dev        # http://localhost:5173
```

On first launch choose one of:

| Option | What you get |
|---|---|
| **Start with an empty calendar** | Nothing; add your own calendars and events |
| **Load the sample week** | The fixed, fictional study schedule (Mon Nov 30 – Sun Dec 6, 2026, Chicago time). Used for the user study; navigate to that week to see it |
| **Explore with example data** | A busy, realistic calendar around *this* week for trying every feature (repeating events, an edited and a cancelled occurrence, all-day and multi-day events, a late-night event, overlaps, a crowded day) |

You can switch later in **Settings → Reset workspace** (always confirmed). Data stays in this browser (LocalStorage); nothing is sent to a server.

## What works today

**Today** — your day as a time-ordered list with quiet “Free · 11:00 AM – 6:00 PM” rows between events and a “Now” marker; all-day items grouped on top; previous / today / next and “Go to date” (the date is kept in the address). **View options** (Today and Calendar) is a collapsible right panel, opened from the date row, with the Minimal / Balanced / Detailed information density (saved, as is whether the panel is open). On screens under 1280 px it opens as a dialog.

**Calendar** — month view (a real table, 4–6 week rows, today highlighted, up to 3 events per day then “+N more” → that day), week view (7 day sections) and a 14-day agenda; month/week navigation including across years; view and date kept in the address.

**Events** — add, edit and delete fixed events: title, calendar, category, priority, date and times, all-day and multi-day, events past midnight, location, description, tags, “show as busy”. Repeats daily or weekly on chosen days, every N days/weeks, ending never / on a date / after N times. Edit or delete **only this occurrence** or **the whole series**. Overlapping events need “Save anyway”. Every delete can be undone. Details open in a side panel (a dialog on small screens).

**My calendars** — a collapsible sidebar section (its state is saved). Show/hide each calendar with a checkbox, or use Select all / Deselect all; a count shows how many are visible (hidden events still count as busy for scheduling). Add a calendar with the + button; each row has a three-dot menu to edit it (name, default category, with a live preview) or delete it with a choice to move or delete the items (undoable).

**Flexible tasks** — add a task with a duration and a deadline (switch the type in the Add dialog; shared fields are kept), optional splitting, earliest start and the task’s own hours. The **Tasks** page lists tasks by deadline with Unscheduled / Scheduled / Completed / All filters, remaining time, due date, status and Overdue labels; mark complete (undoable) and delete (confirmed when time is booked, undoable). Today shows “Flexible tasks needing a time: N”.

**Task time by hand** — “Add time manually” and “Move block” open a keyboard dialog (date, start, end, ends next day) that names any problem — overlapping events, past the deadline, outside your hours — before “Save anyway”. Task blocks appear on Today and in every calendar view as dashed “Flexible task · Block 1 of 2” cards; their details show progress (“2 of 3 hours scheduled”) with Move, Cancel (undoable) and Open task. Changing a task’s duration or deadline asks which booked blocks to keep.

**Settings** — week starts on Sunday or Monday; “When can ClearCal suggest times?” hours (days, start/end, until midnight, several windows); reset workspace.

**Accessibility, everywhere** — fully keyboard operable (verified by keyboard-only browser tests), skip link, one page heading with focus moved to it on navigation, accessible dialogs (focus kept inside and returned), category and priority always in words not only color, error summaries that link to fields, screen-reader announcements for saves/deletes/errors, AA contrast (checked in tests), visible focus, ≥24 px targets, no sideways scrolling at phone width, reduced motion respected. Axe scans run on every page and dialog.

**Reliability** — saved data is validated on every load and save; a second tab can’t silently overwrite newer changes; damaged data or blocked storage shows a recovery screen (download the data, start over, or continue without saving) instead of a blank page.

### Coming next

| Phase | Planned |
|---|---|
| 3 | “Find times” suggestions with explanations, optional splitting, confirm/undo, conflict warnings |
| 4 | Legend, week/priority filters, palette editor (presets + HEX/RGB), high contrast, Focus Mode |
| 5–6 | `.ics` import, read-only Google Calendar import, backup export, deployment, final accessibility pass |

Detailed status per requirement: [`docs/requirements-tracker.md`](docs/requirements-tracker.md). The Focus Mode page currently shows a “being built” notice.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Typecheck and build for production (`dist/`) |
| `npm run preview` | Serve the production build (http://localhost:4173) |
| `npm run typecheck` | TypeScript strict check |
| `npm run lint` | ESLint, including accessibility (jsx-a11y) and folder-boundary rules |
| `npm test` | Unit and component tests (Vitest + Testing Library) |
| `npm run test:e2e` | Playwright end-to-end tests: keyboard-only flows and axe accessibility scans |

First time only for end-to-end tests: `npx playwright install chromium` (add `--with-deps` on a fresh Linux/WSL machine; that part needs sudo).

## Tech stack

React 19 · TypeScript 6 (strict) · Vite 8 · Tailwind CSS 4 · Lucide icons · date-fns 4 + `@date-fns/tz` · Zod 4 · React Router 8 · Vitest 5 · Playwright + axe-core · ESLint 9 · Atkinson Hyperlegible Next font (self-hosted).

## Project layout

Feature-first, with lint-enforced boundaries (details in `SPEC.md` §9.2 and `CLAUDE.md` §4):

```text
src/
  app/        App, providers, routes, shell
  core/       pure logic (“backend”): model, time, recurrence, agenda, schedule (busy time, task status, windows), services
  data/       repository (LocalStorage / Memory), fixtures (study week, example data)
  state/      store, hooks, clock, selectors
  features/   one folder per feature: today, calendar-views, event-editor, event-preview, event-card, calendars, tasks, scheduling, settings, workspace, …
  shared/     accessible UI building blocks, tokens, a11y helpers
  test/       test setup and helpers
e2e/          Playwright specs
docs/         decisions, requirements tracker, accessibility checks, phase plans
```

## Docs

- [`docs/decisions.md`](docs/decisions.md) — architecture decisions (ADR log)
- [`docs/requirements-tracker.md`](docs/requirements-tracker.md) — FR / A11Y / AT status
- [`docs/accessibility-checks.md`](docs/accessibility-checks.md) — manual accessibility results (to be filled in by testers)
- [`docs/plans/`](docs/plans/) — phase implementation plans
