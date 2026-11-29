// The shapes a paint stroke can cover, as plain maths: rectangles, discs and ovals, and the two smooth, organic ones that make
// coasts: a `path` (a curve with a width at each point, like a canal that widens into a pond) and a `blob` (a closed smooth outline,
// like a lawn or a landing). Either can `wobble`, which nudges the edge about by a little deterministic noise so a shore is not a
// perfect curve. A shape knows its bounding box (so painting only visits the squares near it) and whether a point is inside.
import type { PaintStroke } from "./map-schema";

export interface StrokeShape {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  has(x: number, z: number): boolean;
}

/** Hash of a lattice point to 0..1 (integer maths: it is called for every square near a shore). */
const hash2 = (ix: number, iz: number): number => {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Value noise in -1..1 with a feature size of about one unit: smooth, repeatable, no tables. */
export function noise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

/** Where a point lands after the edge is nudged: two octaves of noise, 0.7 feature per unit and 1.9. */
function wobbled(x: number, z: number, amount: number): [number, number] {
  if (amount === 0) return [x, z];
  const nx = noise2(x * 0.7 + 11.3, z * 0.7 + 4.1) * 0.7 + noise2(x * 1.9 + 3.7, z * 1.9 + 9.2) * 0.3;
  const nz = noise2(x * 0.7 + 7.9, z * 0.7 + 21.5) * 0.7 + noise2(x * 1.9 + 15.1, z * 1.9 + 2.6) * 0.3;
  return [x + nx * amount, z + nz * amount];
}

/** A smooth curve through the points (Catmull-Rom), every component interpolated, as `perSegment` samples between each pair. */
export function smoothCurve(points: readonly (readonly number[])[], closed: boolean, perSegment = 10): number[][] {
  const n = points.length;
  const at = (i: number) => (closed ? points[((i % n) + n) % n] : points[Math.min(n - 1, Math.max(0, i))]);
  const out: number[][] = [];
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  if (!closed) out.push([...at(n - 1)]);
  return out;
}

/** Distance from (x, z) to the segment a-b, and how far along it the nearest point is (0 to 1). */
function toSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): [number, number] {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2));
  return [Math.hypot(x - (ax + dx * t), z - (az + dz * t)), t];
}

/** The curve a `path` stroke follows, as samples of [x, z, width]. Exported for the checks. */
export const pathSamples = (points: readonly (readonly number[])[]): number[][] => smoothCurve(points, false, 5);
/** The outline a `blob` stroke follows, as samples of [x, z]. */
export const blobOutline = (points: readonly (readonly number[])[]): number[][] => smoothCurve(points, true, 10);

export function strokeShape(stroke: PaintStroke): StrokeShape {
  if (stroke.rect) {
    const r = stroke.rect;
    return { minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ, has: (x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ };
  }
  if (stroke.circle) {
    const c = stroke.circle;
    return { minX: c.x - c.r, maxX: c.x + c.r, minZ: c.z - c.r, maxZ: c.z + c.r, has: (x, z) => Math.hypot(x - c.x, z - c.z) <= c.r };
  }
  if (stroke.ellipse) {
    const e = stroke.ellipse;
    return { minX: e.x - e.rx, maxX: e.x + e.rx, minZ: e.z - e.rz, maxZ: e.z + e.rz, has: (x, z) => ((x - e.x) / e.rx) ** 2 + ((z - e.z) / e.rz) ** 2 <= 1 };
  }
  if (stroke.path) {
    const samples = pathSamples(stroke.path.points);
    const wobble = stroke.path.wobble;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z, w] of samples) {
      const reach = w / 2 + wobble * 1.05;
      minX = Math.min(minX, x - reach);
      maxX = Math.max(maxX, x + reach);
      minZ = Math.min(minZ, z - reach);
      maxZ = Math.max(maxZ, z + reach);
    }
    // A coarse grid of the segments near each place, so a point only tests the few segments that can reach it.
    const BUCKET = 2;
    const reachMax = Math.max(...samples.map((p) => p[2])) / 2 + wobble * 1.05;
    const buckets = new Map<number, number[]>();
    const bucketKey = (bx: number, bz: number) => bx * 100003 + bz;
    for (let i = 0; i + 1 < samples.length; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      const x0 = Math.floor((Math.min(a[0], b[0]) - reachMax) / BUCKET);
      const x1 = Math.floor((Math.max(a[0], b[0]) + reachMax) / BUCKET);
      const z0 = Math.floor((Math.min(a[1], b[1]) - reachMax) / BUCKET);
      const z1 = Math.floor((Math.max(a[1], b[1]) + reachMax) / BUCKET);
      for (let bx = x0; bx <= x1; bx++) for (let bz = z0; bz <= z1; bz++) {
        const key = bucketKey(bx, bz);
        const list = buckets.get(key);
        if (list) list.push(i);
        else buckets.set(key, [i]);
      }
    }
    return {
      minX,
      maxX,
      minZ,
      maxZ,
      has: (px, pz) => {
        // Far from the curve (no segment can reach this place, even with the edge nudged) is a quick no.
        if (!buckets.has(bucketKey(Math.floor(px / BUCKET), Math.floor(pz / BUCKET)))) return false;
        const [x, z] = wobbled(px, pz, wobble);
        const near = buckets.get(bucketKey(Math.floor(x / BUCKET), Math.floor(z / BUCKET)));
        if (!near) return false;
        for (const i of near) {
          const a = samples[i];
          const b = samples[i + 1];
          const [d, t] = toSegment(x, z, a[0], a[1], b[0], b[1]);
          if (d <= (a[2] + (b[2] - a[2]) * t) / 2) return true;
        }
        return false;
      },
    };
  }
  if (stroke.blob) {
    const outline = blobOutline(stroke.blob.points);
    const wobble = stroke.blob.wobble;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of outline) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const m = wobble * 1.05;
    // The edges are sorted into horizontal bands, so a point only tests the few edges that can cross its own row.
    const BAND = 0.5;
    const bands = new Map<number, number[]>();
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const lo = Math.floor(Math.min(outline[i][1], outline[j][1]) / BAND);
      const hi = Math.floor(Math.max(outline[i][1], outline[j][1]) / BAND);
      for (let band = lo; band <= hi; band++) {
        const list = bands.get(band);
        if (list) list.push(i);
        else bands.set(band, [i]);
      }
    }
    const last = outline.length - 1;
    return {
      minX: minX - m,
      maxX: maxX + m,
      minZ: minZ - m,
      maxZ: maxZ + m,
      has: (px, pz) => {
        const [x, z] = wobbled(px, pz, wobble);
        const edges = bands.get(Math.floor(z / BAND));
        if (!edges) return false;
        let inside = false;
        for (const i of edges) {
          const [xi, zi] = outline[i];
          const [xj, zj] = outline[i === 0 ? last : i - 1];
          if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
        }
        return inside;
      },
    };
  }
  throw new Error("a stroke needs a shape");
}
