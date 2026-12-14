// The skeleton both fighters share: a tree of joints with rest offsets, built into a real three.js Object3D hierarchy so forward kinematics (where is
// the sword's tip? where is the hand?) is just reading world matrices. The same joint names serve every character, so one clip library, one blender and
// one set of masks work for the knight and the sovereign, with each character's own proportions in its spec.
//
// How a pose's numbers read (degrees when authoring; the signs are fixed here so a clip never has to think about left and right):
//   flex  (x): positive swings the limb forward, bends the spine/neck/head forward, curls the tail upward.
//   turn  (y): positive turns toward the character's left (anticlockwise seen from above), the same for every joint.
//   tilt  (z): positive spreads a limb outward (away from the middle), leans spine/neck/head toward the character's left, tips an ear outward.
//   left/up/forward (px, py, pz): an offset from the joint's rest position, in its parent's frame (used on the root, the hips and the spine).
// The character faces +Z with +Y up, so its left is +X.
import { Euler, Matrix4, Object3D, Vector3 } from "three";
import { CHANNELS, PX, PY, PZ, RX, RY, RZ, type JointMask, type Pose } from "./pose";

export type Points = "up" | "down" | "back" | "none";
export type Side = "L" | "R" | "C";
/**
 * The order a joint's three rotations compose in. "YXZ" (turn, then flex, then tilt) suits the spine and head. A shoulder uses "XYZ", which puts its
 * gimbal lock where the arm is twisted a quarter turn about its own length, a pose it is almost never in, instead of where the arm points straight
 * ahead (a thrust), which it often is.
 */
export type EulerOrder = "YXZ" | "XYZ";

export interface JointSpec {
  name: string;
  parent: string | null;
  /** Where the joint rests, relative to its parent, in the parent's frame. */
  offset: readonly [number, number, number];
  /** Which way the bone runs from this joint to its child at rest; it fixes the signs of the authored rotations. */
  points: Points;
  side: Side;
  order?: EulerOrder;
}

export interface RigSpec {
  name: string;
  joints: readonly JointSpec[];
}

/** The signs that turn authored (flex, turn, tilt) into the Euler angles the joint's Object3D needs. */
export function jointSigns(points: Points, side: Side): [number, number, number] {
  switch (points) {
    case "down":
      return [-1, 1, side === "R" ? -1 : 1];
    case "up":
      return [1, 1, side === "R" ? 1 : -1];
    case "back":
      return [1, 1, 1];
    default:
      return [1, 1, 1];
  }
}

const scratchEuler = new Euler(0, 0, 0, "YXZ");
const scratchVec = new Vector3();

export class Rig {
  readonly spec: RigSpec;
  readonly count: number;
  readonly names: string[];
  readonly parents: Int16Array;
  readonly signs: Float32Array;
  readonly rest: Float32Array;
  readonly orders: EulerOrder[];
  readonly root: Object3D;
  readonly nodes: Object3D[];
  private readonly index = new Map<string, number>();

  constructor(spec: RigSpec) {
    this.spec = spec;
    this.count = spec.joints.length;
    this.names = spec.joints.map((j) => j.name);
    this.parents = new Int16Array(this.count);
    this.signs = new Float32Array(this.count * 3);
    this.rest = new Float32Array(this.count * 3);
    this.orders = spec.joints.map((j) => j.order ?? "YXZ");
    this.nodes = [];
    spec.joints.forEach((j, i) => {
      if (this.index.has(j.name)) throw new Error(`Rig ${spec.name}: joint ${j.name} is listed twice`);
      this.index.set(j.name, i);
      const parent = j.parent === null ? -1 : this.index.get(j.parent);
      if (parent === undefined) throw new Error(`Rig ${spec.name}: ${j.name} comes before its parent ${j.parent}`);
      this.parents[i] = parent;
      this.signs.set(jointSigns(j.points, j.side), i * 3);
      this.rest.set(j.offset, i * 3);
      const node = new Object3D();
      node.name = j.name;
      node.position.set(...j.offset);
      node.rotation.order = this.orders[i];
      this.nodes.push(node);
      if (parent >= 0) this.nodes[parent].add(node);
    });
    this.root = this.nodes[0];
  }

  /** The index of a joint; a name that is not in the rig is a bug in whatever asked, so it throws. */
  id(name: string): number {
    const i = this.index.get(name);
    if (i === undefined) throw new Error(`Rig ${this.spec.name} has no joint called ${name}`);
    return i;
  }

  has(name: string): boolean {
    return this.index.has(name);
  }

  node(name: string): Object3D {
    return this.nodes[this.id(name)];
  }

  /** Writes the pose into the joints' transforms and brings the world matrices up to date. */
  apply(pose: Pose): void {
    for (let j = 0; j < this.count; j++) {
      const o = j * CHANNELS;
      const s = j * 3;
      const node = this.nodes[j];
      scratchEuler.set(this.signs[s] * pose[o + RX], this.signs[s + 1] * pose[o + RY], this.signs[s + 2] * pose[o + RZ], this.orders[j]);
      node.quaternion.setFromEuler(scratchEuler);
      node.position.set(this.rest[s] + pose[o + PX], this.rest[s + 1] + pose[o + PY], this.rest[s + 2] + pose[o + PZ]);
    }
    this.root.updateMatrixWorld(true);
  }

  /** Where a point given in a joint's own frame is, in the rig root's frame. `out` is returned. */
  pointInRoot(joint: string | number, local: readonly [number, number, number], out: Vector3): Vector3 {
    const node = typeof joint === "number" ? this.nodes[joint] : this.node(joint);
    scratchVec.set(local[0], local[1], local[2]);
    // Walk up the chain without relying on the root being attached to a scene.
    const m = new Matrix4();
    const chain: Object3D[] = [];
    for (let n: Object3D | null = node; n; n = n.parent) {
      chain.push(n);
      if (n === this.root) break;
    }
    for (let i = chain.length - 1; i >= 0; i--) {
      chain[i].updateMatrix();
      m.multiply(chain[i].matrix);
    }
    return out.copy(scratchVec).applyMatrix4(m);
  }

  /** A mask that is 1 for the named joints (and everything below them, with `children`), 0 elsewhere. */
  mask(names: readonly string[], options: { children?: boolean; weight?: number } = {}): JointMask {
    const m = new Float32Array(this.count);
    const weight = options.weight ?? 1;
    for (const n of names) {
      const start = this.id(n);
      m[start] = weight;
      if (options.children) {
        for (let j = start + 1; j < this.count; j++) {
          let p = this.parents[j];
          while (p > start) p = this.parents[p];
          if (p === start) m[j] = weight;
        }
      }
    }
    return m;
  }
}

/** Combines masks by taking the larger weight per joint. */
export function unionMask(...masks: JointMask[]): JointMask {
  const out = new Float32Array(masks[0].length);
  for (const m of masks) for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], m[i]);
  return out;
}

/** 1 minus a mask. */
export function invertMask(m: JointMask): JointMask {
  return m.map((v) => 1 - v);
}
