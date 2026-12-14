// The Fallen Sovereign as a flat, side-on skeleton, the same kind of rig as the Knight's: x is the way she faces, y is up, rotation is z in degrees (positive
// swings a downward limb forward, leans the spine back, drops a rearward tail). She is taller and slimmer than he is, with a long arm that carries a staff (the
// joint called "sword", so the same arm solver serves both), a far arm that holds her orb, a heavy cloak, a curled tail and a trailing gown.
import { Rig, type JointSpec, type RigSpec } from "../characters/rig";

const j = (name: string, parent: string | null, x: number, y: number): JointSpec => ({ name, parent, offset: [x, y, 0], points: "none", side: "C" });

export const S_TAIL = ["tail1", "tail2", "tail3", "tail4", "tail5", "tail6"] as const;
export const S_CAPE = ["cape1", "cape2", "cape3", "cape4", "cape5", "cape6"] as const;
export const S_GOWN = ["gown1", "gown2", "gown3", "gown4"] as const;

/** Bone lengths, in world units. */
export const S_BONES = { thigh: 0.5, shin: 0.5, upper: 0.3, fore: 0.28, tail: 0.2, cape: 0.26, gown: 0.2 } as const;

export function sovereignRigSpec(): RigSpec {
  const joints: JointSpec[] = [
    j("root", null, 0, 0),
    j("hips", "root", 0, 1.1),
    j("chest", "hips", 0.0, 0.34),
    j("neck", "chest", 0.03, 0.3),
    j("head", "neck", 0.03, 0.14),
    j("upperF", "chest", -0.02, 0.2),
    j("foreF", "upperF", 0, -S_BONES.upper),
    j("handF", "foreF", 0, -S_BONES.fore),
    j("upperN", "chest", 0.02, 0.2),
    j("foreN", "upperN", 0, -S_BONES.upper),
    j("handN", "foreN", 0, -S_BONES.fore),
    // the staff: its origin is the grip, and the shaft runs along its own +x
    j("sword", "handN", 0, 0),
    j("thighF", "hips", -0.03, -0.04),
    j("shinF", "thighF", 0, -S_BONES.thigh),
    j("footF", "shinF", 0, -S_BONES.shin),
    j("thighN", "hips", 0.03, -0.04),
    j("shinN", "thighN", 0, -S_BONES.thigh),
    j("footN", "shinN", 0, -S_BONES.shin),
  ];
  let prev = "hips";
  S_TAIL.forEach((n, i) => {
    joints.push(j(n, prev, i === 0 ? -0.1 : -S_BONES.tail, i === 0 ? -0.04 : 0));
    prev = n;
  });
  prev = "chest";
  S_CAPE.forEach((n, i) => {
    joints.push(j(n, prev, i === 0 ? -0.1 : 0, i === 0 ? 0.22 : -S_BONES.cape));
    prev = n;
  });
  prev = "hips";
  S_GOWN.forEach((n, i) => {
    joints.push(j(n, prev, i === 0 ? -0.08 : 0, i === 0 ? -0.1 : -S_BONES.gown));
    prev = n;
  });
  return { name: "sovereign-sprite", joints };
}

export const createSovereignRig = (): Rig => new Rig(sovereignRigSpec());

/** The staff, in its own frame: a long shaft with its head (a ring of spikes holding a crystal) at the end. */
export const STAFF = { pommel: -0.4, hitStart: 0.25, head: 1.62, tip: 1.78 } as const;
