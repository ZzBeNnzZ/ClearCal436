# Phase 4 — Density, Legend, Filters, Palette, High Contrast and Focus Mode Implementation Plan

> **For agentic workers:** NEVER run git commands that change state (CLAUDE.md §8). REQUIRED SUB-SKILL: superpowers:executing-plans (or subagent-driven-development). **Do not start until the user approves this plan.** Written before Phases 1–3 were built: at phase start, re-read `EventCard`, `EventPreview`, `itemsInRange`, `MonthView`, `MyCalendars`, the settings page and the preference commands, and amend names to match, recording each change as a ruling.

> **Amended 2026-12-02 against the Phase 1–3 code** (see "Amendments" below). Where this plan and the amendments disagree, the amendments win.

## Amendments (2026-12-02)

1. **Paths.** `EventCard` lives in `src/features/event-card/EventCard.tsx` (not `src/shared/ui`); card props are built by `cardPropsFor` in `src/features/calendar-views/components/useCardProps.ts`, `TimeSpine` and `TodayPage`. Contrast math is in `src/shared/a11y/contrast.ts` (`parseColor`, `contrastRatio`, `readableTextColor`); move it to `src/core/palette/contrast.ts` and re-export from shared (core may not import shared).
2. **Details are a centered dialog (ADR-044).** There is no right-hand aside any more. "Expand any card" (FR-014) is met by the details dialog, which already shows every field in any density; Task 1 adds no second per-card "Show details" button unless the user asks for it (fewer tab stops, A11Y-006). Focus Mode hides the left navigation and "My calendars" sidebar; there is no aside to hide.
3. **Existing commands and views.** `preferences.ts` already has `setDensity`, `setWeekStartsOn`, `setSchedulingWindows`; add the new commands beside them. `Preferences` already has `highContrast`, `paletteId`, `visiblePriorities`, `visibleWeekKeys`, `focusMode`, `focusRestore`. `itemsInRange(..., { visibleOnly })` already applies calendar visibility and `buildDayAgenda` uses it; `applyDisplayFilters` layers priority/week filtering on top for display only. Free-time gaps, busy time and the scheduler keep ignoring all filters.
4. **Phase 3 features to keep working.** Conflict notices (card text, Today banner) are not hidden by filters: the banner counts every conflicting block. Focus Mode "Next up" cards still show conflicts. The plan preview, BlockDialog and details dialog must pass axe in all three themes.
5. **Settings page.** It already has "Calendar settings" (week start) and "Scheduling hours" sections. The Accessibility section goes first, with id `accessibility` so the header link `/settings#accessibility` lands on it.
6. **`tokens.css`** already has a `[data-theme='high-contrast']` block; Task 6 completes it rather than creating it.
7. **Focus page** is still the Phase 0 placeholder (`UpcomingView`); Task 7 replaces it.
8. **Toolchain.** Run every command with Node 24 (`nvm use 24`); the default shell Node 20 cannot start Vitest.

**Goal:** Complete the cognitive-load and personalization features the study evaluates (EVAL-3, EVAL-4, EVAL-5):
- full Minimal/Balanced/Detailed cards with "expand any card"
- a labelled legend
- week, priority and category filters that never hide data silently
- a palette editor with presets and HEX/RGB input plus contrast safety
- a global high contrast theme
- a reversible Focus Mode

All of it persists and is fully keyboard and screen-reader operable.

**Architecture:**
- Presentation preferences live in `Preferences` and change through pure commands.
- Filtering is a pure display selector, `applyDisplayFilters(items, prefs)`, layered on `itemsInRange`. The scheduler keeps using unfiltered `busyIntervals` (SPEC §6.1).
- Palette presets and contrast logic are pure (`src/core/palette`). The CSS theme is driven by `data-theme` on `<html>` plus per-category CSS custom properties generated from `Category.color`.

**Spec:** FR-014, FR-015, FR-016, FR-017, FR-018, FR-019, FR-021, FR-022, A11Y-003, 004, 006, 009, 011, 015, SPEC §5.

**Tests:** AT-15, AT-16, AT-17, AT-18, AT-19, AT-20, AT-22, AT-28, AT-32; EVAL-3/4/5 demonstrable.

## Global Constraints

- Phase 0–3 constraints apply.
- **Palette presets.** Ids and values are verified ≥4.5:1 with white text and ≥5:1 against the page:

| Category | `default` | `colorblind` | `muted` | `high-contrast` |
|---|---|---|---|---|
| Class | #2563A9 | #0F5FA6 | #4A6585 | #003A8C |
| Homework | #087F5B | #A14A00 | #4C6E61 | #00502F |
| Meetings | #7048B5 | #8A3B8F | #665A80 | #4B0F82 |
| Personal | #B45309 | #00664E | #80614A | #7A2E00 |
| Exercise | #A16207 | #6E5C00 | #73683F | #5C4A00 |
| Work | #526078 | #3B4A5C | #5A6270 | #1F2937 |
| Other | #6B7280 | #5F6368 | #666A72 | #333333 |

  The colorblind preset uses Okabe-Ito-derived hues, darkened for contrast. **No preset is described as clinically beneficial** (SPEC §1, §5.1). Its visible description is "Hues chosen to stay distinguishable for common color-vision differences. Icons and names always show the category too."
- **Applying a preset** rewrites `Category.color` for the 7 default category ids only. User-created categories keep their colors. `paletteId` becomes the preset id, or `'custom'` after any manual edit.
- **Color validation:** accept `#RGB`, `#RRGGBB` or three 0–255 integers. The color must have ≥4.5:1 against white (card text uses white on the stripe and badge) **and** ≥3:1 against `--surface-card` (the stripe as a non-text indicator). On failure, show `"This color is too light to read. Choose a darker shade."` with the measured ratio as text ("Contrast 2.1:1, needs 4.5:1"). Save stays blocked for that category until fixed (A11Y-004, AT-18).
- **High contrast** forces `data-theme="high-contrast"`. Cards use a white background with black text, a 2px black border, and the category color only on the 6px stripe and icon. The user palette never changes HC text colors (FR-018).
- **Density rules (FR-014):** Minimal = time, icon, title. Balanced adds location and up to 2 tags. Detailed = full time range, location, description, category, calendar, priority, type, and task status/deadline. Missing fields are omitted, with no "undefined" or empty labels.
- **Filters:**
  - Priority filter values: High, Medium, Low, Unlisted, plus "All" (a convenience that checks all of them).
  - Week filter: month view only, by `weekKey`; an empty list means all weeks.
  - Calendar visibility is the existing checkbox list.
  - Every filtered view shows an **active filter summary** such as "Showing: High priority · Week of Nov 29. 5 items hidden." plus a "Reset filters" button whenever any filter is non-default (FR-015, A11Y-006).
- **Focus Mode (FR-021, §14.4 #3):**
  - Entering stores `focusRestore` (density + filters), sets density to `minimal`, and navigates to `/focus`.
  - The `/focus` page shows "Next up" (the remaining items today plus the next 3 upcoming items) and "Important tasks" (high priority, or due within 72 h, not completed).
  - It shows a notice: "Focus Mode hides the sidebar, legend and free-time rows. Nothing is deleted."
  - "Exit Focus Mode" restores `focusRestore` and returns to Today.
  - While on, the header shows a persistent "Focus Mode on · Exit" button. The left navigation and "My calendars" sidebar are hidden; the brand link, Accessibility link and Exit remain (A11Y-014).

## Review Focus

1. **Palette cancel:** previewing changes then pressing Cancel restores every color exactly (including after "Reset palette"). Nothing persists without "Save changes". *Pinned in Task 5.*
2. **Filters hide every item:** the view says "All N items are hidden by filters" plus Reset, never a blank "Nothing scheduled". *Pinned in Task 3.*
3. **Focus Mode + refresh + exit:** refresh while in Focus Mode stays in focus. Exit then restores the *pre-focus* density and filters, not Minimal. *Pinned in Task 7.*
4. **High contrast + custom palette:** a light custom color (when entered before validation existed, or imported) cannot make text unreadable in HC or in normal mode. Text color is computed, never assumed. *Pinned in Task 4 and Task 6.*
5. **Week filter on 6-row months:** a 6-row month (Aug 2026) shows 6 week checkboxes labelled by date range. Filtering keeps all dates visible and hides only the cards. *Pinned in Task 3.*

---

## File Structure

```text
src/core/palette/presets.ts            # PALETTES, applyPalette
src/core/palette/validateColor.ts      # parseUserColor, colorProblems (uses contrast math — move contrast.ts to core/palette or re-export)
src/core/services/preferences.ts       # + setHighContrast, setVisiblePriorities, setVisibleWeeks, resetFilters, enterFocus, exitFocus, setCategoryColor(s), addCategory
src/core/agenda/displayFilters.ts      # applyDisplayFilters, describeActiveFilters
src/features/event-card/EventCard.tsx  # + HC styling, Detailed fields (expansion = details dialog, Amendment 2)
src/shared/ui/CategoryStyles.tsx       # injects --cat-<id> custom properties from snapshot
src/features/legend/                   # CalendarLegend
src/features/filters/                  # PriorityFilter, WeekFilter, FilterSummary
src/features/accessibility/            # AccessibilitySettings (density default, HC toggle), PaletteEditor
src/features/focus-mode/               # FocusPage, FocusBanner, useFocusMode
src/app/App.tsx                        # data-theme sync, CategoryStyles
e2e/accessibility.spec.ts  e2e/focus.spec.ts
```

**Note (boundaries):** `contrast.ts` currently lives in `src/shared/a11y`. Core palette validation needs it. Move the pure math to `src/core/palette/contrast.ts` and re-export from `shared/a11y/contrast.ts` (ruling: core may not import shared).

---

### Task 1: Density completion and expandable cards

**Files:** Modify `src/features/event-card/EventCard.tsx` and `src/features/event-preview/EventPreview.tsx`. Add tests. (Amendment 2: no inline "Show details" button; the details dialog is the per-card expansion.)

**Behavior:**
- ~~Each card gets a small secondary button "Show details for <title>"~~ (dropped, Amendment 2).
- The card button opens the centered details dialog with every field plus Edit and Delete, in any density (FR-014 "expand any card in any mode").
- Today's density control text: "Information density" with a hint "Changes how much each card shows. Nothing is deleted."
- The Settings default density uses the same control and command.

- [ ] **Step 1: Failing tests** (`describe('AT-15')`):
  - Minimal shows only time, title and icon (the location text is absent).
  - Balanced shows the location and ≤2 tags.
  - Detailed shows the description, category, calendar, priority and type; for a block, also "Due Fri…" and the status.
  - In Minimal, opening a card's details dialog shows its description, category, calendar and priority.
  - Missing fields produce no empty labels.
  - The density persists after a reload.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(cards): full density levels and per-card expansion (FR-014, AT-15)`

### Task 2: Calendar legend

**Files:** Create `src/features/legend/{index.ts,CalendarLegend.tsx}`. Place it in the Calendar page sidebar column and as a collapsible "Legend" disclosure on Today.

**Behavior:**
- `<section aria-labelledby>` "Legend".
- A `<dl>` of categories: the term is the icon plus the name, the definition is the swatch plus "Used by: Class, Labs".
- An "Item types" list: "Fixed event" and "Flexible task", each with its marker icon.
- "Priority labels": High, Medium, Low shown as the same text badges used on cards.
- The legend uses the same `CategoryIcon`, colors and badge components as the cards (SPEC §5.1 reuse).

- [ ] **Step 1: Failing tests** (`describe('AT-17 legend')`):
  - The legend lists all 7 categories by name.
  - Each icon is `aria-hidden` and the name is text.
  - Changing the Class color in Task 5 updates the legend swatch (an integration test added in Task 5).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(legend): labelled category, type and priority legend (FR-016, EVAL-4)`

### Task 3: Display filters — priority, week and summary

**Files:** Create `src/core/agenda/displayFilters.ts` and its tests, and `src/features/filters/{index.ts,PriorityFilter,WeekFilter,FilterSummary}.tsx`. Modify the Today, Month/Week/Agenda and Focus views to apply the filters.

**Interfaces — Produces:**
- `applyDisplayFilters(items: AgendaItem[], prefs: Preferences, opts: { weekKeyOf?: (date) => LocalDate }): { shown: AgendaItem[]; hiddenCount: number }`
- `describeActiveFilters(prefs, s): string | null`, e.g. `"Showing: High, Medium priority · Weeks of Nov 29, Dec 6. Calendars hidden: Work."`
- Commands: `setVisiblePriorities(p[])`, `setVisibleWeeks(keys[])`, `resetFilters()` (all priorities, all weeks, all calendars visible).

**UI:**
- `PriorityFilter` is a `fieldset` "Priority" with checkboxes All / High / Medium / Low / Unlisted. "All" is checked when all four are; checking it checks all; it shows the mixed state via `aria-checked="mixed"` on a native checkbox with `indeterminate`.
- `WeekFilter` (month view only) is a `fieldset` "Weeks" with "All weeks" plus one checkbox per displayed row, labelled "Nov 29 – Dec 5". Out-of-filter rows keep their dates, cards are hidden, and the row shows the text "Hidden by week filter".
- `FilterSummary` is a polite live region with the description and a "Reset filters" button, shown whenever filters are non-default.
- When filters hide every item: "All N items on this day are hidden by filters." plus Reset.

- [ ] **Step 1: Failing tests** (`describe('AT-16')`, `describe('AT-17')`):
  - Aug 2026 shows 6 week checkboxes.
  - Selecting week 2 hides the cards in the other rows while all 31 date buttons remain.
  - Reset restores everything.
  - A High-only filter shows only high items on the example data, and the summary text is exact.
  - With the Class calendar hidden and High only, combined filtering is correct.
  - **The scheduler ignores filters:** `suggestPlans` results are identical with any filter state.
  - The "all hidden" message appears (Review Focus 2).
  - Filters persist after a reload (AT-20).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(filters): priority and week filters with active summary and reset (FR-015, FR-016)`

### Task 4: Palette presets and color validation (core)

**Files:** Create `src/core/palette/{presets,validateColor,contrast}.ts` and their tests. Modify `src/shared/a11y/contrast.ts` to re-export. Add commands in `preferences.ts`.

**Interfaces — Produces:**
- `PALETTES: readonly { id: 'default' | 'colorblind' | 'muted' | 'high-contrast'; name: string; description: string; colors: Record<DefaultCategoryId, string> }[]`
- `applyPalette(id): SnapshotCommand`
- `setCategoryColors(changes: Record<Id, string>): SnapshotCommand` (validates each; sets `paletteId: 'custom'`)
- `addCategory(name, icon, color, id): SnapshotCommand`
- `parseUserColor(input: string | { r; g; b }): string | null` (normalized `#RRGGBB`)
- `colorProblems(hex, tokens: ThemeTokens): { ok: boolean; againstWhite: number; againstCard: number; message: string | null }`
- `safeTextOn(hex): '#000000' | '#FFFFFF'`

- [ ] **Step 1: Failing tests** (`describe('AT-18 palette core')`, `describe('AT-28 contrast audit')`):
  - Every preset's colors pass `colorProblems` in both the light and HC tokens. This loops over all of them, so a future edit can't regress.
  - `applyPalette('colorblind')` changes the 7 default categories, keeps a user-added category's color, and sets `paletteId`.
  - `parseUserColor({ r: 8, g: 127, b: 91 }) === '#087F5B'`, `parseUserColor('#fff') === '#FFFFFF'`, and `parseUserColor('#12345') === null`.
  - `colorProblems('#F5D90A')` gives `ok: false` with the exact message and a ratio.
  - `setCategoryColors` with an invalid color fails and the snapshot is unchanged.
  - The schema still rejects a non-hex color.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(core): palette presets and contrast-safe category colors (FR-017, A11Y-004)`

### Task 5: Accessibility settings and palette editor UI

**Files:** Create `src/features/accessibility/{index.ts,AccessibilitySettings.tsx,PaletteEditor.tsx,ColorRow.tsx,AddCategoryForm.tsx}` and `src/shared/ui/CategoryStyles.tsx`. The header "Accessibility" link goes to `/settings#accessibility`. The Settings page renders `AccessibilitySettings` first.

**Behavior (SPEC §5.2 panel):**
- A section headed "Accessibility", containing the default "Information density" control and the "High contrast" switch (Task 6).
- The "Color palette" sub-section has:
  - preset radio cards: Default / Colorblind-friendly / Muted / High contrast / Custom (Custom is shown when `paletteId === 'custom'`), each with a description
  - per-category `ColorRow`: icon, name, swatch, a HEX `<input>` labelled "Homework color, HEX", three number inputs (R, G, B, each labelled "Homework red value, 0 to 255"), and a contrast status text ("Readable · 6.0:1" or the error), with errors via `Field`
  - an "Add category" form: name, icon `<select>` from the Lucide set, color
  - buttons "Reset palette" (back to the Default preset, as a draft), "Cancel" and "Save changes"
- Edits are a **draft**:
  - `CategoryStyles` renders preview custom properties for the draft, so the whole page previews live, including the legend and cards.
  - Nothing is persisted until Save. Cancel discards the draft and restores the saved colors.
  - Save announces "Palette saved". Navigating away with an unsaved draft discards it with a toast "Palette changes discarded".
- No pointer-only color picker. A native `<input type="color">` *may* be added as an extra, but the HEX/RGB inputs are mandatory (A11Y-015).

- [ ] **Step 1: Failing tests** (`describe('AT-18')`):
  - Typing `#0B6E4F` in the Homework HEX field updates the RGB fields to 11/110/79 and the preview swatch, and the repository is unchanged.
  - Save persists it, and the Homework cards on Today and the legend use the new color.
  - Cancel restores the original (Review Focus 1).
  - An invalid `#F5D90A` shows the error with its ratio, and Save is disabled with the reason given.
  - Choosing the Colorblind-friendly preset then saving changes the colors everywhere.
  - Reset palette then Cancel leaves everything unchanged.
  - Add a category "Volunteering", then the event editor category list includes it.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(accessibility): palette editor with presets, HEX/RGB input, live preview, safe save (FR-017, A11Y-015, EVAL-3)`

### Task 6: High contrast theme

**Files:** Modify `src/shared/styles/tokens.css` (complete the HC rules: cards, stripes, badges, dialogs, focus, backdrop, disabled states), `src/app/App.tsx` (sync `document.documentElement.dataset.theme` from `preferences.highContrast`) and `AccessibilitySettings` (the switch).

**Behavior:**
- The switch is a native `<input type="checkbox" role="switch">` labelled "High contrast", with the hint "Black text on white, strong borders, thicker focus outline." It applies **and persists immediately** (a clear user-initiated toggle, SPEC §5.2) and announces "High contrast on".
- The HC focus ring is 3px.
- HC also applies on the Welcome and error screens, so the theme attribute is set even outside the shell.

- [ ] **Step 1: Failing tests** (`describe('AT-19')`):
  - Toggling sets `data-theme="high-contrast"` on `<html>` and it survives a reload.
  - Toggling off removes it.
  - Unit test: in the HC token set, every token pair meets the Phase 0 contrast thresholds (extend `tokens.test.ts`).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** E2E axe scans in HC mode run in Task 8.
- [ ] **Step 6: Hand off.** `feat(theme): persistent high contrast mode across all views (FR-018, AT-19)`

### Task 7: Focus Mode

**Files:** Rewrite `src/features/focus-mode/{index.ts,FocusPage.tsx,FocusBanner.tsx,useFocusMode.ts}`. Modify `AppShell` (hide the nav and "My calendars" sidebar while focused, show the header Exit button). Add the commands `enterFocus()` and `exitFocus()` to `preferences.ts`.

**Behavior:** see the Global Constraints. "Focus Mode" in the nav becomes "Enter Focus Mode" (a button-styled link) or, when active, "Focus Mode (on)". The Focus page `h1` is "Focus Mode". The omission notice is a visible paragraph, and Focus Mode has its own "Exit Focus Mode" button too.

- [ ] **Step 1: Failing tests** (`describe('AT-22')`):
  - Set density Detailed and High-only, then enter focus: density is Minimal, the nav is hidden, and the notice text is exact.
  - Reload: still in focus.
  - Exit: Detailed and High-only are restored, and the route is Today (Review Focus 3).
  - Entering and exiting changes no events or tasks (the snapshot item arrays are deep-equal).
  - "Important tasks" lists the high-priority and due-within-72 h tasks from the example data.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Hand off.** `feat(focus): reversible persisted Focus Mode (FR-021, AT-22)`

### Task 8: Accessibility sweep, E2E (EVAL-3/4/5) and tracker

**Files:** Create `e2e/accessibility.spec.ts` and `e2e/focus.spec.ts`. Update `docs/accessibility-checks.md` (Phase 4 section) and the tracker.

- [ ] **Step 1: E2E** (keyboard only):
  - **EVAL-3:** open Accessibility, choose Colorblind-friendly, enable high contrast, then confirm events are still distinguishable by name and icon. Assert category text is present on every card in Detailed and in the card names in Minimal.
  - **EVAL-4:** the legend lists categories, and a test maps the icon to the name for a chosen card.
  - **EVAL-5:** switch the three densities, find "Dentist appointment", read its time and category, and expand the details.
  - Week, priority and reset filters.
  - Focus enter, reload and exit.
  - **axe** for every page in three themes: normal, high contrast, and a custom palette (set via the editor).
  - **Reduced motion:** with reduced motion emulated, no transitions remain.
  - **Phase 3 dialogs in all themes:** axe on the plan preview, no-plan panel, BlockDialog with alternatives and the details dialog in normal, high contrast and custom palette.
  - **Target sizes:** the 375 px target-size check over all pages.
- [ ] **Step 2: Phase gate.** All commands pass. Tracker:
  - **done:** FR-014–019, FR-021 and AT-15–20, AT-22.
  - **ready for manual check:** AT-27/28/31/32. Leave the manual results blank until a person performs them.
- [ ] **Step 3: Hand off (no git).** `feat: Phase 4 density, legend, filters, palette, high contrast, focus mode`. **Stop.** Phases 5–6 (imports, integration and deploy) need their own plans and approval.

---

## Self-Review Notes

- **Coverage:** FR-014 (T1), FR-015 (T3), FR-016 (T2, T3), FR-017 (T4, T5), FR-018 (T6), FR-019 (T3, T5, T6, T7 persistence tests), FR-021 (T7), A11Y-015 (T5), AT-28 (T4 loop over every preset).
- **SHOULD items** not in this plan: search by title/description, which can be added in Phase 6 if time allows.
- **Calls to log:**
  - palette values as listed
  - presets rewrite only the default categories
  - the palette editor works on a draft, while the HC toggle persists immediately
  - Focus Mode hides the sidebar, legend and free-gap rows
  - `contrast.ts` moves to core
