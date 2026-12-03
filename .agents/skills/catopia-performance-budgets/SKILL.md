---
name: catopia-performance-budgets
description: Catopia's established performance budgets and techniques for the standalone game — draw-call batching, the quality-tier governor, measured frame-cost numbers, and known memory/load-time hotspots. Use before adding rendering cost (new geometry, effects, textures) or investigating a performance regression.
---

# Catopia performance budgets

`threejs-performance` is the generic Three.js skill. This one is Catopia's own measured numbers and
established techniques — use them as the actual budget to beat, not a generic rule of thumb.

## Measured baselines (one dev-tier PC, integrated GPU — treat as relative, not absolute, until a real
device is profiled; see `docs/KNOWN_ISSUES.md`)

- Phase 0 (naive): ~510 draw calls, ~20 ms/frame (Full tier) at 1600×900.
- Phase 1 (batched): ~56 draw calls, ~7 ms/frame Full (Light ~4.5 ms, Minimal ~1.5 ms) — a ~3× frame-cost
  cut from merging, not from removing content. This is the technique to reach for first, before cutting
  visual scope: **merge repeated/static geometry by surface key (pixel pattern + tint) with transforms
  baked in**, rather than one draw call per instance.
- With the cat + greybox overlay on: p50 7.5 ms, p95 24.5 ms (dev server; includes first-use hitches).
- First visit to `/play` moves ~1.4 MB, 684 KB of it one uncompressed model file — flagged as slow on a
  poor connection; the fix (quantize positions/normals, or meshopt) is still open (`docs/KNOWN_ISSUES.md`).
- The cat's sprite sheets are ~5 MB of memory each (color + normal) and take ~1.5 s to draw at load
  (drawn in ~24 pieces so the loading bar moves, rather than one blocking draw).

## The quality-tier governor — use it, don't bypass it

Three tiers (Full/Light/Minimal) with an automatic governor: steps down after two 90-frame windows
averaging over 22 ms, steps up only on a trial (after 20 s of comfortable frames, judged over two windows,
blocked for the session on a failed trial), makes at most 8 changes per session, ignores frames over
250 ms (a throttled/returning tab) and the first four frames. The player can pin a tier. **A new expensive
effect must be gated by tier**, not always-on — follow this pattern rather than adding an ungated cost and
letting the governor "deal with it" after the fact (it reacts to overall frame time, it doesn't know which
specific effect to cut).

## Techniques already proven here

- **Merge by surface key**: static pieces sharing a pixel pattern + tint, with per-instance transforms
  baked into the merged geometry, became 7 meshes instead of hundreds of instances.
- **Instancing for genuinely-repeated, independently-animated elements**: lamp halos are one instanced
  mesh of billboards; prefer this over N separate meshes whenever elements share geometry but need
  per-instance data (position, phase, color).
- **One shared live object, not 60Hz React prop churn**: the day/night clock rewrites one `TimePreset`
  object every frame (priority -20) that every consumer reads in its own frame callback, specifically
  *because* changing React props 60×/second would rebuild lights and effects on every frame. If a new
  system needs continuous, every-frame-changing values driven into Three.js objects, follow this pattern
  — a ref/plain-object read in a frame loop, not a React prop passed down a component tree.
- **Analytic shaders over per-pixel texture lookups where possible**: the ground/surface shader projects
  each pixel texture along the surface's dominant axis (one fetch instead of three) — look for the same
  kind of reduction before accepting "3 texture samples" as necessary.
- **Khronos Neutral tone mapping** is applied by the post stack, and by the renderer itself at the Minimal
  tier (no post stack there) — so the tiers still look consistent with each other, not just "cheaper."
- **Enter/leave cycle hygiene**: ten enter/leave cycles of `/play` were checked with none left behind
  (contexts created and released) — do the same for any new system that allocates GPU resources per
  session, and re-check it after a change that touches loading/unloading, not just once at first ship.

## Before adding rendering cost

1. Can it be expressed as a merge/instancing problem instead of N draw calls? Default to yes.
2. Gate it by quality tier if it's not free; don't rely on the governor to discover the cost for you.
3. Measure with `window.__catopia.perf`/`.bench` (see `catopia-game-qa`) before and after, on the same
   window size and tier, and report the actual numbers — "feels fine" is not a budget.
4. If it changes initial load size (a new texture, model, or font), check it against the ~1.4 MB first-
   load baseline above and say explicitly whether it made that better or worse.
