// The path a blade takes through a move, written the way a swordsman thinks about it: a few key moments, each saying where the grip is, where the blade points
// and how it is rolled (which way its edge faces). Between the keys the grip follows a smooth curve and the blade turns smoothly, so a slash is one sweeping
// arc and not a set of straight lines. Everything is in the fighter's own frame: x to his left, y up, z forward, origin on the ground beneath him.
import { Matrix4, Quaternion, Vector3 } from "three";
import { EASES, type EaseName } from "./clip";
import { DEG } from "./pose";
import type { SwordTarget } from "./arm-ik";

export type Triple = readonly [number, number, number];

export interface SwordKey {
  /** The frame (60 to the second) of the move this key is at. */
  f: number;
  grip: Triple;
  /** Where the blade points (degrees): yaw turns it toward his left, pitch raises its tip; and roll turns the flat about the blade (0: the flat faces his
   * left and the edges are above and below, ready to cut up or down; 90: the flat faces up, edges to the sides, ready to cut across). */
  yaw: number;
  pitch: number;
  roll: number;
  /** The ease of the stretch arriving at this key (see the clip builder). */
  ease?: EaseName;
  /** Which way the elbow bulges at this key, if it should differ from the default. */
  pole?: Triple;
}

/** The sword's orientation for a yaw, pitch and roll, as a rotation taking the sword's own axes (X guard, Y blade, Z flat) into the fighter's frame. */
export function swordRotation(yaw: number, pitch: number, roll: number, out = new Quaternion()): Quaternion {
  const y = yaw * DEG;
  const p = pitch * DEG;
  const r = roll * DEG;
  const blade = new Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
  // The flat's direction at no roll: level, square to the blade's heading.
  const level = new Vector3(Math.cos(y), 0, -Math.sin(y));
  const flat = level.clone().multiplyScalar(Math.cos(r)).addScaledVector(new Vector3().crossVectors(blade, level), Math.sin(r));
  const guard = new Vector3().crossVectors(blade, flat);
  return out.setFromRotationMatrix(new Matrix4().makeBasis(guard, blade, flat));
}

/** The direction the blade points, for a rotation made by `swordRotation`. */
export const bladeOf = (rot: Quaternion, out = new Vector3()): Vector3 => out.set(0, 1, 0).applyQuaternion(rot);

// ---------------------------------------------------------------------------------------------------------------------------------- quaternion helpers

/** The same curve on the four components of aligned rotations, renormalised: smooth through every key, with none of the wandering a log-and-exp spline does on long turns. */
function catmullQ(q0: Quaternion, q1: Quaternion, q2: Quaternion, q3: Quaternion, u: number, out: Quaternion): Quaternion {
  const u2 = u * u;
  const u3 = u2 * u;
  const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
  return out.set(f(q0.x, q1.x, q2.x, q3.x), f(q0.y, q1.y, q2.y, q3.y), f(q0.z, q1.z, q2.z, q3.z), f(q0.w, q1.w, q2.w, q3.w)).normalize();
}

/** A uniform Catmull-Rom curve through p1 and p2 (p0 and p3 shape the ends). */
function catmull(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, u: number, out: Vector3): Vector3 {
  const u2 = u * u;
  const u3 = u2 * u;
  const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
  return out.set(f(p0.x, p1.x, p2.x, p3.x), f(p0.y, p1.y, p2.y, p3.y), f(p0.z, p1.z, p2.z, p3.z));
}

// ---------------------------------------------------------------------------------------------------------------------------------------- the path

export class SwordPath {
  private readonly pos: Vector3[];
  private readonly quat: Quaternion[];
  private readonly pole: (Vector3 | undefined)[];

  constructor(readonly keys: readonly SwordKey[]) {
    if (keys.length === 0) throw new Error("A sword path needs at least one key");
    for (let i = 1; i < keys.length; i++) if (keys[i].f <= keys[i - 1].f) throw new Error(`Sword keys must run forward in time (frame ${keys[i].f})`);
    this.pos = keys.map((k) => new Vector3(...k.grip));
    this.quat = keys.map((k) => swordRotation(k.yaw, k.pitch, k.roll));
    // Neighbouring rotations are kept on the same side of the sphere so the shorter way round is always taken.
    for (let i = 1; i < this.quat.length; i++) if (this.quat[i].dot(this.quat[i - 1]) < 0) this.quat[i].set(-this.quat[i].x, -this.quat[i].y, -this.quat[i].z, -this.quat[i].w);
    this.pole = keys.map((k) => (k.pole ? new Vector3(...k.pole) : undefined));
  }

  get lastFrame(): number {
    return this.keys[this.keys.length - 1].f;
  }

  /** The target at a frame (fractions of a frame are fine); before the first key and after the last the sword rests on that key. */
  sample(frame: number, out: SwordTarget): SwordTarget {
    const keys = this.keys;
    const n = keys.length;
    let i = 0;
    let u = 0;
    if (frame >= keys[n - 1].f) i = n - 1;
    else if (frame > keys[0].f) {
      while (i < n - 2 && keys[i + 1].f <= frame) i++;
      const span = keys[i + 1].f - keys[i].f;
      u = EASES[keys[i + 1].ease ?? "smooth"]((frame - keys[i].f) / span);
    }
    if (u <= 0) {
      out.grip.copy(this.pos[i]);
      out.rot.copy(this.quat[i]);
      out.pole = this.pole[i];
      return out;
    }
    const a = Math.max(0, i - 1);
    const d = Math.min(n - 1, i + 2);
    catmull(this.pos[a], this.pos[i], this.pos[i + 1], this.pos[d], u, out.grip);
    catmullQ(this.quat[a], this.quat[i], this.quat[i + 1], this.quat[d], u, out.rot);
    out.rot.normalize();
    const pa = this.pole[i];
    const pb = this.pole[i + 1];
    out.pole = pa && pb ? new Vector3().lerpVectors(pa, pb, u) : (u < 0.5 ? pa : pb);
    return out;
  }
}

export const newTarget = (): SwordTarget => ({ grip: new Vector3(), rot: new Quaternion() });
