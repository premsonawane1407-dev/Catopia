---
name: catopia-3d-world-builder
description: Build Catopia's two 3D/world surfaces — the Community Map's MapLibre 3D-Earth mode and the standalone React Three Fiber game at /play — their data rules, camera behavior, and the game's procedural (non-GLB) cat presentation.
---

# Catopia 3D world builder

Catopia has **two separate 3D/world surfaces**. Know which one a task touches before applying guidance
below — their data rules and rendering stacks are different, and advice for one does not transfer to
the other.

## Surface 1: the Community Map (`/community-preview`, Map tab)

MapLibre GL with OpenFreeMap vector styles, not React Three Fiber. The optional 3D-Earth mode extrudes
real OpenStreetMap building footprints and adds AWS terrain/hillshade — see `TECHNICAL_DECISIONS.md`'s
"Map 3D Earth mode" entry for exactly what powers it (no new packages; MapLibre's own style features).

- This surface deals with **real places**: cat-related business discovery (vet clinics, shelters, pet
  shops) comes from the public Overpass API by category tag; a handful of categories OSM has no local
  coverage for use clearly-labeled "sample"/"concept" entries. Never attach a rating, review, or photo to
  a place unless it came from a real source (an OSM tag) or Catopia's own session-local review system.
- Cat sighting/portrait records (when they exist) follow the project's location-safety rules: keep
  geographic coordinates separate from presentation coordinates, publish only approximate/public
  locations by default, never expose a precise sensitive location, and never auto-merge a cat identity
  from photo similarity — see root `AGENTS.md`.
- Preserve selected record IDs when a user moves between the map and any other view of the same place.

## Surface 2: the standalone game (`/play`, `features/game/`)

React Three Fiber (`features/game/render/game-canvas.tsx` and siblings), entirely **invented/placeholder**
geography (an invented market street and Meowshore Beach — never the real campus), with its own asset
and world-data conventions. This is the surface most Three.js/R3F work in Catopia actually touches.

### The cat is not a GLB model — do not treat it like one

The game's cat is **procedurally posed and ray-cast into sprite sheets**, not an imported rigged mesh:
`features/game/cat/model.ts` poses a handful of ellipsoids and pyramids (per `BodyJoint`/`HeadJoint`/
`LegPose`), `features/game/cat/render.ts` ray-casts that pose into flat-toned pixel frames with a normal
map, and `features/game/cat/clips.ts`/`poses.ts` define the animation clips (idle, walk, run, sit, sleep,
etc.) as pose sequences, not `AnimationClip`/skeletal data. There is **no quadruped rig, no GLB character
file, and no `AnimationMixer`** for the cat today. Before suggesting "use the model's quadruped rig" or
"confirm an animation clip is rigged for this model," check whether that's even the right mental model —
for the cat specifically, it almost never is. Coat/pattern/color are data (`features/game/cat/coat.ts`),
not separate assets; a new coat is a new settings object, not a new file.

If a future phase adds a real skinned/rigged cat model (GLB + `AnimationMixer`), this section needs a
rewrite to match — don't assume it's already true just because other Catopia docs once said so.

### World data is map-driven, not hand-coded

An area (the market street, Meowshore Beach) is a JSON document under `features/game/world/map/maps/`,
loaded and validated by `loadMap` (zod schema plus reachability/consistency checks) — see
`docs/phase3/MAP_FORMAT.md`. Scene geometry, collision, interactions, spawn point, walkable area, and the
camera preset all come from that data. Don't hand-code a new area's layout in TypeScript the way the
original market street was before Phase 3 — add map data and, if needed, new piece/prop types the loader
understands.

### Environment art is mostly code-built, not imported GLB kits

Terrain, buildings, trees, bushes, props, water, and the bridge/boat are built procedurally in code
(shaders and generated geometry — see `features/game/render/` and `docs/phase3/DETAIL_PLAN.md`), not
imported from a GLB asset pack. The Kenney Fantasy Town Kit pieces from early phases were largely
superseded by this code-built detailing. Before importing a new 3D asset, check `docs/ASSET_CATALOG.md`/
`docs/ASSET_LICENSES.md`/`docs/ASSET_COMPATIBILITY_REPORT.md` and consider whether a code-built piece
(consistent with the rest of the world) is actually the better fit, per `catopia-asset-manager`.

### Camera

Each map supplies its own camera preset (fov, pitch, distance, target, drift area) — read from map data,
not a single hardcoded constant (`stage-constants.ts`'s `CAMERA` is only the fallback for helpers/tests).
A follow camera glides to the target with easing and a little look-ahead; see `features/game/player/
follow-camera.ts` and `camera-director.ts` before building a new camera behavior.

### Performance and accessibility (established patterns — don't reinvent)

- Static pieces are merged by surface/material key after baking transforms, keeping draw calls low (the
  street went from ~510 to ~56 draw calls this way — see `docs/PROJECT_STATUS.md`'s Game Phase 1 entry).
  Follow that batching convention for new repeated geometry rather than one mesh per instance.
- A quality-tier governor (Full/Light/Minimal) steps down under sustained frame-time pressure and only
  trials stepping back up — see `features/game/quality/` conventions before adding a new expensive effect;
  gate it by tier rather than always-on.
- `window.__catopia` (dev always, production behind `?perf=1`) exposes frame stats, player state, and
  input — use it to verify behavior instead of trusting a screenshot alone.
- Respect the reduced-motion setting (ambient flicker/shimmer/idle-fidget off; player-requested motion
  stays on) and keep a non-WebGL fallback reachable.
- Verify loading, camera, collision, and interaction on desktop **and** a narrow mobile width before
  calling a change finished — screenshots or `window.__catopia` state, not an assumption.
