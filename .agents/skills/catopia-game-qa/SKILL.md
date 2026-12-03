---
name: catopia-game-qa
description: Catopia's own testing and verification discipline for the standalone game — what Vitest covers vs. what needs a running browser, the window.__catopia debug hooks, and the project's "never claim success without verification" standard applied concretely. Use before calling any game feature, animation, or fix done.
---

# Catopia game QA

The `playwright` skill covers general browser automation. This skill is Catopia's own established split
between what's unit-tested, what's browser-verified, and how that verification is actually done in this
codebase — read this first so a new check reuses existing patterns instead of inventing a new one.

## The split: Vitest vs. a running browser

Game *rules* are plain TypeScript with Vitest tests (`npm test`, node environment) — collision, movement,
the animation state machine, gait/foot-planting math, the day/night clock, map loading/validation, the
quality governor. React/R3F components only draw and report clicks; they are not where the logic lives,
so they are not where most tests live either. **A rendering/visual change still needs browser
verification** — Vitest cannot see a canvas. Before claiming a visual or feel change is done, check
`docs/PROJECT_STATUS.md`'s own repeated pattern: a features entry always separates "Checked by command"
(tsc/eslint/vitest/build) from "Checked in the running game" (what was actually watched happen), and is
honest in a "Not checked" line about what wasn't — follow that same structure in your own reporting.

## `window.__catopia` — the project's own verification hooks

Available in development always, and in production behind `?perf=1` or with the performance readout on.
Use it instead of trusting a screenshot alone:

- `window.__catopia.player()` — position, mode, direction, animation phase, camera state, active prompt,
  walk-to target; supports teleport and step.
- `window.__catopia.input` — the input hub, so keyboard/gamepad/touch input can be dispatched
  programmatically without a real device.
- `window.__catopia.perf`, `.bench`, `.fingerprint`, `.audio`, `.feedFrame` — frame cost, graphics-context
  counts (for leak checks), pixel fingerprints (for deterministic visual comparison), audio bus state, and
  manual frame advance.
- `window.__catopia.catBuildMs()` — how long the sprite sheets took to generate at load.

When adding a new system that needs verification, add a hook here rather than relying solely on visual
inspection — this is how prior phases proved collision, camera follow, gamepad/touch input, and the
quality governor's step-down behavior without a human at the keyboard for every check.

## Patterns already established, reuse them

- **Dispatched input, not real devices**: keyboard/gamepad/touch were verified by dispatching synthetic
  events in the running game (a faked gamepad object, a dispatched `touchstart`/`touchmove`, a simulated
  key sequence), then reading `window.__catopia.player()` to confirm the resulting state — not by
  requiring a physical controller or touchscreen. `setPointerCapture` throws for a pointer that doesn't
  exist in this setup; guard it (already fixed once, see `docs/PROJECT_STATUS.md`'s Game Phase 2 entry).
- **A bot for extended runs**: a 5-minute simulated roam (steering after getting stuck, avoiding a known
  "no pocket holds it longer than 0.9s" regression) is how extended play was exercised without a human
  playing for 5 real minutes — reuse this pattern for any new area/collision work rather than only
  checking a few seconds by hand.
- **Deterministic visual fixtures over screenshots-as-proof**: the cat quality rubric
  (`features/game/cat/quality.ts`) and `gait-check.ts` check pixel/pose data directly and deterministically
  — prefer this for anything checkable as data before reaching for a screenshot, which only proves "it
  rendered," not "it's correct."
- **Explicit "not checked" lines, every time**: real device performance, Safari/Firefox, a real gamepad or
  touchscreen, and "watched in motion by a person" are recurring, explicitly-named gaps throughout
  `docs/PROJECT_STATUS.md` — don't silently drop this honesty when reporting your own work. If something
  wasn't checked, say so by name, the same way the project already does.

## Before calling game work done

1. `npx tsc --noEmit`, `npx eslint .`, `npx vitest run`, `npm run build` — all must exit 0. Report the
   actual numbers (files/tests passed), not just "tests pass."
2. If the change is visible or feel-affecting, verify in the running game via the in-app browser or
   Playwright, using `window.__catopia` to confirm state rather than eyeballing alone.
3. State plainly what was and wasn't checked, in the same structure `docs/PROJECT_STATUS.md` already uses
   — this is a project-wide convention, not optional ceremony.
