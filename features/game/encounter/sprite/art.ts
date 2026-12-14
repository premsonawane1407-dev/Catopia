// Cut-out characters made from the user's concept paintings. The slicer (scripts/art/slice.cjs) writes a manifest of the parts of a painting and the joints they hang
// from, in the painting's own pixels; this turns that into a skeleton in world units (the same `Rig` the clips, blender and animator already use) and reads the
// things the game needs off it: where the sword is, how long the leg bones are. Pure: no three.js objects beyond what `Rig` builds, and no image decoding.
import type { JointSpec, Rig, RigSpec } from "../characters/rig";

export interface ArtJoint {
  name: string;
  parent: string | null;
  /** Where the joint is in the painting, in art pixels (y down). */
  at: [number, number];
}

export interface ArtPart {
  name: string;
  joint: string;
  /** Front-to-back order: higher is in front. */
  z: number;
  /** The part's top-left corner in the painting, its size, and where it is in the atlas (all art pixels). */
  at: [number, number];
  size: [number, number];
  atlas: [number, number];
  /** Degrees anticlockwise the part is turned about its joint so that, with the joint at rest, it points along +x (the sword). */
  rest?: number;
}

export interface ArtManifest {
  name: string;
  size: [number, number];
  atlas: { file: string; size: [number, number] };
  /** World units per art pixel. */
  scale: number;
  /** The middle of the feet, on the floor, in art pixels. */
  root: [number, number];
  /** A chain of joints a cloth part follows; `offset` is how far (art pixels) the part's middle is from the chain, for two cloaks on one chain. */
  chains: { part: string; joints: string[]; offset?: number }[];
  joints: ArtJoint[];
  parts: ArtPart[];
  /** The sword in art pixels: the grip, the guard, the tip of the blade and the end of the hilt, and the angle (degrees anticlockwise from forward) the blade points at in the painting. */
  /** Where a weapon that is not in the painting extends, along the sword joint's +x, in units, and the angle it hangs at at rest. */
  weapon?: { start: number; tip: number; restAngle: number };
  /** The orb in a hand: the joint it follows, its middle in art pixels and its radius. */
  orb?: { joint: string; centre: [number, number]; radius: number };
  sword?: { grip: [number, number]; guard: [number, number]; tip: [number, number]; pommel: [number, number]; restAngle: number };
}

/** A point of the painting in the skeleton's units (x forward, y up, the floor at zero). */
export const artUnits = (m: ArtManifest, x: number, y: number): [number, number] => [(x - m.root[0]) * m.scale, (m.root[1] - y) * m.scale];

/** The skeleton: each joint's offset from its parent is the difference of their places in the painting, in units. */
export function artRigSpec(m: ArtManifest): RigSpec {
  const at = new Map(m.joints.map((j) => [j.name, j.at] as const));
  const joints: JointSpec[] = m.joints.map((j) => {
    const parent = j.parent ? at.get(j.parent)! : null;
    const offset: [number, number, number] = parent ? [(j.at[0] - parent[0]) * m.scale, -(j.at[1] - parent[1]) * m.scale, 0] : [0, 0, 0];
    return { name: j.name, parent: j.parent, offset, points: "none", side: "C" };
  });
  return { name: `${m.name}-art`, joints };
}

/** The distance between two joints, in units. */
export function artLength(m: ArtManifest, a: string, b: string): number {
  const ja = m.joints.find((j) => j.name === a)!.at;
  const jb = m.joints.find((j) => j.name === b)!.at;
  return Math.hypot(ja[0] - jb[0], ja[1] - jb[1]) * m.scale;
}

/** Where a joint is relative to another, in units (x forward, y up). */
export function artOffset(m: ArtManifest, from: string, to: string): [number, number] {
  const a = m.joints.find((j) => j.name === from)!.at;
  const b = m.joints.find((j) => j.name === to)!.at;
  return [(b[0] - a[0]) * m.scale, -(b[1] - a[1]) * m.scale];
}

/** The sword's segment for hit volumes: from a little beyond the guard to the tip, along the sword joint's own +x (the grip is its origin). */
export function artBladeSegment(m: ArtManifest): (rig: Rig) => { a: [number, number]; b: [number, number] } {
  const s = m.sword;
  if (!s) throw new Error(`${m.name} has no sword`);
  // measured along the blade from the grip (the sword joint's origin): the segment starts a little beyond the guard and ends at the tip
  const start = Math.hypot(s.guard[0] - s.grip[0], s.guard[1] - s.grip[1]) * m.scale + 0.05;
  const tip = Math.hypot(s.tip[0] - s.grip[0], s.tip[1] - s.grip[1]) * m.scale;
  return (rig) => {
    const e = rig.nodes[rig.id("sword")].matrixWorld.elements;
    const at = (x: number): [number, number] => [e[0] * x + e[12], e[1] * x + e[13]];
    return { a: at(start), b: at(tip) };
  };
}

/** The hit segment of a weapon that is not in the painting: the stretch of the sword joint's +x axis the manifest names. */
export function artWeaponSegment(m: ArtManifest): (rig: Rig) => { a: [number, number]; b: [number, number] } {
  const w = m.weapon;
  if (!w) throw new Error(`${m.name} has no weapon`);
  return (rig) => {
    const e = rig.nodes[rig.id("sword")].matrixWorld.elements;
    const at = (x: number): [number, number] => [e[0] * x + e[12], e[1] * x + e[13]];
    return { a: at(w.start), b: at(w.tip) };
  };
}
