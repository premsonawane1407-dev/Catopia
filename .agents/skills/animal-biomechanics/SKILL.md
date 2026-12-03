---
name: animal-biomechanics
description: Feline anatomy and locomotion reference — joint structure, gait theory, weight distribution, and what makes a cat read as a living animal rather than a mechanical character. Use before designing or reviewing any cat pose, gait, jump, or idle behavior in Catopia, whether procedural (today's pipeline) or a future skinned/rigged model.
---

# Animal biomechanics — feline reference

This is anatomy and physics knowledge, independent of how it gets implemented. `feline-animation` covers
Catopia's current procedural pipeline specifically; this skill is what any implementation — today's
pose/ray-cast system, or a future skeletal rig — needs to get right to read as a real cat.

## Skeletal structure that matters for posing

- **Front leg**: shoulder (no collarbone locking it to the ribcage — the whole shoulder blade slides and
  rotates against the torso, giving the reach a human shoulder doesn't have) → elbow (points *backward*,
  opposite a human elbow) → **wrist** (the joint partway down what looks like the "lower leg" — this is a
  wrist, not a second knee) → paw. A front leg that bends only at one obvious hinge is missing the wrist
  break that makes a reaching or braced-landing paw read correctly.
- **Hind leg**: hip → knee (points forward, like a human knee) → **hock** (the backward-pointing joint
  partway down — anatomically an ankle, not a knee; this is what makes a cat's hind leg silhouette read as
  "digitigrade" rather than human) → paw. The hock is the single most important joint to get right in a
  side-view silhouette — an undifferentiated hind leg reads as generic/robotic immediately.
- **Spine**: far more flexible than a human spine, especially in flexion/extension (the arch-and-stretch
  that powers a bound) and in the lumbar region. A cat's stride length and jump power come substantially
  from spine flex, not just leg extension — a gait built from rigid-spine leg movement alone will look
  stiff no matter how correct the leg joints are.
- **Pelvis**: rotates and tilts with the hind-leg stride (not locked level), especially at a run — this is
  part of what gives a galloping gait its rolling, propulsive look rather than a marching one.
- **Tail**: a true counterbalance and communication organ, not a passive decoration. It counter-rotates
  against spine/shoulder twist during turns, extends for balance during fast direction changes and jumps,
  curls at rest, and its carriage communicates state (low/tucked = cautious, up = confident/greeting,
  puffed = startled). A tail that doesn't react to the body's own motion is the single fastest way to make
  an otherwise-good cat animation read as lifeless.

## Weight and ground contact

- Front legs typically bear more static weight than hind legs (a cat standing still leans slightly
  forward); hind legs are the primary *propulsive* source (jumps, sprints) despite bearing less static
  load. Pose/animate accordingly — a pushing-off pose should load the hind legs, a standing/braking pose
  should load the front.
- A planted paw does not slide relative to the ground during its stance phase — see `feline-animation`'s
  gait-check discipline for how Catopia verifies this as data, not just by eye.
- Body bounce (vertical oscillation of the torso) is tied to footfall timing, not a separate sine wave on
  a different clock — it should peak and trough in sync with weight transfer between legs, not drift out
  of phase as speed changes.

## Gait cycles

- **Walk**: always at least two, usually three, feet on the ground at once (a diagonal-support gait — a
  front and the opposite hind leg move together). No airborne phase.
- **Trot**: diagonal pairs move together (front-left + hind-right, then front-right + hind-left), with a
  brief moment of suspension between beats at faster trots.
- **Run/gallop**: an asymmetrical gait with a clear airborne (flight) phase where no paw touches the
  ground, hind legs reaching past the front legs' prior position at full extension, and the spine flexing
  through a full arch-to-stretch cycle each stride.
- **Turning**: a turning cat leads with the head/shoulders, the spine curves through the turn, and the
  tail counter-swings to the outside of the turn — a turn animated as "same gait cycle, different facing"
  without any spine curve or tail counter-motion reads as sliding rather than turning.
- **Jump**: crouch/load (weight shifts back and down, spine compresses) → push-off (hind-leg-dominant
  extension) → rising arc with the spine extended → a tucked or extended posture at apex depending on the
  jump's purpose (tucked for height, extended/reaching for distance) → descent → landing (front paws or a
  braced four-point landing first, absorbing through flexed wrists/elbows and a compressing spine, never
  a rigid stuck landing) → a brief recovery crouch before the next action. See `feline-animation` for how
  Catopia's `features/game/player/air.ts` implements exactly this sequence from real physics rather than
  a fixed animation clock.

## Idle and rest behaviors

- **Sitting**: hind legs folded under, weight on the haunches and front paws, tail typically wrapped
  around the front paws or to one side — not a simple "crouch" pose with the same leg geometry as standing.
- **Lying down / loaf position**: body lowered, legs tucked under or folded to the side, often with paws
  tucked invisibly under the chest (the "loaf"), tail wrapped around the body.
- **Sleeping**: fully relaxed — looser joint angles than the awake idle poses, slower/deeper breathing
  motion if breathing is animated at all, eyes closed, ears relaxed (not pricked/alert).
- A cat is rarely perfectly still even at rest: breathing motion, ear twitches, tail-tip flicks, and
  occasional blinks keep an idle pose alive. A frozen idle pose reads as "paused," not "resting."

## Common mistakes that break the illusion

- Sliding/skating paws (a planted foot moving relative to the ground it's "standing" on).
- A rigid spine during turns, jumps, or fast gaits (the single biggest "robotic" tell).
- A static or merely swinging-on-a-fixed-arc tail that never reacts to the body's actual motion.
- Knees and hocks bending the wrong direction, or a hind leg animated with front-leg (elbow/wrist) joint
  logic or vice versa.
- Abrupt transitions between poses/clips with no blending — a real animal's motion is continuous.
- Landing a jump with no compression/absorption, or launching with no anticipatory crouch.
- An idle pose that is perfectly static rather than subtly alive.
