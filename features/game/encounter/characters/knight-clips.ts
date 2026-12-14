// The Forgotten Knight's animation library. Poses are keyed in degrees (see rig.ts for what each channel means) with the sword in his right hand.
// Locomotion and stance loops live here; the combat moves are in knight-moves.ts. Nothing here knows about game rules: it is pure motion.
import { ClipBuilder, type KeyPose, type Source } from "./clip";
import { along, arm, leg, merge, mirror, tailJoints } from "./clip-kit";
import type { Rig } from "./rig";
import { KNIGHT } from "./proportions";

const TAIL = tailJoints(KNIGHT.tailSegments);

/** The stance he stands in when nothing is happening: weight back, sword low in his right hand, shoulders heavy, a slow breath. */
function idle(rig: Rig): Source {
  const base = merge(
    leg("L", 5, -10, 3, 0),
    leg("R", -4, -7, 4, 6),
    arm("R", 6, 7, 10, -20),
    arm("L", 4, 11, 12, 0),
    { shoulderR: { z: -3 }, shoulderL: { z: -2 } },
  );
  return new ClipBuilder(rig, "idle")
    .key(0, merge(base, { hips: { py: -0.014, px: 0.008, y: 3, z: 1 }, spine: { x: 4, y: -2, z: -1.5 }, chest: { x: 1.5, y: -2 }, neck: { x: 4 }, head: { x: 5, y: 4 }, earL: { x: -4, z: 2 }, earR: { x: -2, z: 2 } }, along(TAIL, "x", 18, 1.4), along(TAIL, "y", 10, 1.2)))
    .key(1.9, merge(base, { hips: { py: 0.004, px: -0.008, y: -3, z: -1 }, spine: { x: 2, y: 2, z: 1.5 }, chest: { x: 4, y: 2 }, neck: { x: 2 }, head: { x: 3, y: -4 }, earL: { x: 2, z: -1 }, earR: { x: -4, z: -2 } }, along(TAIL, "x", 10, 1.4), along(TAIL, "y", -10, 1.2)))
    .loop(3.8)
    .build();
}

interface GaitShape {
  /** Forward lean of the spine. */
  lean: number;
  /** How far the legs swing (forward at contact, back at toe-off). */
  swing: number;
  /** Knee bend while the foot is down and while it is recovering. */
  lift: number;
  knee: number;
  /** Hip bob (world units) and the twist of the shoulders against the hips (degrees). */
  bounce: number;
  twist: number;
  /** The free arm's swing and the sword arm's. */
  arms: number;
  /** How the sword is carried: over the shoulder (the run) or low at his side (the walk). */
  carry: "shoulder" | "low";
}

/**
 * A gait from four key poses of one stride (contact, down, pass, up) for the legs, mirrored for the other stride, with the torso, arms and head following
 * the stride as cosines: a forward lean, the shoulders twisting against the hips, the free arm swinging across, the sword arm held in, the head steady,
 * the tail streaming. One full cycle is two steps, and the clip's own `stride` is how far it carries him.
 */
function gait(rig: Rig, name: string, duration: number, g: GaitShape): Source {
  const legs: KeyPose[] = [
    // contact: the left foot lands ahead, the right is pushing off behind
    merge(leg("L", g.swing, -g.lift * 0.3, 2, 0), leg("R", -g.swing * 0.8, -g.knee * 0.4, 2, 18)),
    // down: the weight comes onto the left leg as it bends; the right knee starts to fold
    merge(leg("L", g.swing * 0.2, -g.lift, 2, 0), leg("R", -g.swing * 0.3, -g.knee * 0.85, 2, 36)),
    // pass: the left leg is under him, straight; the right knee comes through high
    merge(leg("L", -g.swing * 0.3, -g.lift * 0.25, 2, 6), leg("R", g.swing * 0.55, -g.knee, 2, 40)),
    // up: the left leg pushes off behind; the right reaches forward for its landing
    merge(leg("L", -g.swing * 0.85, -g.knee * 0.35, 2, 22), leg("R", g.swing * 0.95, -g.knee * 0.55, 2, 0)),
  ];
  const bob = [-0.6, -1, 0.1, 0.55];
  const b = new ClipBuilder(rig, name);
  const half = duration / 2;
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * duration;
    const psi = (i / 8) * Math.PI * 2;
    const c = Math.cos(psi);
    const lower = i < 4 ? legs[i] : mirror(legs[i - 4]);
    // arms oppose the legs: at contact (i = 0) the left leg is forward, so the left arm is back and the right arm forward
    const free = -g.arms * c;
    const swordArm = g.carry === "shoulder" ? arm("R", 18 + 3 * c, 5, 108, 50) : arm("R", 4 + g.arms * 0.3 * c, 8, 14, -20);
    const pose = merge(
      lower,
      arm("L", free, 12, 46 + 8 * c, 0),
      swordArm,
      {
        hips: { py: g.bounce * bob[i % 4], y: -g.twist * c },
        spine: { x: g.lean, y: g.twist * 0.55 * c },
        chest: { x: 1, y: g.twist * 1.05 * c },
        neck: { x: -g.lean * 0.5 },
        head: { x: -g.lean * 0.45, y: -g.twist * 0.6 * c },
        earL: { x: -8 - g.lean * 0.5 },
        earR: { x: -8 - g.lean * 0.5 },
      },
      along(TAIL, "x", 14 + g.lean * 1.1, 1.3),
      along(TAIL, "y", 14 * c, 1.2),
    );
    b.key(t, pose, "smooth");
  }
  return b.event(0, "footstepL").event(half, "footstepR").loop(duration).build();
}

export function buildKnightClips(rig: Rig): Record<string, Source> {
  const clips: Source[] = [
    idle(rig),
    gait(rig, "run", 0.46, { lean: 14, swing: 42, lift: 26, knee: 80, bounce: 0.05, twist: 9, arms: 38, carry: "shoulder" }),
    gait(rig, "walk", 0.98, { lean: 3, swing: 24, lift: 8, knee: 28, bounce: 0.02, twist: 5, arms: 16, carry: "low" }),
  ];
  return Object.fromEntries(clips.map((c) => [c.name, c]));
}
