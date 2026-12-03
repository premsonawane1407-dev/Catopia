---
name: feline-animation
description: Catopia's procedural cat animation pipeline — pose/gait system, clip conventions, quality verification, and the project's own hard-won walk/run/jump refinements. Use when adding or changing any cat pose, clip, or gait in features/game/cat/ or features/game/player/, or reviewing cat animation quality.
---

# Catopia feline animation

Read `animal-biomechanics` first for *why* a cat moves the way it does; this skill is *how Catopia
implements it* today, plus the specific lessons already learned the hard way — don't re-derive them.

## The pipeline is pose data, not skeletal animation

There is no skeleton, no `AnimationMixer`, no GLB rig for the cat (see `catopia-3d-world-builder`).
Instead:

- `features/game/cat/model.ts` defines the cat as posed primitives (`BodyJoint`, `HeadJoint`, `LegPose`
  per `LegName` — `FL`/`FR`/`HL`/`HR`) in sprite-pixel model space, y-up, +z = facing direction.
- `features/game/cat/poses.ts` builds a `Pose` for any clip at any frame; walk/run come from a `Gait`
  (stride length, per-leg stance timing) rather than hand-keyed frames, so foot-planting is a *property of
  the data*, not something an animator has to get right by eye each time. Other clips are hand-set key
  poses blended with `lerpPose`.
- `features/game/cat/clips.ts` defines the clip list, frame counts, and `VIEW_ELEVATION_DEG`/direction
  handling (8 headings from one model — never mirror a patterned coat's sides, since a real coat pattern
  doesn't flip when the cat turns).
- `features/game/cat/render.ts` ray-casts the posed primitives into flat-toned sprite frames plus a normal
  map, in `CAT_FRAME_PX`-relative sprite-pixel dimensions (currently 72×60 — a pose is only valid if no
  part of it reaches the frame edge; there is a test for this).
- `features/game/player/stride.ts` converts a gait's ground stride into on-screen stride depending on
  viewing/camera pitch (`footDepthScale`, `strideFactor`) — **walk and run play by distance traveled, not
  by time**, so feet stay planted at any speed. Don't add a time-based animation advance for locomotion
  clips; it will immediately reintroduce foot sliding.
- `features/game/player/air.ts` implements jump as a small physics simulation (gravity, launch speed
  derived from the target height, frame chosen from actual vertical speed/height) rather than a fixed
  animation clock — crouch → push-off → rise → tucked top → fall → brace → landing → recovery, matching
  `animal-biomechanics`' jump sequence for real. A jump "kind" (hop/standard/vertical/long) is a row in
  `air.ts`'s `KINDS` table, picked by the actual situation (running or not, platform height ahead), not a
  hardcoded per-button clip.

## Verification is data, not just eyeballing

- `features/game/cat/gait-check.ts` checks walk/run as facts about the pose data: a planted paw must move
  back by exactly the body's travel distance for that frame (zero tolerance for drift in the underlying
  data — the ~1.7–3.3 px drift seen in the *rendered* sprite is a sampling artifact of only having 8
  discrete frames, not a flaw in the gait math; see `docs/phase2/walk/CONTACT-ANALYSIS.md` for the full
  breakdown before assuming a visible drift is a bug to fix in the gait itself), every leg must be able to
  reach its assigned foot position (no joint asked to exceed its own length), and a gallop's flight frames
  (no paw planted) are reported explicitly rather than treated as an error.
- `features/game/cat/quality.ts` ports the pixel-art-studio rubric's well-defined checks to TypeScript
  (stray pixels, palette size/cap, connected-silhouette check, pillow-shading detection, **mass
  steadiness** — how much a clip's silhouette "mass" wobbles frame to frame, under 0.05 full marks, over
  0.15 a fail) since Python isn't available in this environment to run the skill's own scorer. Run this
  (or read `docs/phase2/quality-report.json`) before calling a new or changed clip done. A one-way pose
  transition (sit-down, lie-down) is *expected* to exceed the mass-steadiness threshold, since the
  silhouette genuinely changes shape — don't chase that number down for those clips; a steady-state
  locomotion clip exceeding it (the run's 0.151–0.165, just over budget) is a known, documented
  compromise, not a target to silently accept for a *new* clip.

## Established conventions, don't rediscover them

- **Far-leg darkening**: legs on the far side of the body from the camera render one tone darker — cheap,
  real depth cue; apply it consistently to new poses/angles.
- **Body bounce tied to footfalls**: vertical bounce amplitude and timing come from the gait's own stance
  phases (see `animal-biomechanics`' weight/ground-contact section), not an independent cycle.
- **Hock/wrist articulation**: the walk refinement work explicitly added a swing that folds and reaches
  through the hind hock and front wrist (see `docs/phase2/walk/README.md`) — any new gait or pose work
  should show the same joint-specific folding, not a straight-leg swing.
- **Stopping**: the cat currently snaps to idle when movement input stops mid-stride (flat sprites can't
  blend mid-pose into a stopping step) — this is a documented, accepted compromise
  (`docs/PROJECT_STATUS.md`'s "Known compromises"), not a bug to silently fix as a side effect of
  unrelated work. If you *are* asked to fix it, it needs a dedicated stopping-step clip, not a blend hack.
- **Foot lock**: `/play?footlock=0..1` trades visual foot-planting precision for the body stepping
  slightly off its path with the frame rate — it exists because 8 discrete frames cannot both plant a paw
  with zero drift *and* keep the body on a perfectly smooth path. Know this tradeoff exists
  (`docs/phase2/walk/CONTACT-ANALYSIS.md`) before "fixing" perceived foot slide by other means.
- **Coat is data, not geometry**: a new coat (pattern + colors) is an entry in `features/game/cat/coat.ts`,
  never a new model or new sprite art — the ray-caster produces every coat from the same posed primitives.

## Before calling cat animation work done

1. Run `gait-check` (or its test) for any new/changed walk or run gait.
2. Run the quality rubric (`quality.ts` or the recorded report) and compare against the existing per-coat
   numbers in `docs/phase2/quality-report.json` — a large regression needs an explanation, not a shrug.
3. Visually verify in the running game (not just frame sheets) — see the `game-qa`/`catopia-game-qa` skill
   for how Catopia actually does this (dispatched input events, `window.__catopia` state, captures), and
   `docs/PROJECT_STATUS.md`'s own repeated "not checked: watched in motion by a person" caveat — don't
   claim a gait "looks natural" from static frames or test-passing alone.
4. If the change affects frame count, frame size, or clip names, update `features/game/cat/clips.ts` and
   re-run the edge-touch test — a pose reaching the sprite frame's edge is a hard failure, not a warning.
