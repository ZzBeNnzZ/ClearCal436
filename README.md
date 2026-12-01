# ClearCal

An accessible calendar prototype that reduces planning effort: fixed events, flexible tasks with deadline-aware scheduling suggestions, adjustable information density, and customizable, color-independent category cues.

CSCE 436 · Fall 2026 · Team Hoomans. The source of truth is [`SPEC.md`](SPEC.md); working rules are in [`CLAUDE.md`](CLAUDE.md).

## Requirements

- Node.js 24 LTS (`nvm use` reads `.nvmrc`)
- For end-to-end tests: `npx playwright install --with-deps chromium` (needs sudo on Linux/WSL)

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Typecheck and build for production |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript strict check |
| `npm run lint` | ESLint, including accessibility and layer-boundary rules |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:e2e` | Playwright end-to-end tests with axe scans |

## Project layout

See `SPEC.md` §9.2. In short: `src/core` (pure logic), `src/data` (storage, imports, fixtures), `src/state` (store), `src/features/*` (one folder per feature), `src/shared` (accessible UI building blocks).

## Docs

- `docs/decisions.md` — architecture decisions
- `docs/requirements-tracker.md` — FR / A11Y / AT status
- `docs/accessibility-checks.md` — manual accessibility results
- `docs/plans/` — phase implementation plans
