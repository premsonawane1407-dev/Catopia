// Boats built in code: a hull lofted from cross-sections (pointed bow, blunt stern, curved sides, an inside and a rim), with the
// fittings of each kind: oars and benches for a rowboat; a wheelhouse, mast, lantern and fenders for a fishing boat; a mast,
// boom and two sails for a sailing boat. The bow points along +x and the waterline is y = 0 (the keel is below it).
import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Color, Matrix4, SphereGeometry, TorusGeometry } from "three";
import type { FishingBoatSpec } from "./map/map-schema";
import { PartList, lcg } from "./part-list";

type Kind = FishingBoatSpec["kind"];

interface Shape {
  /** Length, half the beam and the depth (gunwale to keel). */
  L: number;
  B: number;
  D: number;
  outer: [string, string];
  inner: string;
  rim: string;
}

const SHAPES: Record<Kind, Shape> = {
  row: { L: 2.3, B: 0.52, D: 0.36, outer: ["#9a6a3c", "#7a5028"], inner: "#c8a070", rim: "#6a4424" },
  fishing: { L: 3.8, B: 0.92, D: 0.66, outer: ["#3f7f9a", "#2d5f78"], inner: "#d8c8a8", rim: "#f0ece0" },
  sail: { L: 3.2, B: 0.72, D: 0.52, outer: ["#f0ece0", "#3a5a8a"], inner: "#d8b888", rim: "#8a5a33" },
};

const SECTIONS = 16;
const ARC = 8;

/** The half-beam at t (-1 stern to 1 bow): a pointed bow and a blunter stern. */
const beam = (s: Shape, t: number) => (t >= 0 ? s.B * Math.pow(Math.max(0, 1 - Math.pow(t, 2.4)), 0.72) : s.B * 0.92 * Math.pow(Math.max(0, 1 - Math.pow(-t, 3)), 0.5));
const gunwale = (s: Shape, t: number) => s.D * 0.42 + s.D * 0.2 * t * t;
const keel = (s: Shape, t: number) => -s.D * 0.58 * (1 - 0.55 * Math.max(0, t) ** 2);

/** One surface of the hull: the outside, or the inside (smaller, shallower and facing inward), with colours baked in. */
function loftHull(s: Shape, inside: boolean): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const shrink = inside ? 0.88 : 1;
  const top = new Color(s.outer[0]);
  const low = new Color(s.outer[1]);
  const inner = new Color(s.inner);
  for (let i = 0; i <= SECTIONS; i++) {
    const t = -1 + (2 * i) / SECTIONS;
    const x = (t * s.L) / 2;
    const w = beam(s, t) * shrink;
    const yg = gunwale(s, t) - (inside ? 0.012 : 0);
    const yk = keel(s, t) + (inside ? s.D * 0.2 : 0);
    for (let j = 0; j <= ARC; j++) {
      const phi = (Math.PI * j) / ARC;
      const z = -w * Math.cos(phi);
      const y = yg - (yg - yk) * Math.pow(Math.sin(phi), 0.85);
      pos.push(x, y, z);
      const c = inside ? inner.clone().multiplyScalar(0.85 + 0.15 * Math.sin(phi)) : y > -0.06 * s.D ? top : low;
      col.push(c.r, c.g, c.b);
    }
  }
  const row = ARC + 1;
  for (let i = 0; i < SECTIONS; i++) {
    for (let j = 0; j < ARC; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      // Outward-facing for the outside; reversed for the inside.
      if (inside) idx.push(a, a + 1, b, a + 1, b + 1, b);
      else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** The top edge of the hull: a strip between the outer and the inner gunwale, along both sides, in the rim's colour. */
function loftRim(s: Shape): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new Color(s.rim);
  for (const side of [-1, 1]) {
    for (let i = 0; i < SECTIONS; i++) {
      const pts: [number, number, number][] = [];
      for (const k of [i, i + 1]) {
        const t = -1 + (2 * k) / SECTIONS;
        const x = (t * s.L) / 2;
        const w = beam(s, t);
        const y = gunwale(s, t) + 0.006;
        pts.push([x, y, side * w], [x, y - 0.012, side * w * 0.88]);
      }
      // Two triangles per segment, facing up.
      const [o0, i0, o1, i1] = pts;
      const quad = side < 0 ? [o0, i0, o1, i0, i1, o1] : [o0, o1, i0, i0, o1, i1];
      for (const p of quad) {
        pos.push(...p);
        col.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);
const RY = (a: number) => new Matrix4().makeRotationY(a);
const RZ = (a: number) => new Matrix4().makeRotationZ(a);
const at = (group: Matrix4, ...steps: Matrix4[]) => steps.reduce((m, s) => m.multiply(s), group.clone());
const box = new BoxGeometry(1, 1, 1);
const sphere = new SphereGeometry(1, 10, 8);

/** A triangular sail (both faces drawn): three corners in the boat's plane x-y at depth z. */
function sail(a: [number, number], b: [number, number], c: [number, number], z: number, color: string): BufferGeometry {
  const col = new Color(color);
  const pts = [a, b, c];
  const pos: number[] = [];
  const colors: number[] = [];
  for (const p of [...pts, ...[...pts].reverse()]) {
    // Billow: the middle of the sail bellies out a little.
    pos.push(p[0], p[1], z);
    colors.push(col.r, col.g, col.b);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Adds one boat to the part lists: the hull (with the wood pattern) in `wood`, the fittings and sails in `plain` or `wood`.
 * `matrix` places it; the waterline is y = 0 in the boat's own space.
 */
export function buildHull(wood: PartList, plain: PartList, kind: Kind, rand: () => number, placed: Matrix4 = new Matrix4(), onGround = false): void {
  const s = SHAPES[kind];
  // A floating boat rides with its inside above the water; one pulled up on the sand rests on its keel.
  const matrix = placed.clone().multiply(T(0, s.D * (onGround ? 0.58 : 0.4), 0));
  wood.addBaked(loftHull(s, false), matrix);
  wood.addBaked(loftHull(s, true), matrix);
  wood.addBaked(loftRim(s), matrix);
  const g = matrix;
  const floor = keel(s, 0) + s.D * 0.2 + 0.02;

  if (kind === "row") {
    for (const x of [-0.55, 0.05, 0.6]) wood.add(box, "#8a5a33", at(g, T(x, floor + 0.14, 0), S(0.16, 0.035, beam(s, x / (s.L / 2)) * 1.62)));
    // Two oars rest across the benches, the blades poking out over each side.
    for (const side of [-1, 1]) {
      wood.add(new CylinderGeometry(0.018, 0.018, 1.7, 6), "#a8763f", at(g, T(0.1 + side * 0.18, floor + 0.2, side * 0.12), RY(side * 0.35), RZ(Math.PI / 2 - 0.05)));
      wood.add(box, "#c8a070", at(g, T(0.1 + side * 0.18 + Math.sin(side * 0.35) * 0.0, floor + 0.2, side * 0.96), S(0.28, 0.02, 0.1)));
    }
    plain.add(new TorusGeometry(0.07, 0.012, 5, 10), "#c8b184", at(g, T(s.L / 2 - 0.1, 0.1, 0), RY(Math.PI / 2)));
  } else if (kind === "fishing") {
    // A wheelhouse near the stern: cream walls, a window, a coloured roof; a mast with a lantern, fenders and a heap of nets and crates forward.
    plain.add(box, "#efe6c8", at(g, T(-0.75, floor + 0.48, 0), S(1.0, 0.7, 0.86)));
    plain.add(box, "#2d3a46", at(g, T(-0.2, floor + 0.55, 0), S(0.02, 0.28, 0.6)));
    plain.add(box, "#e0654a", at(g, T(-0.75, floor + 0.86, 0), S(1.12, 0.06, 0.98)));
    plain.add(box, "#2d3a46", at(g, T(-0.75, floor + 0.5, 0.435), S(0.34, 0.26, 0.01)));
    plain.add(box, "#2d3a46", at(g, T(-0.75, floor + 0.5, -0.435), S(0.34, 0.26, 0.01)));
    wood.add(new CylinderGeometry(0.03, 0.04, 1.8, 7), "#8a5a33", at(g, T(0.35, floor + 0.9, 0)));
    plain.add(sphere, "#ffe9a0", at(g, T(0.35, floor + 1.86, 0), S(0.06, 0.06, 0.06)));
    plain.add(box, "#e0654a", at(g, T(0.46, floor + 1.7, 0), S(0.2, 0.12, 0.01)));
    for (const side of [-1, 1]) for (const x of [-1.0, -0.2, 0.7]) plain.add(sphere, "#f4f0e4", at(g, T(x, 0.02, side * (beam(s, x / (s.L / 2)) + 0.05)), S(0.07, 0.09, 0.07)));
    for (let k = 0; k < 3; k++) wood.add(box, "#a8703f", at(g, T(0.9 - k * 0.2, floor + 0.12 + (k === 2 ? 0.2 : 0), (rand() - 0.5) * 0.4), RY(rand()), S(0.28, 0.2, 0.28)));
    plain.add(sphere, "#c8b184", at(g, T(0.6, floor + 0.12, 0.2), S(0.24, 0.1, 0.22)));
  } else {
    // A sailing boat: mast, boom and two sails.
    wood.add(new CylinderGeometry(0.025, 0.035, 2.8, 7), "#8a5a33", at(g, T(0.2, floor + 1.4, 0)));
    wood.add(new CylinderGeometry(0.018, 0.018, 1.3, 6), "#8a5a33", at(g, T(-0.45, floor + 0.55, 0), RZ(Math.PI / 2)));
    plain.addBaked(sail([0.2, floor + 2.7], [0.2, floor + 0.55], [-1.05, floor + 0.55], 0.02, "#f6efe0"), matrix);
    plain.addBaked(sail([0.28, floor + 2.5], [0.28, floor + 0.45], [1.2, floor + 0.45], -0.02, "#f0d8b0"), matrix);
    plain.add(box, "#e0654a", at(g, T(0.2, floor + 2.82, 0.06), S(0.22, 0.12, 0.01)));
    for (const x of [-0.3, 0.7]) wood.add(box, "#8a5a33", at(g, T(x, floor + 0.14, 0), S(0.14, 0.035, beam(s, x / (s.L / 2)) * 1.6)));
  }
}

/** All of one boat as two geometries (wood and plain), for the boats that move. */
export function buildBoatGeometries(spec: Pick<FishingBoatSpec, "kind" | "seed">): { wood: BufferGeometry; plain: BufferGeometry } {
  const wood = new PartList();
  const plain = new PartList();
  buildHull(wood, plain, spec.kind, lcg(spec.seed * 5113 + 3));
  return { wood: wood.merge(), plain: plain.merge() };
}
