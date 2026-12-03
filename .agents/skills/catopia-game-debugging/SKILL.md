---
name: catopia-game-debugging
description: Catopia-specific debugging knowledge for the standalone game and the Community map — known root causes already found and fixed, the window.__catopia inspection hooks, and where to look first for a black canvas, a crash, or wrong behavior. Use when diagnosing a bug rather than building a new feature.
---

# Catopia game debugging

`threejs-debugging` is generic (black canvases, missing meshes, wrong colors, picking bugs, context loss).
This skill is Catopia's own debugging knowledge: specific root causes already diagnosed in this codebase,
and where they tend to resurface.

## Known root-cause classes, already diagnosed once — check these first

- **React Strict Mode double-invoking an effect** caused the Map's 3D-exit crash: a `map.once("moveend",
  …)` handler called style-mutating code with no regard for whether the style was still loading; Strict
  Mode's extra mount/unmount let a stale "first run" flag start a second ease on its own. If a bug only
  reproduces in dev (not a production build) and involves an effect that mutates external
  (non-React-owned) state like a MapLibre or Three.js instance, suspect a double-invoke interaction before
  anything else — guard the effect with a ref that tracks *real* state change, not just "did this effect
  run."
- **A library throwing synchronously from its own callback, outside a try/catch React can see**: MapLibre
  can deliver `moveend` synchronously when one camera move interrupts another's ease, throwing
  `Style is not done loading` from inside a React effect with no boundary catching it. The fix pattern:
  route the risky calls through a wrapper that logs a warning instead of throwing (`tryStyleWork`/
  `runCommand` in `InteractiveMap`), *and* keep a `MapErrorBoundary` around the consumer as a last resort
  — don't rely on either alone. A remaining known gap: errors thrown from a library's own timers/rAF
  callbacks, entirely outside a React effect, are still not caught by the boundary.
- **`setPointerCapture` throws for a pointer id that was never actually down** — hit when dispatching
  synthetic touch events for testing (see `catopia-game-qa`); guard the call.
- **A collider sized/placed for a different pass hides or traps the subject**: foreground framing props
  placed for a fixed camera later hid the cat once it could walk (fixed by making them ride with the
  camera); a bot got stuck in a pocket between a barrel and a wall for several seconds (fixed by forcing a
  steering correction after 0.4 s). When geometry or colliders were authored under one assumption (fixed
  camera, no player agency) and a later change removes that assumption (player can now move, camera now
  follows), re-check every piece placed under the old assumption, not just the new code.
- **Frame-edge clipping from an under-sized sprite frame**: the original 64×48 cat frame cut off 565 edge
  pixels across the sheet before being sized correctly; there is now a test that fails if any pose reaches
  the frame edge. If a new pose/clip is added and looks "cut off," check the frame-edge test first.
- **A deployment-only failure from bundling dev-only code**: two dev-only lab routes were pulling ~480 MB
  into serverless functions before being excluded via `route.dev.ts` + `pageExtensions`. A bug that only
  shows up in a real deployment (not locally) is worth checking against what's included in the production
  route set before assuming it's a logic bug.

## Where to look, and what to use

- `window.__catopia` (see `catopia-game-qa` for the full hook list) — read actual runtime state instead of
  guessing from behavior. `.player()` for position/mode/camera, `.perf`/`.bench` for frame cost and
  context-count leaks, `.fingerprint` for deterministic pixel comparison across a change.
- A console warning instead of a thrown error is often a deliberate "contained failure" (see the MapLibre
  pattern above) — check whether the feature degraded gracefully as designed before treating a warning as
  the bug itself.
- For anything involving the day/night clock, lighting, or post effects: remember they're driven from one
  shared live object read in each consumer's own frame callback (see `catopia-performance-budgets`), not
  React props — a value that "isn't updating" is more likely a stale read of that object than a React
  re-render problem.
- `?greybox=1` draws the current map's colliders and interaction circles — use it first for any
  "the cat walked through/got stuck on something" report before reading collision code blind.
- `?perf=1` (production) or dev mode exposes the performance readout and `window.__catopia` — reach for
  this before trying to reproduce a performance complaint by feel.

## Browser/device coverage gaps (don't assume these work — check `docs/KNOWN_ISSUES.md` for the current list)

Real phones, Safari, Firefox, a real gamepad, and real touch hardware are recurring "not checked" items
across this project's history — a bug report involving any of these is likely genuinely uncharted territory,
not a regression in something previously verified there.
