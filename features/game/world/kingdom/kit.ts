// The stone mason's and carpenter's kit of the Forgotten Kingdom: the small pieces the castle and the throne hall are built from (courses of dressed
// stone, round tower shafts, pointed arches, columns, buttresses, spires, vines, roots, moss, cat statues, torch stands), each one adding
// geometry to the material groups of a `Kit`. Everything is merged by material afterwards, so the whole castle is a handful of draw calls.
import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Matrix4,
  Path,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { PartList, lcg } from "../part-list";

export type Rand = () => number;
export { lcg };

export const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
export const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);
export const RX = (a: number) => new Matrix4().makeRotationX(a);
export const RY = (a: number) => new Matrix4().makeRotationY(a);
export const RZ = (a: number) => new Matrix4().makeRotationZ(a);
/** Composes: `at(m, T(..), RY(..))` is m, then the translation, then the rotation (each applied in the frame of the one before). */
export const at = (group: Matrix4, ...steps: Matrix4[]) => steps.reduce((m, s) => m.multiply(s), group.clone());
export const pick = <A,>(rand: Rand, list: readonly A[]): A => list[Math.floor(rand() * list.length)];
export const range = (rand: Rand, a: number, b: number) => a + rand() * (b - a);

/** The material groups: each becomes one merged mesh with its own surface material. */
export interface KitLists {
  /** Dressed stone (the ashlar detail map). */
  stone: PartList;
  /** Slate roof tiles. */
  slate: PartList;
  /** Wood: doors, beams, the throne room's panelling. */
  wood: PartList;
  /** Metal and anything without a surface map: iron, bronze, rust, gold, cloth that does not move, rubble dust. */
  plain: PartList;
  /** Weathered metal (the throne's dark iron, armour, bronze, chandeliers): drawn with a metallic, rough material. */
  metal: PartList;
  /** Plants: leaves, vines, moss, roots (drawn double-sided, no surface map). */
  foliage: PartList;
  /** Unlit and brighter than white, so it blooms: lit windows, embers in a brazier's bowl, glowing eyes. */
  glow: PartList;
}
export const newKit = (): KitLists => ({ stone: new PartList(true), slate: new PartList(true), wood: new PartList(true), plain: new PartList(true), metal: new PartList(true), foliage: new PartList(true), glow: new PartList(true) });
export const mergeKit = (k: KitLists): Record<keyof KitLists, BufferGeometry> => ({ stone: k.stone.merge(), slate: k.slate.merge(), wood: k.wood.merge(), plain: k.plain.merge(), metal: k.metal.merge(), foliage: k.foliage.merge(), glow: k.glow.merge() });
/** Records the height of the ground that what is added next stands on (the weathering shader fades moss and damp up from it). */
export const onGround = (k: KitLists, y: number) => {
  for (const list of Object.values(k)) (list as PartList).ground = y;
};

export const box = new BoxGeometry(1, 1, 1);
const cyl = (rt: number, rb: number, h: number, seg = 12) => new CylinderGeometry(rt, rb, h, seg);

// ---------------------------------------------------------------- palettes: charcoal and weathered grey stone, wet and mossy
export const STONE = ["#4b4a50", "#55545a", "#42414a", "#605f63", "#4d4c4f", "#5b5a5e"];
export const STONE_DARK = "#2c2b31";
export const STONE_LIGHT = "#74737a";
export const STONE_WET = "#3a3d42";
export const MOSS = ["#3d5a2b", "#4a6a30", "#33502a", "#58763a", "#2e4a2a"];
export const LEAF = ["#2f6a34", "#3b7a3a", "#285a30", "#4a8a3c", "#356e3a", "#1f4d2c"];
export const SLATE = ["#2b2a33", "#33323c", "#26252d", "#3a3945"];
export const OAK = ["#4a2f1d", "#573822", "#3f281a", "#613f27"];
export const IRON = ["#26252a", "#2f2e34", "#1d1c21"];
export const BRONZE = ["#6a5230", "#7a5f36", "#5a4528"];
export const RUST = ["#6e3d22", "#80482a", "#5a3220", "#8a5a34"];
export const GOLD = "#c9a23d";

// ---------------------------------------------------------------- pointed arches
/**
 * An equilateral pointed arch: `width` across at the springing, `spring` height of the straight sides, so the point is at
 * spring + width * 0.866. Returns the outline as a closed Shape lying in x/y, centred on x = 0, with its foot on y = 0.
 */
export function archPoints(width: number, spring: number, base = 0): Vector2[] {
  const w = width;
  const r = w; // each arc's radius is the span, centred on the opposite springing point
  const steps = 14;
  const pts: Vector2[] = [new Vector2(-w / 2, base), new Vector2(-w / 2, spring)];
  // Left arc: centre (w/2, spring), from angle π to π - 60°.
  for (let i = 1; i <= steps; i++) {
    const a = Math.PI - (Math.PI / 3) * (i / steps);
    pts.push(new Vector2(w / 2 + r * Math.cos(a), spring + r * Math.sin(a)));
  }
  // Right arc: centre (-w/2, spring), from 60° down to 0.
  for (let i = 1; i <= steps - 1; i++) {
    const a = Math.PI / 3 - (Math.PI / 3) * (i / steps);
    pts.push(new Vector2(-w / 2 + r * Math.cos(a), spring + r * Math.sin(a)));
  }
  pts.push(new Vector2(w / 2, spring), new Vector2(w / 2, base));
  return pts;
}
export const archShape = (width: number, spring: number): Shape => new Shape(archPoints(width, spring));
export const archRise = (width: number, spring: number) => spring + width * 0.866;

/** A flat arch-shaped slab (a window's glass, a door leaf's panel): extruded `depth` along +z from z = 0, UVs 0..1 over its bounding box. */
export function archSlab(width: number, spring: number, depth: number): BufferGeometry {
  const g = new ExtrudeGeometry(archShape(width, spring), { depth, bevelEnabled: false, curveSegments: 1 });
  const rise = archRise(width, spring);
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / width + 0.5, pos.getY(i) / rise);
  return g;
}

/** An arch-shaped ring (a pointed arch of span `width` cut out of a larger one `band` wider each side), `depth` thick along +z: a moulding round an opening. */
export function archRing(width: number, spring: number, band: number, depth: number): BufferGeometry {
  const outer = new Shape(archPoints(width + band * 2, spring, -0.0));
  outer.holes.push(new Path(archPoints(width, spring).reverse()));
  return new ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 1 });
}

// ---------------------------------------------------------------- dressed stone
/**
 * A wall face of coursed ashlar, `w` wide and `h` high, `d` thick, with its middle at the origin of `m` on the bottom edge and facing +z:
 * rows of blocks of differing length with a hair of mortar between them, a few set proud, a few chipped (darker), a few damp. The blocks
 * stand off a dark core so the joints read as shadow.
 */
export function ashlar(k: KitLists, m: Matrix4, w: number, h: number, d: number, rand: Rand, opts: { course?: number; moss?: number; palette?: readonly string[]; dark?: boolean; opening?: { w: number; spring: number; y0?: number }; halfWidthAt?: (y: number) => number; through?: boolean } = {}): void {
  const course = opts.course ?? 0.62;
  const palette = opts.palette ?? STONE;
  if (opts.opening && opts.through) {
    // the opening goes right through (a doorway in a low wall): the dark core stands only either side of it
    const side = (w - opts.opening.w) / 2;
    for (const sgn of [-1, 1]) k.stone.add(box, STONE_DARK, at(m, T(sgn * (opts.opening.w / 2 + side / 2), h / 2, -d * 0.12), S(side - 0.02, h, d * 0.76)));
  } else {
    k.stone.add(box, STONE_DARK, at(m, T(0, h / 2, -d * 0.12), S(w - 0.02, h, d * 0.76)));
  }
  let y = 0;
  let row = 0;
  while (y < h - 0.02) {
    const ch = Math.min(range(rand, course * 0.82, course * 1.12), h - y);
    let x = -w / 2;
    // Alternate rows start part-way into a block so the joints are staggered.
    const first = row % 2 === 0 ? 0 : range(rand, 0.3, 0.7);
    let cursor = x - first;
    while (cursor < w / 2 - 0.02) {
      const bw = range(rand, 0.55, 1.5);
      let x0 = Math.max(cursor, -w / 2);
      let x1 = Math.min(cursor + bw, w / 2);
      cursor += bw;
      // A gable's slope clips the blocks at its edges; a doorway's arch is left clear (the mouldings hide the ragged joint).
      if (opts.halfWidthAt) {
        const lim = Math.max(0, opts.halfWidthAt(y + ch));
        x0 = Math.max(x0, -lim);
        x1 = Math.min(x1, lim);
      }
      if (x1 - x0 < 0.12) continue;
      if (opts.opening) {
        const oy = opts.opening.y0 ?? 0;
        const hwAt = (yy: number) => (yy < oy ? 0 : openingHalfWidth(opts.opening!.w, opts.opening!.spring, yy - oy));
        const hw = Math.max(hwAt(y), hwAt(y + ch));
        if (x1 > -hw && x0 < hw) {
          // the block straddles or lies in the opening: keep only what is outside it (on whichever side is longer)
          const left = -hw - x0;
          const right = x1 - hw;
          if (left >= right && left > 0.12) x1 = -hw;
          else if (right > 0.12) x0 = hw;
          else continue;
        }
      }
      const proud = rand() < 0.14 ? range(rand, 0.03, 0.07) : 0.012;
      const shade = rand() < 0.12 ? STONE_DARK : rand() < 0.1 ? STONE_WET : pick(rand, palette);
      k.stone.add(box, new Color(shade).offsetHSL(0, 0, range(rand, -0.025, 0.025)), at(m, T((x0 + x1) / 2, y + ch / 2, d / 2 - 0.02 + proud * 0.5), S(x1 - x0 - 0.018, ch - 0.018, d * 0.5 + proud)));
      x = x1;
    }
    y += ch;
    row++;
  }
  // Moss collecting along the foot and in a few joints higher up.
  if (opts.moss) mossFringe(k, rand, at(m, T(0, 0, d / 2)), w, Math.min(h, 2.4), opts.moss, opts.opening ? (x, y) => Math.abs(x) < openingHalfWidth(opts.opening!.w, opts.opening!.spring, y - (opts.opening!.y0 ?? 0)) + 0.4 : undefined);
}

/** Half the width of a pointed doorway's opening at height `y` (zero above its point). */
export function openingHalfWidth(w: number, spring: number, y: number): number {
  if (y <= spring) return w / 2;
  const t = (y - spring) / w;
  if (t >= 0.866) return 0;
  return Math.max(0, w * Math.sqrt(1 - t * t) - w / 2);
}

/** A string course, cornice or plinth: a plain long block with a darker shadow line under its lip. */
export function ledge(k: KitLists, m: Matrix4, w: number, h: number, d: number, color: string = STONE_LIGHT): void {
  k.stone.add(box, color, at(m, T(0, h / 2, 0), S(w, h, d)));
  k.stone.add(box, STONE_DARK, at(m, T(0, h * 0.08, d * 0.1), S(w * 0.995, h * 0.16, d * 0.9)));
}

/**
 * A round tower shaft: courses of blocks bent round a circle, narrowing a little toward the top, with a plinth, string courses, a machicolated
 * top (corbels under a wider parapet ring with merlons). `m` is at the middle of the foot. Slit windows are cut by the caller.
 */
export function towerShaft(k: KitLists, m: Matrix4, r: number, h: number, rand: Rand, opts: { crenellate?: boolean; broken?: boolean; taper?: number } = {}): { top: number; rTop: number } {
  const taper = opts.taper ?? 0.06;
  k.stone.add(cyl(r * 1.16, r * 1.24, 0.9, 20), STONE_DARK, at(m, T(0, 0.45, 0)));
  k.stone.add(cyl(r * 1.21, r * 1.21, 0.14, 20), STONE_LIGHT, at(m, T(0, 0.93, 0)));
  const courses = Math.max(4, Math.round((h - 0.9) / 0.62));
  const ch = (h - 0.9) / courses;
  // A tapered inner core so no light shows between the blocks.
  k.stone.add(cyl(r * (1 - taper) * 0.93, r * 0.93, h - 0.9, 20), STONE_DARK, at(m, T(0, 0.9 + (h - 0.9) / 2, 0)));
  for (let c = 0; c < courses; c++) {
    const t = (c + 0.5) / courses;
    const rr = r * (1 - taper * t);
    const n = Math.max(8, Math.round((Math.PI * 2 * rr) / range(rand, 0.95, 1.25)));
    const off = (c % 2) * (Math.PI / n);
    if (opts.broken && c > courses - 5 && rand() < (c - (courses - 5)) * 0.18) continue;
    for (let i = 0; i < n; i++) {
      if (opts.broken && c > courses - 4 && rand() < 0.45) continue;
      const a = off + (i / n) * Math.PI * 2;
      const shade = rand() < 0.1 ? STONE_DARK : rand() < 0.08 ? STONE_WET : pick(rand, STONE);
      const proud = rand() < 0.12 ? 0.05 : 0.012;
      const bw = ((Math.PI * 2 * rr) / n) * 0.985;
      k.stone.add(box, new Color(shade).offsetHSL(0, 0, range(rand, -0.025, 0.025)), at(m, RY(a), T(0, 0.9 + c * ch + ch / 2, rr * 0.97 + proud * 0.5), S(bw, ch - 0.02, rr * 0.07 + 0.1 + proud)));
    }
    if (c % 5 === 4) k.stone.add(cyl(rr * 1.045, rr * 1.045, 0.12, 20), STONE_LIGHT, at(m, T(0, 0.9 + (c + 1) * ch, 0)));
  }
  const rTop = r * (1 - taper);
  if (opts.broken) return { top: h, rTop };
  // Machicolations: a ring of corbels flaring out to a wider platform with a parapet and merlons.
  const n = Math.max(10, Math.round(rTop * 7));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.stone.add(box, STONE_DARK, at(m, RY(a), T(0, h - 0.05, rTop * 1.04), RX(0.0), S(0.34, 0.5, 0.3)));
    k.stone.add(box, STONE_LIGHT, at(m, RY(a), T(0, h - 0.34, rTop * 1.12), S(0.2, 0.2, 0.18)));
  }
  k.stone.add(cyl(rTop * 1.32, rTop * 1.05, 0.34, 20), STONE_LIGHT, at(m, T(0, h + 0.1, 0)));
  k.stone.add(cyl(rTop * 1.3, rTop * 1.3, 0.12, 20), STONE_DARK, at(m, T(0, h + 0.33, 0)));
  if (opts.crenellate !== false) {
    const merlons = Math.max(8, Math.round(rTop * 6));
    for (let i = 0; i < merlons; i++) {
      const a = (i / merlons) * Math.PI * 2;
      k.stone.add(box, pick(rand, STONE), at(m, RY(a), T(0, h + 0.65, rTop * 1.26), S(0.5, 0.62, 0.3)));
    }
  }
  return { top: h + 0.4, rTop: rTop * 1.2 };
}

/** A conical spire of slate courses (each a little wider than the one above, scalloped), with a finial. `m` at the middle of the spire's foot. */
export function spire(k: KitLists, m: Matrix4, r: number, h: number, rand: Rand): void {
  const rings = Math.max(6, Math.round(h / 0.7));
  const seg = 20;
  for (let i = 0; i < rings; i++) {
    const a = i / rings;
    const b = (i + 1) / rings;
    const ra = r * (1 - a) + 0.05;
    const rb = r * (1 - b) + 0.04;
    const y0 = h * a;
    const y1 = h * b;
    k.slate.add(cyl(rb, ra * 1.05, y1 - y0 + 0.04, seg), pick(rand, SLATE), at(m, T(0, (y0 + y1) / 2, 0)));
  }
  // The eaves overhang with a ring of lips.
  k.slate.add(cyl(r * 1.0, r * 1.14, 0.22, seg), SLATE[2], at(m, T(0, 0.05, 0)));
  k.plain.add(cyl(0.04, 0.09, 1.1, 8), IRON[0], at(m, T(0, h + 0.5, 0)));
  k.plain.add(new SphereGeometry(0.13, 8, 6), GOLD, at(m, T(0, h + 1.05, 0)));
  // Little spikes (crockets) up the spire's ribs.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    for (let j = 1; j < 5; j++) {
      const t = j / 5;
      k.slate.add(new ConeGeometry(0.07, 0.3, 4), SLATE[0], at(m, RY(a), T(0, h * t * 0.92, (r * (1 - t)) * 0.99), RX(Math.PI / 2 - 0.35)));
    }
  }
}

/** A gothic pinnacle: a slim shaft, a spiked cap and crockets. */
export function pinnacle(k: KitLists, m: Matrix4, h: number, w: number): void {
  k.stone.add(box, STONE[1], at(m, T(0, h / 2, 0), S(w, h, w)));
  k.stone.add(new ConeGeometry(w * 0.78, h * 0.55, 4), STONE_LIGHT, at(m, T(0, h + h * 0.27, 0), RY(Math.PI / 4)));
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) k.stone.add(new ConeGeometry(w * 0.16, w * 0.55, 4), STONE_LIGHT, at(m, T(dx * w * 0.62, h * 0.72, dz * w * 0.62), RZ(-dx * 0.9), RX(dz * 0.9)));
}

/** A buttress: a tapering pier with set-offs (steps in), rising from `m`'s origin facing +z, and a pinnacle on its head. */
export function buttress(k: KitLists, m: Matrix4, w: number, h: number, d: number, rand: Rand): void {
  const steps = 3;
  for (let i = 0; i < steps; i++) {
    const a = i / steps;
    const sh = (h * 0.9) / steps;
    const dd = d * (1 - a * 0.55);
    k.stone.add(box, pick(rand, STONE), at(m, T(0, sh * i + sh / 2, dd / 2 - d / 2 + d / 2 - 0.1), S(w * (1 - a * 0.12), sh, dd)));
    k.stone.add(box, STONE_LIGHT, at(m, T(0, sh * (i + 1) - 0.04, dd / 2 + (d - dd) * 0), S(w * (1 - a * 0.12) + 0.08, 0.09, dd + 0.06)));
  }
  pinnacle(k, at(m, T(0, h * 0.9, d * 0.18)), h * 0.12, w * 0.7);
}

/**
 * A clustered gothic pier: a thick round core, four slim shafts around it, a moulded base on a square plinth and a capital of stacked rings
 * with carved leaves, springing the arch ribs. `m` at the middle of the foot; `h` is the height to the top of the capital.
 */
export function column(k: KitLists, m: Matrix4, r: number, h: number, rand: Rand, opts: { shafts?: number; color?: readonly string[] } = {}): void {
  const palette = opts.color ?? STONE;
  const shafts = opts.shafts ?? 4;
  // plinth and base mouldings
  k.stone.add(box, STONE_DARK, at(m, T(0, 0.28, 0), S(r * 3.0, 0.56, r * 3.0)));
  k.stone.add(box, STONE_LIGHT, at(m, T(0, 0.6, 0), S(r * 2.7, 0.08, r * 2.7)));
  k.stone.add(cyl(r * 1.55, r * 1.7, 0.3, 16), STONE[3], at(m, T(0, 0.75, 0)));
  k.stone.add(new TorusGeometry(r * 1.45, 0.07, 6, 18), STONE_LIGHT, at(m, T(0, 0.93, 0), RX(Math.PI / 2)));
  // the shaft: a core of drums, then slim shafts around it
  const drums = Math.max(3, Math.round(h / 1.6));
  const y0 = 1.0;
  const y1 = h - 0.95;
  for (let i = 0; i < drums; i++) {
    const a = y0 + ((y1 - y0) * i) / drums;
    const b = y0 + ((y1 - y0) * (i + 1)) / drums;
    k.stone.add(cyl(r * 0.98, r * 1.0, b - a - 0.02, 18), pick(rand, palette), at(m, T(0, (a + b) / 2, 0)));
    if (i < drums - 1) k.stone.add(cyl(r * 1.04, r * 1.04, 0.07, 18), STONE_LIGHT, at(m, T(0, b, 0)));
  }
  for (let i = 0; i < shafts; i++) {
    const a = (i / shafts) * Math.PI * 2 + Math.PI / 4;
    k.stone.add(cyl(r * 0.26, r * 0.26, y1 - y0, 8), STONE[2], at(m, T(Math.cos(a) * r * 1.05, (y0 + y1) / 2, Math.sin(a) * r * 1.05)));
  }
  // capital: stacked rings with leaf carvings, then the abacus
  k.stone.add(cyl(r * 1.25, r * 1.0, 0.4, 18), STONE[3], at(m, T(0, y1 + 0.2, 0)));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.stone.add(new SphereGeometry(r * 0.28, 6, 5), STONE_LIGHT, at(m, T(Math.cos(a) * r * 1.2, y1 + 0.28, Math.sin(a) * r * 1.2), S(1, 1.4, 1)));
  }
  k.stone.add(cyl(r * 1.45, r * 1.35, 0.3, 18), STONE_LIGHT, at(m, T(0, y1 + 0.55, 0)));
  k.stone.add(box, STONE[1], at(m, T(0, y1 + 0.82, 0), S(r * 3.0, 0.26, r * 3.0)));
}

// ---------------------------------------------------------------- weathering: moss, vines, roots, leaves
/** A fringe of moss along a wall's foot (and in a few joints higher up): flattened green clumps. `m` at the foot's middle, on the wall's face. */
export function mossFringe(k: KitLists, rand: Rand, m: Matrix4, w: number, height: number, amount: number, skip?: (x: number, y: number) => boolean): void {
  const n = Math.round(w * 9 * amount);
  for (let i = 0; i < n; i++) {
    const x = (rand() - 0.5) * w;
    const y = Math.pow(rand(), 2.6) * height;
    if (skip?.(x, y)) continue;
    const r = range(rand, 0.045, 0.13) * (1.15 - y / (height + 0.6));
    k.foliage.add(new SphereGeometry(r, 5, 3), pick(rand, MOSS), at(m, T(x, y + r * 0.3, 0.015), S(1.7, 0.7, 0.35)));
  }
}

/** A hanging vine: a chain of thin segments swinging out and down from `from`, with leaves along it. */
export function vine(k: KitLists, rand: Rand, from: Vector3, length: number, sway = 0.25): void {
  const pts: Vector3[] = [];
  const segs = Math.max(3, Math.round(length / 0.55));
  const dx = range(rand, -sway, sway);
  const dz = range(rand, 0, sway);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(new Vector3(from.x + dx * Math.sin(t * 3.0) + dx * t, from.y - t * length, from.z + dz * t + Math.sin(t * 5 + dx) * 0.04));
  }
  const curve = new CatmullRomCurve3(pts);
  k.foliage.add(new TubeGeometry(curve, segs * 2, 0.022, 4, false), LEAF[5]);
  for (let i = 1; i <= segs * 2; i++) {
    const t = i / (segs * 2);
    const p = curve.getPoint(t);
    const s = range(rand, 0.1, 0.19) * (1.15 - t * 0.5);
    for (const side of [-1, 1]) {
      if (rand() < 0.35) continue;
      k.foliage.add(new SphereGeometry(s, 4, 3), pick(rand, LEAF), at(new Matrix4(), T(p.x + side * s * 1.2, p.y, p.z + 0.02), RZ(side * 0.7), S(1.5, 0.35, 1)));
    }
  }
}

/** A creeping root: a thick curved tube along the ground (or up a wall) between two points, bulging in the middle. */
export function root(k: KitLists, rand: Rand, a: Vector3, b: Vector3, thickness: number): void {
  const mid = a.clone().lerp(b, 0.5);
  mid.y += range(rand, 0.1, 0.4);
  mid.x += range(rand, -0.4, 0.4);
  mid.z += range(rand, -0.4, 0.4);
  const curve = new CatmullRomCurve3([a, a.clone().lerp(mid, 0.5).add(new Vector3(0, 0.12, 0)), mid, mid.clone().lerp(b, 0.5), b]);
  k.foliage.add(new TubeGeometry(curve, 14, thickness, 6, false), pick(rand, ["#3b2c20", "#46331f", "#33261c"]));
  // a thinner offshoot
  const c = mid.clone().add(new Vector3(range(rand, -0.5, 0.5), -mid.y * 0.8, range(rand, -0.5, 0.5)));
  k.foliage.add(new TubeGeometry(new CatmullRomCurve3([mid, mid.clone().lerp(c, 0.5).add(new Vector3(0, 0.05, 0)), c]), 8, thickness * 0.55, 5, false), "#3b2c20");
}

/** A root that creeps over the ground to a wall and climbs it, hugging the stone: `foot` is out on the ground, `wall` the point on the ground at the wall's face (facing +z), `up` how high it climbs. */
export function wallRoot(k: KitLists, rand: Rand, foot: Vector3, wall: Vector3, up: number, thickness: number): void {
  const pts = [foot, foot.clone().lerp(wall, 0.5).add(new Vector3(range(rand, -0.2, 0.2), 0.04, 0)), wall.clone().add(new Vector3(0, 0.08, 0.1))];
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    pts.push(wall.clone().add(new Vector3(Math.sin(t * 5 + wall.x) * 0.16, up * t, 0.07 + Math.sin(t * 7) * 0.02)));
  }
  k.foliage.add(new TubeGeometry(new CatmullRomCurve3(pts), 22, thickness, 6, false), pick(rand, ["#3b2c20", "#46331f", "#33261c"]));
}

/** A broad tropical leaf on a stem, curving out and down; `m` at its foot. */
export function broadLeaf(k: KitLists, m: Matrix4, size: number, rand: Rand): void {
  const l = new Shape();
  l.moveTo(0, 0);
  l.quadraticCurveTo(size * 0.55, size * 0.35, size * 0.12, size * 1.0);
  l.quadraticCurveTo(0, size * 1.12, -size * 0.12, size * 1.0);
  l.quadraticCurveTo(-size * 0.55, size * 0.35, 0, 0);
  const g = new ExtrudeGeometry(l, { depth: 0.012, bevelEnabled: false, curveSegments: 5 });
  g.rotateX(-Math.PI / 2 + 0.55);
  k.foliage.add(g, pick(rand, LEAF), m);
  k.foliage.add(cyl(0.012, 0.018, size * 0.5, 4), LEAF[5], at(m, T(0, size * 0.1, -size * 0.1), RX(-0.5)));
}

/** A clump of tropical leaves fanning out round a point on the ground: `m` at the middle. */
export function leafClump(k: KitLists, m: Matrix4, size: number, rand: Rand, count = 7): void {
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    broadLeaf(k, at(m, RY(a), T(0, 0, range(rand, 0.02, 0.12)), RX(range(rand, -0.25, 0.1))), size * range(rand, 0.7, 1.15), rand);
  }
}

// ---------------------------------------------------------------- iron, wood, statues
/** A standing torch: a thin iron pole on a splayed foot with a bracket ring and a cup, flame left to the fire system. `m` at the foot; the cup's rim is at `h`. */
export function torchStand(k: KitLists, m: Matrix4, h: number): void {
  k.plain.add(cyl(0.05, 0.08, h, 8), IRON[0], at(m, T(0, h / 2, 0)));
  k.plain.add(cyl(0.2, 0.26, 0.1, 10), IRON[1], at(m, T(0, 0.05, 0)));
  for (let i = 0; i < 3; i++) k.plain.add(cyl(0.025, 0.04, 0.5, 5), IRON[0], at(m, RY((i / 3) * Math.PI * 2), T(0.16, 0.2, 0), RZ(0.5)));
  k.plain.add(new TorusGeometry(0.1, 0.02, 5, 10), IRON[2], at(m, T(0, h * 0.62, 0), RX(Math.PI / 2)));
  k.plain.add(cyl(0.2, 0.09, 0.26, 12), IRON[1], at(m, T(0, h - 0.08, 0)));
  k.plain.add(new TorusGeometry(0.2, 0.024, 5, 12), IRON[2], at(m, T(0, h + 0.05, 0), RX(Math.PI / 2)));
  // Wrapped, charred tow at the top of the staff, and a dull orange glow low in the cup.
  k.plain.add(cyl(0.08, 0.1, 0.24, 8), "#1b1511", at(m, T(0, h + 0.1, 0)));
  k.glow.add(cyl(0.11, 0.05, 0.05, 8), new Color().setRGB(1.6, 0.55, 0.12), at(m, T(0, h + 0.03, 0)));
}

/** A wall bracket for a torch: an iron arm and cup coming off the wall at `m`'s origin (facing +z). */
export function sconce(k: KitLists, m: Matrix4): void {
  k.plain.add(box, IRON[1], at(m, T(0, 0, 0.02), S(0.14, 0.34, 0.04)));
  k.plain.add(cyl(0.02, 0.03, 0.34, 5), IRON[0], at(m, T(0, -0.04, 0.17), RX(Math.PI / 2)));
  k.plain.add(cyl(0.12, 0.06, 0.15, 10), IRON[1], at(m, T(0, 0.04, 0.32)));
  k.plain.add(new TorusGeometry(0.12, 0.016, 5, 10), IRON[2], at(m, T(0, 0.11, 0.32), RX(Math.PI / 2)));
  k.plain.add(cyl(0.05, 0.06, 0.34, 7), "#1b1511", at(m, T(0, 0.26, 0.32), RZ(0.04)));
  k.glow.add(cyl(0.07, 0.04, 0.03, 8), new Color().setRGB(1.6, 0.55, 0.12), at(m, T(0, 0.12, 0.32)));
}

/** An iron brazier: a bowl on three splayed legs with a rim and a ring of rivets; `m` at the foot, the bowl's rim at about `1.1 * scale`. */
export function brazier(k: KitLists, m: Matrix4, scale: number, rand: Rand): void {
  const s = scale;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    k.plain.add(cyl(0.035 * s, 0.05 * s, 0.95 * s, 6), IRON[0], at(m, RY(a), T(0.18 * s, 0.46 * s, 0), RZ(-0.28)));
  }
  k.plain.add(new TorusGeometry(0.2 * s, 0.025 * s, 5, 14), IRON[2], at(m, T(0, 0.3 * s, 0), RX(Math.PI / 2)));
  k.plain.add(new SphereGeometry(0.4 * s, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), IRON[1], at(m, T(0, 0.95 * s, 0), S(1, 0.9, 1)));
  k.plain.add(new TorusGeometry(0.4 * s, 0.035 * s, 6, 18), pick(rand, IRON), at(m, T(0, 0.95 * s, 0), RX(Math.PI / 2)));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    k.plain.add(new SphereGeometry(0.018 * s, 4, 3), BRONZE[0], at(m, T(Math.cos(a) * 0.38 * s, 0.9 * s, Math.sin(a) * 0.38 * s)));
  }
  // a bed of glowing coals and a few logs in the bowl
  k.glow.add(cyl(0.34 * s, 0.26 * s, 0.07 * s, 12), new Color().setRGB(1.5, 0.45, 0.1), at(m, T(0, 0.9 * s, 0)));
  for (let i = 0; i < 4; i++) k.plain.add(cyl(0.05 * s, 0.05 * s, 0.46 * s, 6), "#2a1c14", at(m, T(0, 1.0 * s, 0), RY(i * 0.8), RZ(Math.PI / 2 - 0.35 + (i % 2) * 0.2)));
}

/**
 * A stone cat sitting upright on a pedestal, tail curled round its paws, ears pricked: built from smooth blobs, weathered grey with moss on its
 * back. `m` at the foot of the pedestal; the cat is about 1.5 units tall on it at scale 1. It looks toward +z.
 */
export function stoneCat(k: KitLists, m: Matrix4, rand: Rand): void {
  const col = (i: number) => new Color(pick(rand, STONE)).offsetHSL(0, 0, 0.02 * i);
  // pedestal: stepped plinth with a carved band
  k.stone.add(box, STONE_DARK, at(m, T(0, 0.14, 0), S(1.0, 0.28, 1.0)));
  k.stone.add(box, STONE[1], at(m, T(0, 0.5, 0), S(0.8, 0.5, 0.8)));
  k.stone.add(box, STONE_LIGHT, at(m, T(0, 0.8, 0), S(0.92, 0.1, 0.92)));
  const y = 0.85;
  // haunches and body
  k.stone.add(new SphereGeometry(0.34, 14, 10), col(0), at(m, T(0, y + 0.3, -0.04), S(1, 1.05, 1.05)));
  k.stone.add(new SphereGeometry(0.26, 12, 10), col(1), at(m, T(0, y + 0.74, 0.04), S(0.9, 1.35, 0.85)));
  // front legs
  for (const side of [-1, 1]) {
    k.stone.add(cyl(0.065, 0.075, 0.55, 8), col(1), at(m, T(side * 0.1, y + 0.3, 0.22)));
    k.stone.add(new SphereGeometry(0.085, 8, 6), col(2), at(m, T(side * 0.1, y + 0.03, 0.27), S(1, 0.6, 1.3)));
  }
  // head: round, with ears and a muzzle, eyes carved as dark hollows
  k.stone.add(new SphereGeometry(0.235, 14, 10), col(2), at(m, T(0, y + 1.18, 0.1)));
  for (const side of [-1, 1]) {
    k.stone.add(new ConeGeometry(0.095, 0.2, 4), col(1), at(m, T(side * 0.15, y + 1.38, 0.06), RZ(-side * 0.22), RY(Math.PI / 4)));
    k.stone.add(new SphereGeometry(0.03, 5, 4), STONE_DARK, at(m, T(side * 0.085, y + 1.21, 0.32), S(1, 1.4, 0.6)));
  }
  k.stone.add(new SphereGeometry(0.07, 8, 6), col(0), at(m, T(0, y + 1.1, 0.31), S(1.4, 0.9, 1)));
  // tail curling round the front
  const tail = new CatmullRomCurve3([new Vector3(0.12, y + 0.08, -0.28), new Vector3(0.38, y + 0.05, -0.1), new Vector3(0.38, y + 0.04, 0.2), new Vector3(0.18, y + 0.04, 0.36)]);
  k.stone.add(new TubeGeometry(tail, 14, 0.05, 6, false), col(1), m);
  // moss on the back and the head's crown, a patch of damp
  for (let i = 0; i < 6; i++) k.foliage.add(new SphereGeometry(range(rand, 0.05, 0.09), 5, 4), pick(rand, MOSS), at(m, T(range(rand, -0.15, 0.15), y + range(rand, 0.35, 1.35), range(rand, -0.22, 0.0)), S(1.4, 0.7, 1)));
}

// ---------------------------------------------------------------- swept shapes: horns, tails, scrolls
/**
 * A tube swept along a curve whose radius changes from `r0` at the start to `r1` at the end (a horn, a thorn, a tapering scroll). `radial` sides,
 * `segments` along it; the ends are closed to a point when the radius there is below 0.01.
 */
export function taperedTube(curve: CatmullRomCurve3, r0: number, r1: number, segments = 24, radial = 8, ease = 1): BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPoint(t);
    const r = r0 + (r1 - r0) * Math.pow(t, ease);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const cx = Math.cos(a) * r;
      const cy = Math.sin(a) * r;
      positions.push(p.x + n.x * cx + b.x * cy, p.y + n.y * cx + b.y * cy, p.z + n.z * cx + b.z * cy);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b2 = i * radial + ((j + 1) % radial);
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + ((j + 1) % radial);
      indices.push(a, c, b2, b2, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** A curve through the given points (a horn's spine, a scroll). */
export const curveOf = (pts: [number, number, number][]) => new CatmullRomCurve3(pts.map((p) => new Vector3(...p)));

/** A flat shape (outline in x/y) extruded `depth` along +z with an optional small bevel: wings, a throne's back, a banner's dagged end. */
export function extrudeShape(shape: Shape, depth: number, bevel = 0.02): BufferGeometry {
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6 });
}
