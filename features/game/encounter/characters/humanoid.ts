// The skeleton of an upright cat: a spine and neck, a big head with two ears, two arms ending in hands, two legs ending in feet, and a tail of linked
// segments. Each fighter gives its own proportions; the joint names and order are the same, so the clip library, masks and blender serve both.
import type { JointSpec, RigSpec } from "./rig";

export interface Proportions {
  name: string;
  /** Sole to ankle, ankle to knee, knee to hip. */
  ankle: number;
  shin: number;
  thigh: number;
  /** Half the distance between the hip joints. */
  hipHalf: number;
  /** Hips to waist, waist to chest, chest to the base of the neck, the neck. */
  hipsToSpine: number;
  spine: number;
  chest: number;
  neck: number;
  /** Half the distance between the shoulder joints, and how far above the chest joint they sit. */
  shoulderHalf: number;
  shoulderUp: number;
  upperArm: number;
  forearm: number;
  hand: number;
  /** Where the ears rise from the head joint (half spacing, up, back). */
  earHalf: number;
  earUp: number;
  earBack: number;
  tailSegments: number;
  tailSegment: number;
  /** Where the tail leaves the hips (up, back). */
  tailRootUp: number;
  tailRootBack: number;
}

/** The names of the joints, in the order they appear in every humanoid rig. */
export function humanoidJointNames(tailSegments: number): string[] {
  const names = [
    "root", "hips", "spine", "chest", "neck", "head", "earL", "earR",
    "shoulderL", "upperArmL", "forearmL", "handL", "shoulderR", "upperArmR", "forearmR", "handR",
    "thighL", "shinL", "footL", "thighR", "shinR", "footR",
  ];
  for (let i = 1; i <= tailSegments; i++) names.push(`tail${i}`);
  return names;
}

export function humanoidSpec(p: Proportions): RigSpec {
  const j = (name: string, parent: string | null, offset: [number, number, number], points: JointSpec["points"], side: JointSpec["side"], order?: JointSpec["order"]): JointSpec => ({ name, parent, offset, points, side, order });
  const legLength = p.ankle + p.shin + p.thigh;
  const joints: JointSpec[] = [
    j("root", null, [0, 0, 0], "none", "C"),
    j("hips", "root", [0, legLength, 0], "up", "C"),
    j("spine", "hips", [0, p.hipsToSpine, 0], "up", "C"),
    j("chest", "spine", [0, p.spine, 0], "up", "C"),
    j("neck", "chest", [0, p.chest, 0], "up", "C"),
    j("head", "neck", [0, p.neck, 0], "up", "C"),
    j("earL", "head", [p.earHalf, p.earUp, -p.earBack], "up", "L"),
    j("earR", "head", [-p.earHalf, p.earUp, -p.earBack], "up", "R"),
  ];
  for (const side of ["L", "R"] as const) {
    const s = side === "L" ? 1 : -1;
    joints.push(
      j(`shoulder${side}`, "chest", [s * p.shoulderHalf, p.shoulderUp, 0], "up", side),
      j(`upperArm${side}`, `shoulder${side}`, [s * 0.02, 0, 0], "down", side, "XYZ"),
      j(`forearm${side}`, `upperArm${side}`, [0, -p.upperArm, 0], "down", side),
      j(`hand${side}`, `forearm${side}`, [0, -p.forearm, 0], "down", side),
    );
  }
  for (const side of ["L", "R"] as const) {
    const s = side === "L" ? 1 : -1;
    joints.push(
      j(`thigh${side}`, "hips", [s * p.hipHalf, 0, 0], "down", side),
      j(`shin${side}`, `thigh${side}`, [0, -p.thigh, 0], "down", side),
      j(`foot${side}`, `shin${side}`, [0, -p.shin, 0], "down", side),
    );
  }
  for (let i = 1; i <= p.tailSegments; i++) {
    joints.push(j(`tail${i}`, i === 1 ? "hips" : `tail${i - 1}`, i === 1 ? [0, p.tailRootUp, -p.tailRootBack] : [0, 0, -p.tailSegment], "back", "C"));
  }
  return { name: p.name, joints };
}

/** The groups of joints the blender masks use, by name, for any humanoid rig. */
export const GROUPS = {
  /** Everything above the hips. */
  upper: ["spine"],
  armR: ["shoulderR"],
  armL: ["shoulderL"],
  legs: ["thighL", "thighR"],
  head: ["neck"],
  tail: ["tail1"],
  ears: ["earL", "earR"],
} as const;
