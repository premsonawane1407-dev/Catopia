// Shorthands for writing key poses, shared by every clip library. A pose is a dictionary of joints; these helpers fill in the joints that always go
// together (a leg's thigh, shin and foot) so a clip says what the leg does and the foot stays flat on its own.
import type { KeyPose } from "./clip";

export type Side = "L" | "R";

/**
 * A leg. `thigh` swings it forward (degrees), `shin` bends the knee (negative bends it: the foot goes back), `spread` opens it outward, and the foot is
 * turned to stay level with the ground unless `heel` lifts the heel (positive) or drops the toes. `turn` rotates the whole leg outward/inward about its axis.
 */
export function leg(side: Side, thigh: number, shin: number, spread = 0, heel = 0, turn = 0): KeyPose {
  return {
    [`thigh${side}`]: { x: thigh, z: spread, y: turn },
    [`shin${side}`]: { x: shin },
    [`foot${side}`]: { x: -(thigh + shin) - heel },
  };
}

/** An arm: shoulder swing (forward), tilt (outward), elbow bend (positive bends the forearm forward and up), and the wrist. */
export function arm(side: Side, swing: number, spread: number, elbow: number, wrist = 0, turn = 0): KeyPose {
  return {
    [`upperArm${side}`]: { x: swing, z: spread, y: turn },
    [`forearm${side}`]: { x: elbow },
    [`hand${side}`]: { x: wrist },
  };
}

/** Mirrors a pose left to right: swaps the sides, and flips turns and tilts so the mirrored move is the true reflection. */
export function mirror(pose: KeyPose): KeyPose {
  const out: KeyPose = {};
  for (const [joint, ch] of Object.entries(pose)) {
    const m = joint.endsWith("L") ? `${joint.slice(0, -1)}R` : joint.endsWith("R") ? `${joint.slice(0, -1)}L` : joint;
    const limb = joint.endsWith("L") || joint.endsWith("R");
    out[m] = {
      ...ch,
      y: ch.y === undefined ? undefined : -ch.y,
      // a left-right pair keeps "outward" meaning outward; a central joint tilting left now tilts right
      z: ch.z === undefined ? undefined : limb ? ch.z : -ch.z,
      px: ch.px === undefined ? undefined : -ch.px,
    };
  }
  return out;
}

/** Combines poses; later ones win for any joint's channel they set. */
export function merge(...poses: KeyPose[]): KeyPose {
  const out: KeyPose = {};
  for (const pose of poses) {
    for (const [joint, ch] of Object.entries(pose)) out[joint] = { ...out[joint], ...ch };
  }
  return out;
}

/** The same key for several joints: spreads `amount` along a chain (a tail, a spine) from `first` to `last` by `curve` (1 even, more than 1 weighted to the tip). */
export function along(joints: readonly string[], channel: "x" | "y" | "z", total: number, curve = 1): KeyPose {
  const out: KeyPose = {};
  const weights = joints.map((_, i) => Math.pow((i + 1) / joints.length, curve));
  const sum = weights.reduce((a, b) => a + b, 0);
  joints.forEach((j, i) => (out[j] = { [channel]: (total * weights[i]) / sum }));
  return out;
}

export const tailJoints = (n: number): string[] => Array.from({ length: n }, (_, i) => `tail${i + 1}`);
