// The Knight as a flat, side-on skeleton. It is the same `Rig` the 3D fighters use (so the clip builder, the blender and the animator are all reused), but
// its joints lie in one plane: x is the way he faces, y is up, and the only rotation that matters is z (degrees; positive turns anticlockwise on screen, which
// swings a downward limb forward, leans a standing spine BACK, and drops a rearward tail). Offsets are in world units, so one unit is about a metre.
import { Rig, type JointSpec, type RigSpec } from "../characters/rig";

const j = (name: string, parent: string | null, x: number, y: number): JointSpec => ({ name, parent, offset: [x, y, 0], points: "none", side: "C" });

export const TAIL_JOINTS = ["tail1", "tail2", "tail3", "tail4", "tail5"] as const;
export const CAPE_JOINTS = ["cape1", "cape2", "cape3", "cape4", "cape5"] as const;
export const SCARF_JOINTS = ["scarf1", "scarf2", "scarf3"] as const;

/** Bone lengths, in world units. */
export const BONES = { thigh: 0.4, shin: 0.4, upper: 0.27, fore: 0.25, tail: 0.15, cape: 0.21, scarf: 0.1 } as const;

export function knightRigSpec(): RigSpec {
  const joints: JointSpec[] = [
    j("root", null, 0, 0),
    j("hips", "root", 0, 0.9),
    j("chest", "hips", 0.02, 0.26),
    j("neck", "chest", 0.04, 0.2),
    j("head", "neck", 0.02, 0.12),
    // the arm on the far side (drawn behind him) and the sword arm on the near side (drawn in front)
    j("upperF", "chest", -0.02, 0.16),
    j("foreF", "upperF", 0, -BONES.upper),
    j("handF", "foreF", 0, -BONES.fore),
    j("upperN", "chest", 0.02, 0.16),
    j("foreN", "upperN", 0, -BONES.upper),
    j("handN", "foreN", 0, -BONES.fore),
    // the sword: its origin is the grip, and the blade runs along its own +x
    j("sword", "handN", 0, 0),
    j("thighF", "hips", -0.03, -0.04),
    j("shinF", "thighF", 0, -BONES.thigh),
    j("footF", "shinF", 0, -BONES.shin),
    j("thighN", "hips", 0.03, -0.04),
    j("shinN", "thighN", 0, -BONES.thigh),
    j("footN", "shinN", 0, -BONES.shin),
  ];
  let prev = "hips";
  TAIL_JOINTS.forEach((n, i) => {
    joints.push(j(n, prev, i === 0 ? -0.1 : -BONES.tail, i === 0 ? -0.02 : 0));
    prev = n;
  });
  prev = "chest";
  CAPE_JOINTS.forEach((n, i) => {
    joints.push(j(n, prev, i === 0 ? -0.09 : 0, i === 0 ? 0.15 : -BONES.cape));
    prev = n;
  });
  prev = "neck";
  SCARF_JOINTS.forEach((n, i) => {
    joints.push(j(n, prev, i === 0 ? -0.05 : -BONES.scarf, i === 0 ? -0.01 : 0));
    prev = n;
  });
  return { name: "knight-sprite", joints };
}

export const createKnightRig = (): Rig => new Rig(knightRigSpec());

/** The sword, in its own frame: the grip behind the origin, the guard at it, the blade ahead. */
export const SWORD = { pommel: -0.15, guard: 0.0, bladeStart: 0.05, tip: 1.02, halfWidth: 0.058 } as const;
