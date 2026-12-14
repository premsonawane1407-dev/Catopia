// Small vector and angle helpers for the combat simulation. Plain objects, no three.js, so the simulation runs (and is tested) without a renderer.
// World axes match the game: +Y up, the floor is the XZ plane, and a facing angle of 0 looks along +Z (positive turns toward +X, the character's left).
export interface V3 {
  x: number;
  y: number;
  z: number;
}

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const copy = (a: V3, out: V3 = v3()): V3 => ((out.x = a.x), (out.y = a.y), (out.z = a.z), out);
export const add = (a: V3, b: V3, out: V3 = v3()): V3 => ((out.x = a.x + b.x), (out.y = a.y + b.y), (out.z = a.z + b.z), out);
export const sub = (a: V3, b: V3, out: V3 = v3()): V3 => ((out.x = a.x - b.x), (out.y = a.y - b.y), (out.z = a.z - b.z), out);
export const scale = (a: V3, k: number, out: V3 = v3()): V3 => ((out.x = a.x * k), (out.y = a.y * k), (out.z = a.z * k), out);
export const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const length = (a: V3): number => Math.hypot(a.x, a.y, a.z);
export const flatLength = (a: V3): number => Math.hypot(a.x, a.z);
export const distance = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const flatDistance = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.z - b.z);
export const lerp3 = (a: V3, b: V3, t: number, out: V3 = v3()): V3 => ((out.x = a.x + (b.x - a.x) * t), (out.y = a.y + (b.y - a.y) * t), (out.z = a.z + (b.z - a.z) * t), out);

export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Wraps an angle into (-PI, PI]. */
export function wrapAngle(a: number): number {
  const twoPi = Math.PI * 2;
  let r = a % twoPi;
  if (r > Math.PI) r -= twoPi;
  else if (r <= -Math.PI) r += twoPi;
  return r;
}

/** The shortest signed turn from `from` to `to`. */
export const angleDiff = (from: number, to: number): number => wrapAngle(to - from);

/** Turns `current` toward `target` by at most `maxStep` radians. */
export function approachAngle(current: number, target: number, maxStep: number): number {
  const d = angleDiff(current, target);
  return wrapAngle(current + clamp(d, -maxStep, maxStep));
}

/** The unit vector on the floor for a facing angle (0 is +Z, positive turns toward +X). */
export function facingVector(yaw: number, out: V3 = v3()): V3 {
  out.x = Math.sin(yaw);
  out.y = 0;
  out.z = Math.cos(yaw);
  return out;
}

/** The facing angle that looks along (x, z). */
export const yawOf = (x: number, z: number): number => Math.atan2(x, z);

/** Moves `value` toward `target` by at most `step`. */
export function approach(value: number, target: number, step: number): number {
  return value < target ? Math.min(value + step, target) : Math.max(value - step, target);
}

/** A point given in a character's own frame (x left, y up, z forward) as a world point, for a character at `pos` facing `yaw`. */
export function localToWorld(pos: V3, yaw: number, local: V3, out: V3 = v3()): V3 {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  // forward is (sin, cos); left is (cos, -sin) in world XZ
  const x = local.x * c + local.z * s;
  const z = -local.x * s + local.z * c;
  out.x = pos.x + x;
  out.y = pos.y + local.y;
  out.z = pos.z + z;
  return out;
}

/** The shortest distance between two segments (used to test a swinging blade against a standing body). Returns the squared distance. */
export function segmentSegmentDistSq(p1: V3, q1: V3, p2: V3, q2: V3): number {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z;
  const d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  let s: number;
  let t: number;
  if (a <= 1e-9 && e <= 1e-9) return rx * rx + ry * ry + rz * rz;
  if (a <= 1e-9) {
    s = 0;
    t = clamp(f / e, 0, 1);
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= 1e-9) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      s = denom > 1e-9 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const cx = p1.x + d1x * s - (p2.x + d2x * t);
  const cy = p1.y + d1y * s - (p2.y + d2y * t);
  const cz = p1.z + d1z * s - (p2.z + d2z * t);
  return cx * cx + cy * cy + cz * cz;
}
