// The big things of the seaside, built in code: wooden piers on posts with rope rails, the lighthouse, and coconut palms (a
// curved ringed trunk, coconuts and a crown of fronds that sway in the wind). Merged into a few meshes: `wood`, `plain`,
// `stone` (the lighthouse's footing) and `fronds` (the palm leaves, with a per-vertex `sway` weight for the wind).
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4, SphereGeometry, TorusGeometry } from "three";
import type { CoastSpecs } from "./map/coast";
import { buildDecor } from "./decor-geometry";
import { PartList, lcg } from "./part-list";
import { placementMatrix } from "./static-batch";

export interface CoastGeometries {
  wood: BufferGeometry;
  plain: BufferGeometry;
  stone: BufferGeometry;
  /** The palm fronds; each vertex has a `sway` weight (0 at the crown, 1 at the tips) the wind shader uses. */
  fronds: BufferGeometry;
}

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);
const RX = (a: number) => new Matrix4().makeRotationX(a);
const RY = (a: number) => new Matrix4().makeRotationY(a);
const RZ = (a: number) => new Matrix4().makeRotationZ(a);
const at = (group: Matrix4, ...steps: Matrix4[]) => steps.reduce((m, s) => m.multiply(s), group.clone());
const pick = <A,>(rand: () => number, list: readonly A[]): A => list[Math.floor(rand() * list.length)];

const box = new BoxGeometry(1, 1, 1);
const PLANKS = ["#a8763f", "#9a6a3c", "#b08048", "#8f6236", "#a06f3c"];
const POST = ["#6b4a2e", "#5c3f27", "#7a5535"];
const ROPE = "#c8b184";
const WHITE = "#f2ece0";
const TERRACOTTA = "#c8683e";
const TRUNK = ["#8a6a48", "#9a7a56", "#7a5c3c"];
const FROND = ["#3f8a3a", "#4a9a40", "#58a848", "#35782f"];

export function buildCoastGeometries(coast: CoastSpecs): CoastGeometries {
  const wood = new PartList();
  const plain = new PartList();
  const stone = new PartList();
  const fronds = new PartList();

  for (const [i, d] of coast.docks.entries()) buildDock(d, i, wood, plain);
  for (const l of coast.lighthouses) buildLighthouse(l, wood, plain, stone);
  for (const p of coast.palms) buildPalm(p, wood, plain, fronds);
  buildDecor(coast.decor, wood, plain);

  return { wood: wood.merge(), plain: plain.merge(), stone: stone.merge(), fronds: fronds.merge() };
}

/** A pier: planks laid across two beams, posts under it down into the water, and rope rails on posts along both sides. */
function buildDock(d: CoastSpecs["docks"][number], index: number, wood: PartList, plain: PartList): void {
  const rand = lcg(d.seed * 7237 + index);
  // Built along local x, then turned for a pier that runs along z.
  const g = placementMatrix({ position: d.position, rotationY: d.axis === "x" ? 0 : Math.PI / 2 });
  const top = d.height;
  const half = d.length / 2;
  const hw = d.width / 2;
  const plank = 0.17;
  const n = Math.floor(d.length / plank);
  const step = d.length / n;
  for (let i = 0; i < n; i++) {
    const x = -half + step * (i + 0.5);
    const shade = new Color(pick(rand, PLANKS)).multiplyScalar(0.94 + rand() * 0.12);
    wood.add(box, shade, at(g, T(x, top - 0.025, (rand() - 0.5) * 0.01), S(step - 0.018, 0.045, d.width + (rand() - 0.5) * 0.05)));
  }
  // Two beams under the planks, and cross-beams every so often.
  for (const side of [-1, 1]) wood.add(box, "#5c3f27", at(g, T(0, top - 0.09, side * (hw - 0.12)), S(d.length, 0.1, 0.1)));
  // Posts: pairs at both sides every 1.8, going down into the water.
  const posts = Math.max(2, Math.round(d.length / 1.8) + 1);
  for (let k = 0; k < posts; k++) {
    const x = -half + 0.1 + (k * (d.length - 0.2)) / (posts - 1);
    for (const side of [-1, 1]) {
      const c = pick(rand, POST);
      wood.add(new CylinderGeometry(0.065, 0.075, 1.0 + top, 8), c, at(g, T(x, (top - 1.0) / 2 + 0.0, side * (hw - 0.07))));
      if (d.rails) {
        // A taller post above the deck with a rounded cap, and a rope that sags to the next one.
        wood.add(new CylinderGeometry(0.055, 0.065, 0.5, 8), c, at(g, T(x, top + 0.25, side * (hw - 0.07))));
        wood.add(new CylinderGeometry(0.07, 0.07, 0.04, 8), "#4a3220", at(g, T(x, top + 0.51, side * (hw - 0.07))));
        if (k < posts - 1) {
          const nx = -half + 0.1 + ((k + 1) * (d.length - 0.2)) / (posts - 1);
          const mid = (x + nx) / 2;
          const len = nx - x;
          plain.add(box, ROPE, at(g, T(mid, top + 0.4, side * (hw - 0.07)), S(len, 0.022, 0.022)));
          plain.add(box, ROPE, at(g, T(mid, top + 0.3, side * (hw - 0.07)), S(len * 0.8, 0.018, 0.018)));
        }
      }
    }
  }
  // The end of the pier: a mooring cleat, a coil of rope and a little lantern post on the seaward end.
  wood.add(box, "#4a3220", at(g, T(half - 0.25, top + 0.04, hw * 0.5), S(0.2, 0.05, 0.05)));
  plain.add(new TorusGeometry(0.1, 0.03, 5, 12), ROPE, at(g, T(half - 0.5, top + 0.03, -hw * 0.45), RX(Math.PI / 2)));
}

/** A lighthouse: stone footing and steps, a tower in banded white and terracotta, a door and windows, a gallery with a rail, a lantern room and a red roof. */
function buildLighthouse(l: CoastSpecs["lighthouses"][number], wood: PartList, plain: PartList, stone: PartList): void {
  const g = placementMatrix({ position: l.position, scale: l.scale });
  const rand = lcg(l.seed * 3119 + 5);
  // Footing: two rings of stone.
  stone.add(new CylinderGeometry(1.55, 1.7, 0.34, 18), "#b0a898", at(g, T(0, 0.17, 0)));
  stone.add(new CylinderGeometry(1.25, 1.4, 0.3, 18), "#c0b8a6", at(g, T(0, 0.48, 0)));
  // The tower: seven bands, narrowing as it rises.
  const bands = 7;
  const y0 = 0.63;
  const h = 1.0;
  const r0 = 0.98;
  const r1 = 0.62;
  for (let i = 0; i < bands; i++) {
    const t0 = i / bands;
    const t1 = (i + 1) / bands;
    const rb = r0 + (r1 - r0) * t0;
    const rt = r0 + (r1 - r0) * t1;
    plain.add(new CylinderGeometry(rt, rb, h, 18), i % 2 ? TERRACOTTA : WHITE, at(g, T(0, y0 + i * h + h / 2, 0)));
  }
  const top = y0 + bands * h;
  // A door with an arched top, and narrow windows spiralling up the tower, each with a pale frame.
  plain.add(box, "#4a3220", at(g, T(0, 1.15, 0.95), S(0.46, 0.8, 0.12)));
  plain.add(new CylinderGeometry(0.23, 0.23, 0.12, 10, 1, false, -Math.PI / 2, Math.PI), "#4a3220", at(g, T(0, 1.55, 0.95), RX(Math.PI / 2), RZ(Math.PI)));
  plain.add(box, "#e8c060", at(g, T(0.17, 1.15, 1.02), S(0.04, 0.04, 0.02)));
  for (let i = 0; i < 5; i++) {
    const a = 0.4 + i * 1.3;
    const y = 2.2 + i * 1.0;
    const r = r0 + (r1 - r0) * ((y - y0) / (bands * h)) - 0.02;
    const m = at(g, RY(a), T(0, y, r), RY(0));
    plain.add(box, "#f6efe0", at(m, S(0.26, 0.46, 0.06)));
    plain.add(box, "#2d3a4a", at(m, T(0, 0, 0.02), S(0.14, 0.34, 0.05)));
    plain.add(box, "#ffe9a0", at(m, T(0, 0.04, 0.045), S(0.1, 0.18, 0.01)));
  }
  // The gallery: a wide ring, a rail of posts and two rails, a collar under it.
  plain.add(new CylinderGeometry(1.0, 0.72, 0.28, 18), TERRACOTTA, at(g, T(0, top - 0.1, 0)));
  plain.add(new CylinderGeometry(1.08, 1.08, 0.08, 18), "#5c3f27", at(g, T(0, top + 0.06, 0)));
  const posts = 14;
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * Math.PI * 2;
    plain.add(box, "#f2ece0", at(g, T(Math.cos(a) * 1.02, top + 0.34, Math.sin(a) * 1.02), S(0.04, 0.5, 0.04)));
  }
  plain.add(new TorusGeometry(1.02, 0.025, 5, 28), "#f2ece0", at(g, T(0, top + 0.6, 0), RX(Math.PI / 2)));
  plain.add(new TorusGeometry(1.02, 0.018, 5, 28), "#f2ece0", at(g, T(0, top + 0.34, 0), RX(Math.PI / 2)));
  // The lantern room: a glass drum (pale gold: it looks lit), eight mullions, a floor and a ceiling.
  const lan = top + 0.1;
  plain.add(new CylinderGeometry(0.56, 0.56, 0.9, 16), "#fff0b8", at(g, T(0, lan + 0.45, 0)));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    plain.add(box, "#3a3a42", at(g, T(Math.cos(a) * 0.575, lan + 0.45, Math.sin(a) * 0.575), RY(-a), S(0.05, 0.92, 0.05)));
  }
  plain.add(new CylinderGeometry(0.62, 0.62, 0.07, 16), "#3a3a42", at(g, T(0, lan + 0.02, 0)));
  plain.add(new CylinderGeometry(0.64, 0.64, 0.08, 16), "#3a3a42", at(g, T(0, lan + 0.93, 0)));
  // The roof: a red cone with a ball and a spike, and a little weathervane.
  plain.add(new ConeGeometry(0.78, 0.7, 16), "#b8452a", at(g, T(0, lan + 1.3, 0)));
  plain.add(new SphereGeometry(0.1, 10, 8), "#b8452a", at(g, T(0, lan + 1.68, 0)));
  plain.add(new CylinderGeometry(0.012, 0.012, 0.4, 5), "#3a3a42", at(g, T(0, lan + 1.9, 0)));
  plain.add(box, "#e0654a", at(g, T(0.12, lan + 2.04, 0), RY(rand() * 0.5), S(0.2, 0.08, 0.01)));
}

/** A coconut palm: a trunk of ringed segments curving over, a hang of coconuts and a crown of eleven or so fronds. */
function buildPalm(p: CoastSpecs["palms"][number], wood: PartList, plain: PartList, fronds: PartList): void {
  const rand = lcg(p.seed * 6563 + 17);
  const heading = rand() * Math.PI * 2;
  const g = placementMatrix({ position: p.position, rotationY: heading, scale: p.scale });
  const height = 2.3 + rand() * 0.8;
  const bend = p.lean * (0.9 + rand() * 0.6);
  const segs = 9;
  // The centre line: it rises and leans over toward +x as it goes up.
  const point = (t: number): [number, number] => [bend * t * t * height * 0.55, t * height];
  const base = new Color(pick(rand, TRUNK));
  for (let i = 0; i < segs; i++) {
    const [x0, y0] = point(i / segs);
    const [x1, y1] = point((i + 1) / segs);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const tilt = Math.atan2(x1 - x0, y1 - y0);
    const r0 = 0.17 - 0.07 * (i / segs);
    const r1 = 0.17 - 0.07 * ((i + 1) / segs);
    const c = base.clone().multiplyScalar(i % 2 ? 0.88 : 1.04);
    wood.add(new CylinderGeometry(r1, r0, len * 1.04, 8), c, at(g, T((x0 + x1) / 2, (y0 + y1) / 2, 0), RZ(-tilt)));
  }
  const [cx, cy] = point(1);
  // Coconuts and the bright base of the crown.
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + rand();
    plain.add(new SphereGeometry(0.09, 7, 6), "#6a4a2a", at(g, T(cx + Math.cos(a) * 0.14, cy - 0.12, Math.sin(a) * 0.14)));
  }
  plain.add(new SphereGeometry(0.14, 8, 6), "#6f9a45", at(g, T(cx, cy + 0.04, 0)));
  // The fronds: each an arc outward and down, edges notched like leaflets, darker at the crown, brighter at the tips.
  const n = 11;
  for (let k = 0; k < n; k++) {
    const yaw = (k / n) * Math.PI * 2 + (rand() - 0.5) * 0.3;
    const len = 1.1 + rand() * 0.45;
    const rise = 0.55 + rand() * 0.35;
    const droop = 0.9 + rand() * 0.8;
    const color = new Color(pick(rand, FROND));
    fronds.addBaked(frondGeometry(len, rise, droop, color), at(g, T(cx, cy + 0.05, 0), RY(yaw)));
  }
}

/** One palm frond lying along +x from the origin, arching up then down, as a notched ribbon with a `sway` weight per vertex. */
function frondGeometry(length: number, rise: number, droop: number, color: Color): BufferGeometry {
  const segs = 12;
  const pos: number[] = [];
  const col: number[] = [];
  const sway: number[] = [];
  const idx: number[] = [];
  const dark = color.clone().multiplyScalar(0.7);
  const light = color.clone().multiplyScalar(1.25);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = t * length;
    const y = rise * t - droop * t * t;
    // Width: widest a third of the way out, notched on alternate points so the edge looks like leaflets.
    const w = 0.26 * Math.sin(Math.PI * Math.pow(t, 0.75)) * (i % 2 ? 0.55 : 1) + 0.005;
    const c = dark.clone().lerp(light, t);
    // Each side drops a little below the midrib (a shallow V).
    for (const side of [-1, 1]) {
      pos.push(x, y - w * 0.28, side * w);
      col.push(c.r, c.g, c.b);
      sway.push(t);
    }
    pos.push(x, y, 0);
    col.push(c.r * 0.9, c.g * 0.9, c.b * 0.9);
    sway.push(t);
  }
  const row = 3;
  for (let i = 0; i < segs; i++) {
    const a = i * row;
    const b = (i + 1) * row;
    // left, right and the midrib: four triangles (two quads) per segment, both faces drawn by the material.
    idx.push(a, b, a + 2, a + 2, b, b + 2, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("sway", new Float32BufferAttribute(sway, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}
