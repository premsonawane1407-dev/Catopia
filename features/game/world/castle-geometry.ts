// Gloomwhisk Castle, built in code like the piers and the lighthouse: round towers with banded shafts and slate spires, walls with merlons
// (and walls that have fallen in), great halls with buttresses and pointed windows, a gatehouse with open doors, a chapel, gravestones,
// stone cat gargoyles and dead trees. Everything is merged into five meshes: `stone`, `slate` (roofs), `wood`, `plain` (ivy, rubble, iron,
// cloth) and `glow` (the windows, which are lit purple and drawn without lighting so they bloom).
import { BoxGeometry, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Matrix4, Shape, SphereGeometry, TorusGeometry } from "three";
import { GATE_MASS, wallStretches, type CastleSpecs } from "./map/castle";
import { PartList, lcg } from "./part-list";

export interface CastleGeometries {
  stone: BufferGeometry;
  slate: BufferGeometry;
  /** Plaster and daub: smooth walls with the plaster detail map. */
  plaster: BufferGeometry;
  wood: BufferGeometry;
  plain: BufferGeometry;
  glow: BufferGeometry;
}

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);
const RX = (a: number) => new Matrix4().makeRotationX(a);
const RY = (a: number) => new Matrix4().makeRotationY(a);
const RZ = (a: number) => new Matrix4().makeRotationZ(a);
const at = (group: Matrix4, ...steps: Matrix4[]) => steps.reduce((m, s) => m.multiply(s), group.clone());
const pick = <A,>(rand: () => number, list: readonly A[]): A => list[Math.floor(rand() * list.length)];

const box = new BoxGeometry(1, 1, 1);
const STONE = ["#a29dae", "#9791a7", "#aeaabb", "#8d889d"];
const DARK_STONE = "#5d5870";
const SLATE = ["#4a3f6b", "#43385f", "#52467a", "#3d3358"];
const WOOD = ["#5a3d28", "#4d3322", "#664630"];
const IVY = ["#2f5a3a", "#3a6b42", "#2a4f35", "#477a48"];
const GOLD = "#d4a93c";
const IRON = "#2c2a33";
const BANNER = "#5c2c80";
const VOID = "#120d1c";
/** Window light: brighter than white in the red and blue so it blooms, and unlit. */
const WINDOW = new Color().setRGB(0.95, 0.5, 1.75);
const WINDOW_WARM = new Color().setRGB(1.8, 1.0, 0.45);
const FLAME_ORANGE = new Color().setRGB(2.2, 1.0, 0.25);
const FLAME_ORANGE_CORE = new Color().setRGB(2.4, 1.8, 0.8);
const FLAME_BLUE = new Color().setRGB(0.35, 1.0, 2.4);
const FLAME_BLUE_CORE = new Color().setRGB(1.1, 1.8, 2.6);

interface Lists {
  stone: PartList;
  slate: PartList;
  plaster: PartList;
  wood: PartList;
  plain: PartList;
  glow: PartList;
}

export function buildCastleGeometries(castle: CastleSpecs): CastleGeometries {
  // Every part remembers the height of the ground it stands on, for the weathering shader.
  const l: Lists = { stone: new PartList(true), slate: new PartList(true), plaster: new PartList(true), wood: new PartList(true), plain: new PartList(true), glow: new PartList(true) };
  const on = (y: number) => {
    for (const list of Object.values(l)) list.ground = y;
  };
  castle.towers.forEach((t) => (on(t.position[1]), buildTower(t, l)));
  castle.walls.forEach((w) => (on(w.base), buildWall(w, l)));
  castle.keeps.forEach((k) => (on(k.position[1]), buildKeep(k, l)));
  castle.gates.forEach((g) => (on(g.position[1]), buildGate(g, l)));
  castle.chapels.forEach((c) => (on(c.position[1]), buildChapel(c, l)));
  castle.gravestones.forEach((g) => (on(g.position[1]), buildGravestone(g, l)));
  castle.gargoyles.forEach((g) => (on(g.position[1]), buildGargoyle(g, l)));
  castle.deadTrees.forEach((t) => (on(t.position[1]), buildDeadTree(t, l)));
  castle.braziers.forEach((b) => (on(b.position[1]), buildBrazier(b, l)));
  castle.cottages.forEach((c) => (on(c.position[1]), buildCottage(c, l)));
  castle.balustrades.forEach((b) => (on(b.base), buildBalustrade(b, l)));
  castle.litter.forEach((t) => (on(t.position[1]), buildLitter(t, l)));
  return { stone: l.stone.merge(), slate: l.slate.merge(), plaster: l.plaster.merge(), wood: l.wood.merge(), plain: l.plain.merge(), glow: l.glow.merge() };
}

/** A tall pointed window set into a face: `m` puts its centre on the wall, facing out along +z. A dark frame, the lit glass, a pointed head. */
function gothicWindow(l: Lists, m: Matrix4, w: number, h: number, color: Color = WINDOW): void {
  const s = w / Math.SQRT2;
  l.stone.add(box, DARK_STONE, at(m, T(0, 0, 0.02), S(w + 0.22, h + 0.2, 0.1)));
  l.stone.add(box, DARK_STONE, at(m, T(0, h / 2, 0.02), RZ(Math.PI / 4), S(s * 1.18, s * 1.18, 0.1)));
  l.glow.add(box, color, at(m, T(0, 0, 0.09), S(w, h, 0.03)));
  l.glow.add(box, color, at(m, T(0, h / 2, 0.09), RZ(Math.PI / 4), S(s, s, 0.03)));
  // A mullion and a sill, so it reads as a window and not a lit panel.
  l.stone.add(box, DARK_STONE, at(m, T(0, h * 0.05, 0.12), S(0.06, h * 1.1, 0.05)));
  l.stone.add(box, "#a09bb0", at(m, T(0, -h / 2 - 0.1, 0.08), S(w + 0.4, 0.1, 0.22)));
}

/** A patch of ivy: leaf clumps climbing a face, `m` at the foot (facing out along +z). */
function ivyPatch(l: Lists, rand: () => number, m: Matrix4, width: number, height: number): void {
  const n = Math.round(width * height * 3.2);
  for (let i = 0; i < n; i++) {
    const t = Math.pow(rand(), 1.4);
    const x = (rand() - 0.5) * width * (1 - t * 0.5);
    const y = t * height;
    const r = 0.16 + rand() * 0.22;
    l.plain.add(new SphereGeometry(r, 5, 4), pick(rand, IVY), at(m, T(x, y, 0.06 + r * 0.3), S(1.25, 1, 0.6)));
  }
  // A few vines hanging beyond the clumps.
  for (let i = 0; i < Math.ceil(width * 1.5); i++) l.plain.add(box, IVY[2], at(m, T((rand() - 0.5) * width, height * 0.5 * rand(), 0.07), S(0.05, 0.4 + rand() * 0.9, 0.04)));
}

function buildTower(t: CastleSpecs["towers"][number], l: Lists): void {
  const rand = lcg(t.seed * 4513 + 11);
  const g = new Matrix4().makeTranslation(t.position[0], t.position[1], t.position[2]);
  const r = t.radius;
  const h = t.height;
  const shade = (i: number) => STONE[i % STONE.length];
  // Plinth, then the shaft in stacked drums of slightly different stone, narrowing as it rises.
  l.stone.add(new CylinderGeometry(r * 1.13, r * 1.2, 0.9, 16), DARK_STONE, at(g, T(0, 0.45, 0)));
  const drums = Math.max(2, Math.round(h / 2.4));
  for (let i = 0; i < drums; i++) {
    const a = i / drums;
    const b = (i + 1) / drums;
    const ra = r * (1 - 0.07 * a);
    const rb = r * (1 - 0.07 * b);
    const y0 = 0.9 + (h - 0.9) * a;
    const y1 = 0.9 + (h - 0.9) * b;
    l.stone.add(new CylinderGeometry(rb, ra, y1 - y0, 16), shade(i), at(g, T(0, (y0 + y1) / 2, 0)));
    l.stone.add(new CylinderGeometry(rb * 1.045, rb * 1.045, 0.18, 16), "#a09bb0", at(g, T(0, y1 - 0.09, 0)));
  }
  const top = h;
  const rTop = r * 0.93;
  // The corbelled top: a wider ring on a flare.
  l.stone.add(new CylinderGeometry(rTop * 1.22, rTop * 0.98, 0.7, 16), "#8a8499", at(g, T(0, top + 0.2, 0)));
  const ringY = top + 0.55;
  // Slit windows lit purple, spread over the side the camera sees.
  const rows = Math.max(1, Math.floor((h - 3) / 2.8));
  for (let i = 0; i < t.windows; i++) {
    const a = t.windows === 1 ? 0 : -1.7 + (3.4 * i) / (t.windows - 1);
    const y = 2.4 + (i % rows) * 2.8 + (rand() - 0.5) * 0.4;
    if (y > h - 1.2) continue;
    const rr = r * (1 - 0.07 * ((y - 0.9) / (h - 0.9))) - 0.02;
    gothicWindow(l, at(g, RY(a), T(0, y, rr)), 0.34, 0.85);
  }
  // Ivy up the near side.
  if (t.ivy > 0) {
    const patches = Math.round(2 + t.ivy * 4);
    for (let i = 0; i < patches; i++) {
      const a = -1.5 + rand() * 3;
      ivyPatch(l, rand, at(g, RY(a), T((rand() - 0.5) * 0.4, 0.4, r * 0.98)), 0.8 + rand() * 1.1, h * (0.25 + t.ivy * 0.5) * (0.5 + rand() * 0.5));
    }
  }
  // The roof.
  const base = at(g, T(0, ringY, 0));
  if (t.roof === "broken") {
    // Half the merlons are gone, the rest are chipped, and stones lie about the foot.
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (i > 6 && i < 11) continue;
      const hh = 0.5 + rand() * 0.5;
      l.stone.add(box, pick(rand, STONE), at(base, T(Math.sin(a) * rTop * 1.15, hh / 2 - 0.02, Math.cos(a) * rTop * 1.15), RY(a), S(0.6, hh, 0.45)));
    }
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2;
      const d = r * (1.3 + rand() * 1.1);
      l.stone.add(box, pick(rand, STONE), at(g, T(Math.sin(a) * d, 0.18, Math.cos(a) * d), RY(rand() * 3), S(0.4 + rand() * 0.5, 0.3 + rand() * 0.3, 0.4 + rand() * 0.4)));
    }
    return;
  }
  if (t.roof === "cone") {
    l.slate.add(new ConeGeometry(r * 1.25, r * 1.9, 14), pick(rand, SLATE), at(base, T(0, r * 0.95, 0)));
  } else if (t.roof === "needle") {
    l.stone.add(new CylinderGeometry(rTop * 0.82, rTop * 0.9, 1.3, 12), "#8a8499", at(base, T(0, 0.65, 0)));
    l.slate.add(new ConeGeometry(r * 1.0, r * 5.4, 12), pick(rand, SLATE), at(base, T(0, 1.3 + r * 2.7, 0)));
  } else {
    l.slate.add(new ConeGeometry(r * 1.3, r * 3.2, 14), pick(rand, SLATE), at(base, T(0, r * 1.6, 0)));
    // Dormer-like gables on the spire, each with a small lit window.
    for (let i = 0; i < 3; i++) {
      const a = -0.9 + i * 0.9;
      const y = r * 0.55;
      const rr = r * 1.3 * (1 - y / (r * 3.2)) * 0.98;
      l.slate.add(new ConeGeometry(0.36, 0.55, 4), SLATE[0], at(base, RY(a), T(0, y + 0.25, rr), RY(Math.PI / 4)));
      l.glow.add(box, WINDOW, at(base, RY(a), T(0, y + 0.02, rr + 0.03), S(0.13, 0.22, 0.04)));
    }
  }
  // A weathered finial: a gold ball on a spike, and a little pennant.
  const spireTop = t.roof === "needle" ? 1.3 + r * 5.4 : t.roof === "cone" ? r * 1.9 : r * 3.2;
  l.plain.add(new CylinderGeometry(0.025, 0.04, 0.9, 5), IRON, at(base, T(0, spireTop + 0.35, 0)));
  l.plain.add(new SphereGeometry(0.1, 8, 6), GOLD, at(base, T(0, spireTop + 0.05, 0)));
  l.plain.add(box, BANNER, at(base, T(0.28, spireTop + 0.65, 0), RY(rand() * 0.6), S(0.5, 0.2, 0.02)));
}

function buildWall(w: CastleSpecs["walls"][number], l: Lists): void {
  const rand = lcg(w.seed * 2711 + 3);
  const alongX = w.from[1] === w.to[1];
  const len = Math.abs(alongX ? w.to[0] - w.from[0] : w.to[1] - w.from[1]);
  const cx = (w.from[0] + w.to[0]) / 2;
  const cz = (w.from[1] + w.to[1]) / 2;
  // Built along local x, from -len/2 to +len/2; a wall along z is turned a quarter, so local +z (the outside the camera sees) stays south for an x wall.
  const g = at(new Matrix4().makeTranslation(cx, w.base, cz), RY(alongX ? 0 : -Math.PI / 2));
  const dir = alongX ? Math.sign(w.to[0] - w.from[0]) || 1 : Math.sign(w.to[1] - w.from[1]) || 1;
  const t = w.thickness;
  const h = w.height;
  for (const [s, e] of wallStretches(w)) {
    const L = (e - s) * len;
    const mid = ((s + e) / 2 - 0.5) * len * dir;
    const body = at(g, T(mid, 0, 0));
    const courses = Math.max(2, Math.round(h / 1.6));
    for (let i = 0; i < courses; i++) l.stone.add(box, STONE[(i + Math.floor(s * 7)) % STONE.length], at(body, T(0, ((i + 0.5) * h) / courses, 0), S(L, h / courses + 0.01, t)));
    l.stone.add(box, "#a09bb0", at(body, T(0, h + 0.12, 0), S(L + 0.08, 0.26, t + 0.34)));
    l.stone.add(box, DARK_STONE, at(body, T(0, 0.28, 0), S(L + 0.12, 0.56, t + 0.3)));
    if (w.battlements) {
      const n = Math.max(1, Math.floor(L / 1.3));
      const step = L / n;
      for (let i = 0; i < n; i++) {
        const x = -L / 2 + step * (i + 0.5);
        for (const side of [-1, 1]) {
          // Some merlons are chipped.
          const hh = rand() < 0.15 ? 0.35 : 0.72;
          l.stone.add(box, pick(rand, STONE), at(body, T(x, h + 0.25 + hh / 2, side * (t / 2 + 0.05)), S(step * 0.58, hh, 0.32)));
        }
      }
    }
    // Buttresses on the south face, and arrow slits between them.
    const nb = Math.max(0, Math.floor(L / 7));
    for (let i = 0; i < nb; i++) {
      const x = -L / 2 + (L * (i + 0.5)) / nb;
      l.stone.add(box, DARK_STONE, at(body, T(x, h * 0.36, t / 2 + 0.3), S(0.9, h * 0.72, 0.6)));
      l.stone.add(box, "#8a8499", at(body, T(x, h * 0.74, t / 2 + 0.22), RX(-0.5), S(0.9, 0.5, 0.5)));
      if (Math.abs(x + 2) < L / 2 - 0.6) gothicWindow(l, at(body, T(x + 2, h * 0.62, t / 2 + 0.02)), 0.2, 0.7, WINDOW);
    }
    if (w.ivy > 0) {
      const patches = Math.round((L / 8) * (0.5 + w.ivy * 3));
      for (let i = 0; i < patches; i++) ivyPatch(l, rand, at(body, T((rand() - 0.5) * L * 0.9, 0.3, t / 2 + 0.03)), 0.9 + rand() * 1.5, h * (0.3 + w.ivy * 0.4) * (0.5 + rand() * 0.6));
    }
  }
  // Rubble in a broken wall's gap, and a stepped broken edge on either side.
  if (w.broken) {
    const a = (Math.min(...w.broken) - 0.5) * len * dir;
    const b = (Math.max(...w.broken) - 0.5) * len * dir;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    for (let i = 0; i < Math.ceil((hi - lo) * 1.3); i++) {
      const x = lo + rand() * (hi - lo);
      l.stone.add(box, pick(rand, STONE), at(g, T(x, 0.2 + rand() * 0.15, (rand() - 0.5) * t * 1.6), RY(rand() * 3), S(0.4 + rand() * 0.6, 0.3 + rand() * 0.4, 0.35 + rand() * 0.5)));
    }
  }
}

/** A triangular gable: a stone face under the roof's end, `w` wide, `rh` tall, `depth` thick. */
function gableGeometry(w: number, rh: number, depth: number): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, rh);
  shape.closePath();
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

function buildKeep(k: CastleSpecs["keeps"][number], l: Lists): void {
  const rand = lcg(k.seed * 1993 + 9);
  const [w, d] = k.size;
  const h = k.height;
  const g = new Matrix4().makeTranslation(k.position[0], k.position[1], k.position[2]);
  // Walls in stacked courses, a plinth, a string course and a cornice.
  const courses = Math.max(3, Math.round(h / 1.5));
  for (let i = 0; i < courses; i++) l.stone.add(box, STONE[i % STONE.length], at(g, T(0, ((i + 0.5) * h) / courses, 0), S(w, h / courses + 0.01, d)));
  l.stone.add(box, DARK_STONE, at(g, T(0, 0.4, 0), S(w + 0.5, 0.8, d + 0.5)));
  l.stone.add(box, "#a09bb0", at(g, T(0, h * 0.5, 0), S(w + 0.3, 0.2, d + 0.3)));
  l.stone.add(box, "#a09bb0", at(g, T(0, h + 0.15, 0), S(w + 0.7, 0.35, d + 0.7)));
  // Buttresses at the corners and between the windows.
  const bays = Math.max(2, Math.round(w / 4.2));
  for (let i = 0; i <= bays; i++) {
    const x = -w / 2 + (w * i) / bays;
    // The doors have no buttress in front of them.
    if (k.door && Math.abs(x) < 2.4) continue;
    l.stone.add(box, DARK_STONE, at(g, T(x, h * 0.4, d / 2 + 0.35), S(0.9, h * 0.8, 0.8)));
    l.stone.add(box, "#8a8499", at(g, T(x, h * 0.84, d / 2 + 0.28), RX(-0.55), S(0.9, 0.6, 0.55)));
    l.stone.add(new ConeGeometry(0.28, 0.9, 4), "#8a8499", at(g, T(x, h + 0.8, d / 2 + 0.05), RY(Math.PI / 4)));
  }
  // Tall pointed windows between the buttresses, in rows, each row a little shorter going up.
  for (let row = 0; row < k.rows; row++) {
    const y = h * (0.28 + (row * 0.5) / k.rows) + 0.5;
    const wh = Math.min(2.8, (h / (k.rows + 0.6)) * 0.62);
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / bays;
      if (k.door && row === 0 && Math.abs(x) < w / bays * 0.6 + 0.1) continue;
      gothicWindow(l, at(g, T(x, y + wh / 2, d / 2 + 0.02)), 0.75, wh, rand() < 0.28 ? WINDOW : WINDOW_WARM);
    }
  }
  // The two side faces get windows too (the camera sees them as it drifts).
  for (const side of [-1, 1]) {
    const nSide = Math.max(1, Math.round(d / 4.2));
    for (let i = 0; i < nSide; i++) gothicWindow(l, at(g, T(side * (w / 2 + 0.02), h * 0.55, -d / 2 + (d * (i + 0.5)) / nSide), RY(side * Math.PI / 2)), 0.7, 2.0, WINDOW_WARM);
  }
  // The roof: two slate slopes with a ridge, a stone gable at each end, a rose window in the front one.
  const rh = k.roofHeight;
  const slope = Math.atan2(rh, w / 2 + 0.4);
  const slab = Math.hypot(w / 2 + 0.4, rh);
  for (const side of [-1, 1]) roofCourses(l, rand, at(g, T(side * (w / 4 + 0.2), h + 0.35 + rh / 2 - 0.1, 0), RZ(-side * slope)), slab, d + 1.2, SLATE);
  l.stone.add(box, "#a09bb0", at(g, T(0, h + 0.4 + rh, 0), S(0.4, 0.3, d + 1.3)));
  for (const end of [-1, 1]) l.stone.add(gableGeometry(w + 0.2, rh, 0.6), STONE[1], at(g, T(0, h + 0.2, end * (d / 2 - 0.1))));
  const roseY = h + rh * 0.42;
  const rose = at(g, T(0, roseY, d / 2 + 0.28));
  l.stone.add(new TorusGeometry(Math.min(1.1, rh * 0.28), 0.14, 6, 18), "#a09bb0", rose);
  l.glow.add(new CircleGeometry(Math.min(1.1, rh * 0.28), 18), WINDOW, at(rose, T(0, 0, 0.02)));
  for (let i = 0; i < 6; i++) l.stone.add(box, DARK_STONE, at(rose, T(0, 0, 0.05), RZ((i * Math.PI) / 6), S(0.05, Math.min(1.1, rh * 0.28) * 2, 0.04)));
  // Pinnacles at the gable feet, and a finial on the ridge.
  for (const sx of [-1, 1]) l.stone.add(new ConeGeometry(0.4, 1.6, 4), "#8a8499", at(g, T(sx * (w / 2 + 0.2), h + 0.9, d / 2 + 0.2), RY(Math.PI / 4)));
  l.plain.add(new CylinderGeometry(0.03, 0.05, 1.3, 5), IRON, at(g, T(0, h + rh + 1.0, d / 2 - 0.2)));
  l.plain.add(new SphereGeometry(0.13, 8, 6), GOLD, at(g, T(0, h + rh + 0.55, d / 2 - 0.2)));
  // The great doors: a pointed arch of dark stone, two leaves of old wood with iron straps, and a stone step.
  if (k.door) {
    const dw = Math.min(3, w / bays - 0.8);
    const dh = Math.min(4.2, h * 0.5);
    const m = at(g, T(0, 0, d / 2 + 0.05));
    l.stone.add(box, DARK_STONE, at(m, T(0, dh / 2, 0.02), S(dw + 0.7, dh, 0.25)));
    l.stone.add(box, DARK_STONE, at(m, T(0, dh, 0.02), RZ(Math.PI / 4), S((dw + 0.7) / Math.SQRT2, (dw + 0.7) / Math.SQRT2, 0.25)));
    for (const side of [-1, 1]) {
      l.wood.add(box, pick(rand, WOOD), at(m, T(side * dw / 4, dh / 2, 0.16), S(dw / 2 - 0.03, dh, 0.14)));
      for (const y of [0.25, 0.5, 0.75]) l.plain.add(box, IRON, at(m, T(side * dw / 4, dh * y, 0.25), S(dw / 2 - 0.1, 0.1, 0.04)));
      l.plain.add(new SphereGeometry(0.1, 6, 5), GOLD, at(m, T(side * 0.2, dh * 0.45, 0.28)));
    }
    l.wood.add(box, WOOD[0], at(m, T(0, dh, 0.16), RZ(Math.PI / 4), S(dw / Math.SQRT2, dw / Math.SQRT2, 0.14)));
    l.stone.add(box, "#a09bb0", at(m, T(0, 0.07, 0.9), S(dw + 1.4, 0.14, 1.3)));
  }
  if (k.ivy > 0) for (let i = 0; i < Math.round(2 + k.ivy * 6); i++) ivyPatch(l, rand, at(g, T((rand() - 0.5) * w * 0.9, 0.4, d / 2 + 0.05)), 1 + rand() * 1.8, h * (0.3 + k.ivy * 0.5) * (0.5 + rand() * 0.5));
}

function buildGate(gt: CastleSpecs["gates"][number], l: Lists): void {
  const rand = lcg(gt.seed * 3371 + 7);
  const g = new Matrix4().makeTranslation(gt.position[0], gt.position[1], gt.position[2]);
  const o = gt.opening;
  const h = gt.height;
  const d = gt.depth;
  const archRect = h * 0.5;
  for (const side of [-1, 1]) {
    const cx = side * (o / 2 + GATE_MASS / 2);
    const courses = Math.max(3, Math.round(h / 1.5));
    for (let i = 0; i < courses; i++) l.stone.add(box, STONE[(i + (side > 0 ? 1 : 0)) % STONE.length], at(g, T(cx, ((i + 0.5) * h) / courses, 0), S(GATE_MASS, h / courses + 0.01, d)));
    l.stone.add(box, DARK_STONE, at(g, T(cx, 0.4, 0), S(GATE_MASS + 0.4, 0.8, d + 0.4)));
    l.stone.add(box, "#a09bb0", at(g, T(cx, h + 0.15, 0), S(GATE_MASS + 0.5, 0.32, d + 0.5)));
    // Merlons and a turret on the outer corner.
    for (let i = 0; i < 4; i++) for (const fz of [-1, 1]) l.stone.add(box, pick(rand, STONE), at(g, T(cx - GATE_MASS / 2 + 0.4 + i * (GATE_MASS - 0.8) / 3, h + 0.7, fz * (d / 2 + 0.05)), S(0.5, 0.7, 0.3)));
    const tx = cx + side * (GATE_MASS / 2 - 0.2);
    l.stone.add(new CylinderGeometry(1.0, 1.1, 3.2, 12), STONE[2], at(g, T(tx, h + 1.6, d / 2 - 0.5)));
    l.stone.add(new CylinderGeometry(1.25, 1.0, 0.5, 12), "#8a8499", at(g, T(tx, h + 3.3, d / 2 - 0.5)));
    l.slate.add(new ConeGeometry(1.3, 3.0, 12), pick(rand, SLATE), at(g, T(tx, h + 5.0, d / 2 - 0.5)));
    l.plain.add(new SphereGeometry(0.1, 8, 6), GOLD, at(g, T(tx, h + 6.6, d / 2 - 0.5)));
    gothicWindow(l, at(g, RY(side * 0.5), T(tx, h + 1.7, d / 2 - 0.5 + 0.98)), 0.3, 0.8);
    // Two lit slits on the mass, and a banner hanging between them.
    for (const wy of [h * 0.7, h * 0.7 + 1.5]) gothicWindow(l, at(g, T(cx + side * 0.9, wy, d / 2 + 0.02)), 0.3, 0.8, WINDOW_WARM);
    l.plain.add(box, BANNER, at(g, T(cx - side * 0.5, h * 0.5, d / 2 + 0.09), S(1.1, h * 0.5, 0.06)));
    l.plain.add(box, GOLD, at(g, T(cx - side * 0.5, h * 0.5 + h * 0.25 - 0.05, d / 2 + 0.13), S(1.18, 0.08, 0.05)));
    l.plain.add(box, GOLD, at(g, T(cx - side * 0.5, h * 0.55, d / 2 + 0.13), RZ(Math.PI / 4), S(0.32, 0.32, 0.04)));
    l.plain.add(new ConeGeometry(0.55, 0.5, 3), BANNER, at(g, T(cx - side * 0.5, h * 0.25 - 0.2, d / 2 + 0.09), RZ(Math.PI), RY(0), S(1, 1, 0.12)));
  }
  // The lintel over the opening, with the arch painted on its face: a dark pointed shape over the straight sides of the opening.
  l.stone.add(box, STONE[0], at(g, T(0, (archRect + h) / 2, 0), S(o + 0.02, h - archRect, d)));
  l.stone.add(box, VOID, at(g, T(0, archRect + o * 0.2, d / 2 + 0.02), S(o - 0.1, o * 0.4, 0.04)));
  l.stone.add(box, VOID, at(g, T(0, archRect + o * 0.4, d / 2 + 0.02), RZ(Math.PI / 4), S((o - 0.1) / Math.SQRT2, (o - 0.1) / Math.SQRT2, 0.04)));
  // The arch's moulding: two stone slabs and a pointed keystone.
  l.stone.add(box, "#a09bb0", at(g, T(0, archRect + o * 0.62, d / 2 + 0.07), RZ(Math.PI / 4), S((o + 0.5) / Math.SQRT2, 0.28, 0.1)));
  // Portcullis teeth hanging from the lintel, and the double doors standing open against the walls of the passage.
  const bars = Math.floor(o / 0.4);
  for (let i = 0; i < bars; i++) l.plain.add(new ConeGeometry(0.05, 0.9, 5), IRON, at(g, T(-o / 2 + o * (i + 0.5) / bars, archRect - 0.4, d / 2 - 0.25), RZ(Math.PI)));
  l.plain.add(box, IRON, at(g, T(0, archRect + 0.04, d / 2 - 0.25), S(o, 0.1, 0.1)));
  for (const side of [-1, 1]) {
    const leaf = at(g, T(side * (o / 2 - 0.05), 0, -d / 2 + 0.3), RY(side * 1.25));
    l.wood.add(box, pick(rand, WOOD), at(leaf, T(-side * o / 4, archRect / 2, 0), S(o / 2 - 0.05, archRect, 0.2)));
    for (const y of [0.25, 0.75]) l.plain.add(box, IRON, at(leaf, T(-side * o / 4, archRect * y, side * 0.1), S(o / 2 - 0.1, 0.12, 0.05)));
  }
  // Paving through the passage.
  l.stone.add(box, "#6f6a80", at(g, T(0, 0.04, 0), S(o, 0.08, d)));
}

function buildChapel(c: CastleSpecs["chapels"][number], l: Lists): void {
  const rand = lcg(c.seed * 1511 + 13);
  const g = new Matrix4().makeTranslation(c.position[0], c.position[1], c.position[2]);
  const w = 4.4;
  const d = 5.6;
  const h = 3.0;
  const rh = 2.3;
  const courses = 3;
  for (let i = 0; i < courses; i++) l.stone.add(box, STONE[i % STONE.length], at(g, T(0, ((i + 0.5) * h) / courses, 0), S(w, h / courses + 0.01, d)));
  l.stone.add(box, DARK_STONE, at(g, T(0, 0.3, 0), S(w + 0.4, 0.6, d + 0.4)));
  const slope = Math.atan2(rh, w / 2 + 0.3);
  const slab = Math.hypot(w / 2 + 0.3, rh);
  for (const side of [-1, 1]) roofCourses(l, rand, at(g, T(side * (w / 4 + 0.15), h + 0.2 + rh / 2, 0), RZ(-side * slope)), slab, d + 0.8, SLATE);
  l.stone.add(box, "#a09bb0", at(g, T(0, h + 0.25 + rh, 0), S(0.3, 0.25, d + 0.9)));
  l.stone.add(gableGeometry(w + 0.1, rh, 0.5), STONE[1], at(g, T(0, h + 0.1, d / 2 - 0.1)));
  l.stone.add(gableGeometry(w + 0.1, rh, 0.5), STONE[1], at(g, T(0, h + 0.1, -d / 2 + 0.1)));
  // The bell turret on the front gable: four open arches, a bell, a spire and a cross.
  const tz = d / 2 - 0.9;
  l.stone.add(box, STONE[2], at(g, T(0, h + rh + 0.9, tz), S(1.3, 1.5, 1.3)));
  for (const [dx, dz, ry] of [[0, 0.66, 0], [0, -0.66, 0], [0.66, 0, Math.PI / 2], [-0.66, 0, Math.PI / 2]] as const) l.stone.add(box, VOID, at(g, T(dx, h + rh + 0.95, tz + dz), RY(ry), S(0.5, 0.9, 0.06)));
  l.plain.add(new SphereGeometry(0.28, 8, 6), GOLD, at(g, T(0, h + rh + 0.75, tz)));
  l.slate.add(new ConeGeometry(1.0, 2.0, 4), SLATE[2], at(g, T(0, h + rh + 2.65, tz), RY(Math.PI / 4)));
  l.plain.add(box, IRON, at(g, T(0, h + rh + 3.95, tz), S(0.05, 0.7, 0.05)));
  l.plain.add(box, IRON, at(g, T(0, h + rh + 3.95, tz), S(0.4, 0.05, 0.05)));
  // A pointed purple window, a door of old wood under a pointed arch, ivy and a lit slit on each side.
  gothicWindow(l, at(g, T(0, h * 0.78, d / 2 + 0.02)), 0.8, 0.9);
  l.stone.add(box, DARK_STONE, at(g, T(0, 0.9, d / 2 + 0.04), S(1.3, 1.8, 0.2)));
  l.stone.add(box, DARK_STONE, at(g, T(0, 1.8, d / 2 + 0.04), RZ(Math.PI / 4), S(1.3 / Math.SQRT2, 1.3 / Math.SQRT2, 0.2)));
  l.wood.add(box, WOOD[0], at(g, T(0, 0.85, d / 2 + 0.12), S(1.05, 1.7, 0.12)));
  l.wood.add(box, WOOD[0], at(g, T(0, 1.7, d / 2 + 0.12), RZ(Math.PI / 4), S(1.05 / Math.SQRT2, 1.05 / Math.SQRT2, 0.12)));
  for (const side of [-1, 1]) gothicWindow(l, at(g, T(side * (w / 2 + 0.02), h * 0.55, 0), RY(side * Math.PI / 2)), 0.5, 1.0, WINDOW_WARM);
  ivyPatch(l, rand, at(g, T(-1.4, 0.3, d / 2 + 0.04)), 1.3, 2.4);
  ivyPatch(l, rand, at(g, T(1.7, 0.3, d / 2 + 0.04)), 0.9, 1.6);
}

function buildGravestone(gs: CastleSpecs["gravestones"][number], l: Lists): void {
  const rand = lcg(gs.seed * 827 + 5);
  const g = at(new Matrix4().makeTranslation(gs.position[0], gs.position[1], gs.position[2]), RY(gs.rotationY), RZ((rand() - 0.5) * 2 * gs.lean));
  const c = pick(rand, ["#7d788d", "#6f6a80", "#8a8499"]);
  l.stone.add(box, DARK_STONE, at(g, T(0, 0.04, 0), S(0.62, 0.08, 0.3)));
  if (gs.kind === "cross") {
    l.stone.add(box, c, at(g, T(0, 0.5, 0), S(0.16, 0.9, 0.12)));
    l.stone.add(box, c, at(g, T(0, 0.68, 0), S(0.5, 0.15, 0.12)));
  } else if (gs.kind === "round") {
    l.stone.add(box, c, at(g, T(0, 0.3, 0), S(0.48, 0.5, 0.12)));
    l.stone.add(new CylinderGeometry(0.24, 0.24, 0.12, 12), c, at(g, T(0, 0.55, 0), RX(Math.PI / 2)));
  } else {
    l.stone.add(box, c, at(g, T(0, 0.38, 0), S(0.5, 0.68, 0.12)));
    l.stone.add(box, c, at(g, T(0, 0.74, 0), S(0.38, 0.1, 0.12)));
  }
  l.plain.add(new SphereGeometry(0.1, 5, 4), IVY[rand() < 0.5 ? 0 : 1], at(g, T((rand() - 0.5) * 0.3, 0.1, 0.07), S(1.6, 0.7, 0.8)));
}

function buildGargoyle(gg: CastleSpecs["gargoyles"][number], l: Lists): void {
  const rand = lcg(gg.seed * 1301 + 2);
  const g = at(new Matrix4().makeTranslation(gg.position[0], gg.position[1] + gg.y, gg.position[2]), RY(gg.rotationY), S(gg.scale, gg.scale, gg.scale));
  const c = pick(rand, ["#6a6579", "#5d5870", "#767186"]);
  l.stone.add(box, DARK_STONE, at(g, T(0, 0.08, 0), S(0.9, 0.16, 0.9)));
  // A crouching cat: haunches, chest, head with pricked ears, a curled tail and folded wings.
  l.stone.add(new SphereGeometry(0.3, 8, 6), c, at(g, T(0, 0.4, -0.12), S(1.1, 0.95, 1.2)));
  l.stone.add(new SphereGeometry(0.24, 8, 6), c, at(g, T(0, 0.52, 0.2), S(1, 1.1, 1)));
  l.stone.add(new SphereGeometry(0.2, 8, 6), c, at(g, T(0, 0.82, 0.3)));
  for (const s of [-1, 1]) {
    l.stone.add(new ConeGeometry(0.08, 0.2, 4), c, at(g, T(s * 0.12, 1.0, 0.28), RY(Math.PI / 4)));
    l.glow.add(new SphereGeometry(0.03, 5, 4), WINDOW, at(g, T(s * 0.08, 0.84, 0.48)));
    l.stone.add(box, c, at(g, T(s * 0.12, 0.2, 0.34), S(0.1, 0.3, 0.12)));
    l.stone.add(box, c, at(g, T(s * 0.3, 0.62, -0.18), RZ(s * -0.5), RX(0.2), S(0.05, 0.55, 0.45)));
  }
  l.stone.add(new TorusGeometry(0.2, 0.05, 5, 10, Math.PI * 1.4), c, at(g, T(0, 0.3, -0.45), RY(Math.PI / 2)));
}

function buildDeadTree(t: CastleSpecs["deadTrees"][number], l: Lists): void {
  const rand = lcg(t.seed * 631 + 17);
  const g = at(new Matrix4().makeTranslation(t.position[0], t.position[1], t.position[2]), RY(rand() * 6.28), S(t.scale, t.scale, t.scale));
  const bark = pick(rand, ["#5b5560", "#645d68", "#4f4a55"]);
  // A trunk of leaning segments, thinning as it climbs.
  let x = 0;
  let z = 0;
  let y = 0;
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const len = 0.7 - i * 0.03;
    const dx = (rand() - 0.5) * 0.25;
    const dz = (rand() - 0.5) * 0.25;
    const r0 = 0.26 - i * 0.032;
    l.plain.add(new CylinderGeometry(Math.max(0.05, r0 - 0.03), r0, len + 0.1, 6), bark, at(g, T(x + dx / 2, y + len / 2, z + dz / 2), RZ(-dx * 1.2), RX(dz * 1.2)));
    x += dx;
    z += dz;
    y += len;
    // Branches leave from the upper segments, reaching out and up, with a twig or two.
    if (i >= 2) {
      const nb = 1 + Math.floor(rand() * 2);
      for (let b = 0; b < nb; b++) {
        const a = rand() * Math.PI * 2;
        const bl = 0.9 + rand() * 0.9 - i * 0.05;
        const tilt = 0.8 + rand() * 0.5;
        const bm = at(g, T(x, y - 0.1, z), RY(a), RZ(-tilt));
        l.plain.add(new CylinderGeometry(0.015, 0.06, bl, 5), bark, at(bm, T(0, bl / 2, 0)));
        const tm = at(bm, T(0, bl * 0.65, 0), RZ(-0.7));
        l.plain.add(new CylinderGeometry(0.01, 0.035, bl * 0.5, 4), bark, at(tm, T(0, bl * 0.25, 0)));
      }
    }
  }
  l.plain.add(new CylinderGeometry(0.01, 0.05, 0.9, 5), bark, at(g, T(x, y + 0.3, z)));
}

/** A brazier (or, with a blue flame, a chalice) on an eight-sided carved plinth: a bowl on a stem, a ring of teeth round the rim, a flame and a few stray sparks. */
function buildBrazier(b: CastleSpecs["braziers"][number], l: Lists): void {
  const rand = lcg(b.seed * 719 + 3);
  const g = at(new Matrix4().makeTranslation(b.position[0], b.position[1], b.position[2]), S(b.scale, b.scale, b.scale));
  const chalice = b.flame === "blue";
  // The plinth: a base, a carved band (lighter) and a cap.
  l.stone.add(new CylinderGeometry(0.62, 0.7, 0.2, 8), DARK_STONE, at(g, T(0, 0.1, 0)));
  l.stone.add(new CylinderGeometry(0.5, 0.55, 0.62, 8), "#9791a7", at(g, T(0, 0.51, 0)));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    l.stone.add(box, DARK_STONE, at(g, T(Math.sin(a) * 0.5, 0.5, Math.cos(a) * 0.5), RY(a), S(0.16, 0.38, 0.05)));
  }
  l.stone.add(new CylinderGeometry(0.6, 0.52, 0.16, 8), "#a09bb0", at(g, T(0, 0.9, 0)));
  // The bowl: iron, flaring to a toothed rim; a chalice has a long stem under it.
  const stem = chalice ? 0.55 : 0.1;
  if (chalice) l.plain.add(new CylinderGeometry(0.1, 0.18, stem, 8), IRON, at(g, T(0, 0.98 + stem / 2, 0)));
  const bowlY = 0.98 + stem;
  l.plain.add(new CylinderGeometry(0.46, 0.2, 0.34, 10), IRON, at(g, T(0, bowlY + 0.17, 0)));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    l.plain.add(new ConeGeometry(0.06, 0.18, 4), IRON, at(g, T(Math.sin(a) * 0.44, bowlY + 0.42, Math.cos(a) * 0.44)));
  }
  // The fire: an outer flame and a brighter heart, leaning a little, and some embers above.
  const outer = chalice ? FLAME_BLUE : FLAME_ORANGE;
  const core = chalice ? FLAME_BLUE_CORE : FLAME_ORANGE_CORE;
  const h = (chalice ? 1.0 : 0.8) * (0.9 + rand() * 0.2);
  l.glow.add(new ConeGeometry(0.34, h, 7), outer, at(g, T(0, bowlY + 0.3 + h / 2, 0), RZ((rand() - 0.5) * 0.12)));
  l.glow.add(new ConeGeometry(0.2, h * 0.72, 6), core, at(g, T(0.02, bowlY + 0.3 + h * 0.36, 0)));
  for (let i = 0; i < 5; i++) l.glow.add(new SphereGeometry(0.025, 4, 3), core, at(g, T((rand() - 0.5) * 0.5, bowlY + 0.4 + h * (0.7 + rand() * 0.9), (rand() - 0.5) * 0.5)));
  // Wax and a little flame stuck to the plinth's foot for the orange ones: a couple of candles.
  if (!chalice) for (const s of [-1, 1]) {
    l.plain.add(new CylinderGeometry(0.04, 0.04, 0.22, 6), "#e8dcc0", at(g, T(s * 0.62, 0.11, 0.38)));
    l.glow.add(new ConeGeometry(0.035, 0.1, 5), FLAME_ORANGE, at(g, T(s * 0.62, 0.27, 0.38)));
  }
}

/**
 * A roof slope laid in courses: the slab is cut into overlapping rows of tiles, each a little different in shade and standing a touch proud of the
 * last, with a lighter lip at its lower edge, so the roof reads as tiles with rows and lit edges instead of one flat board. `m` places the middle of
 * the slope (its x runs up the slope), `length` is the slope's length and `width` its span along the ridge.
 */
function roofCourses(l: Lists, rand: () => number, m: Matrix4, length: number, width: number, palette: readonly string[]): void {
  const rows = Math.max(3, Math.round(length / 0.5));
  const step = length / rows;
  for (let i = 0; i < rows; i++) {
    const x = -length / 2 + step * (i + 0.5);
    const shade = new Color(pick(rand, palette)).multiplyScalar(0.88 + rand() * 0.24);
    l.slate.add(box, shade, at(m, T(x, 0.025 * (i % 2), 0), S(step * 1.1, 0.3, width)));
    l.slate.add(box, new Color(shade).multiplyScalar(1.28), at(m, T(x - step * 0.5, 0.17, 0), S(0.06, 0.04, width + 0.02)));
  }
}

const PLASTER = ["#cdc2a6", "#c4b898", "#d3c9b0", "#bcb08f"];
const TIMBER = ["#4a3524", "#3f2d1f", "#523a28"];
const SHUTTER = ["#3d5a48", "#4a4f6e", "#6a3f4a"];
const ROOF_PALETTES: Record<string, readonly string[]> = { slate: ["#57507a", "#4c4670", "#615a86", "#453f66"], moss: ["#4f5a63", "#46535b", "#58646a", "#3f4d50"], terracotta: ["#b5502f", "#a64827", "#c25c36", "#9a4226"] };

/** A cottage window, centred on the face, looking out along +z: a timber frame, warm lit glass with a cross of glazing bars, a stone sill, a flower box and a pair of shutters (one open). */
function cottageWindow(l: Lists, rand: () => number, m: Matrix4, shutters: string): void {
  l.wood.add(box, TIMBER[0], at(m, T(0, 0, 0.04), S(1.0, 1.2, 0.1)));
  l.glow.add(box, WINDOW_WARM, at(m, T(0, 0, 0.1), S(0.76, 0.96, 0.03)));
  l.plain.add(box, IRON, at(m, T(0, 0, 0.13), S(0.05, 0.96, 0.03)));
  l.plain.add(box, IRON, at(m, T(0, 0.05, 0.13), S(0.76, 0.05, 0.03)));
  l.stone.add(box, "#a8a2b4", at(m, T(0, -0.68, 0.1), S(1.25, 0.1, 0.26)));
  l.stone.add(box, "#8d889d", at(m, T(0, 0.67, 0.07), S(1.2, 0.12, 0.16)));
  // the flower box
  l.wood.add(box, TIMBER[1], at(m, T(0, -0.84, 0.22), S(1.05, 0.22, 0.26)));
  for (let i = 0; i < 7; i++) l.plain.add(new SphereGeometry(0.1 + rand() * 0.05, 5, 4), pick(rand, IVY), at(m, T(-0.45 + i * 0.15, -0.66 + rand() * 0.06, 0.24), S(1.1, 0.9, 0.9)));
  for (let i = 0; i < 4; i++) l.plain.add(new SphereGeometry(0.04, 4, 3), pick(rand, ["#e8c85a", "#d86a8a", "#a98ae0", "#f0f0e8"]), at(m, T(-0.4 + i * 0.27 + rand() * 0.06, -0.58, 0.3)));
  // shutters: the left one open against the wall, the right one folded half shut
  l.wood.add(box, shutters, at(m, T(-0.74, 0, 0.1), RY(0.15), S(0.42, 1.18, 0.06)));
  l.wood.add(box, shutters, at(m, T(0.66, 0, 0.18), RY(-0.75), S(0.42, 1.18, 0.06)));
  for (const s of [-1, 1]) l.plain.add(box, IRON, at(m, T(s * 0.74, 0.35, 0.14), S(0.3, 0.04, 0.02)));
}

/** A cottage: see cottageSchema. Built along +z (the front), around the middle of its foot. */
function buildCottage(c: CastleSpecs["cottages"][number], l: Lists): void {
  const rand = lcg(c.seed * 2381 + 29);
  const [w, d] = c.size;
  const h = c.height;
  const g = new Matrix4().makeTranslation(c.position[0], c.position[1], c.position[2]);
  const foot = 0.95;
  // The footing: two courses of rough stones of different sizes and shades, a little proud of the wall, on the front and both sides.
  for (const [face, len] of [[0, w], [1, d], [2, d]] as const) {
    const m = face === 0 ? at(g, T(0, 0, d / 2)) : at(g, T(face === 1 ? -w / 2 : w / 2, 0, 0), RY(face === 1 ? -Math.PI / 2 : Math.PI / 2));
    for (let row = 0; row < 2; row++) {
      let x = -len / 2 + (row ? 0.25 : 0);
      while (x < len / 2 - 0.1) {
        const sw = Math.min(0.4 + rand() * 0.45, len / 2 - x);
        const sh = 0.44 + rand() * 0.08;
        l.stone.add(box, pick(rand, STONE), at(m, T(x + sw / 2, row * 0.47 + sh / 2, 0.02 + rand() * 0.05), S(sw - 0.03, sh, 0.16 + rand() * 0.06)));
        x += sw;
      }
    }
  }
  l.stone.add(box, DARK_STONE, at(g, T(0, foot / 2, 0), S(w - 0.1, foot, d - 0.1)));
  // The walls: plaster in two shades, with the timber frame laid over it on the front and the sides.
  const wallH = h - foot;
  // Plaster is smooth (the "slate" mesh has no brick texture), in two shades with the weathering over it.
  l.plaster.add(box, pick(rand, PLASTER), at(g, T(0, foot + wallH * 0.3, 0), S(w, wallH * 0.6, d)));
  l.plaster.add(box, pick(rand, PLASTER), at(g, T(0, foot + wallH * 0.8, 0), S(w, wallH * 0.4, d)));
  const frame = (m: Matrix4, len: number, braces: boolean) => {
    const posts = Math.max(2, Math.round(len / 1.25) + 1);
    for (let i = 0; i < posts; i++) l.wood.add(box, pick(rand, TIMBER), at(m, T(-len / 2 + (len * i) / (posts - 1), foot + wallH / 2, 0.07), S(0.14, wallH, 0.1)));
    for (const y of [foot + 0.05, foot + wallH * 0.52, h - 0.07]) l.wood.add(box, TIMBER[1], at(m, T(0, y, 0.07), S(len, 0.14, 0.1)));
    if (braces) for (let i = 0; i < posts - 1; i++) if (i % 2 === 0) {
      const px = -len / 2 + (len * (i + 0.5)) / (posts - 1);
      l.wood.add(box, TIMBER[2], at(m, T(px, foot + wallH * 0.76, 0.07), RZ(i % 4 === 0 ? 0.7 : -0.7), S(0.1, wallH * 0.55, 0.08)));
    }
  };
  frame(at(g, T(0, 0, d / 2)), w, true);
  frame(at(g, T(-w / 2, 0, 0), RY(-Math.PI / 2)), d, false);
  frame(at(g, T(w / 2, 0, 0), RY(Math.PI / 2)), d, false);
  // The front's openings: the door a little off-centre, a window beside it and one above; a window in the side.
  const front = at(g, T(0, 0, d / 2));
  const dx = -w / 2 + w * 0.34;
  const doorH = 1.95;
  const dm = at(front, T(dx, 0, 0.07));
  l.stone.add(box, "#a8a2b4", at(dm, T(-0.62, doorH / 2, 0.06), S(0.2, doorH + 0.1, 0.22)));
  l.stone.add(box, "#a8a2b4", at(dm, T(0.62, doorH / 2, 0.06), S(0.2, doorH + 0.1, 0.22)));
  l.stone.add(box, "#9a95aa", at(dm, T(0, doorH + 0.12, 0.06), S(1.55, 0.24, 0.24)));
  l.wood.add(box, pick(rand, WOOD), at(dm, T(0, doorH / 2, 0.02), S(1.02, doorH, 0.1)));
  for (let i = 1; i < 5; i++) l.wood.add(box, WOOD[1], at(dm, T(-0.51 + i * 0.204, doorH / 2, 0.075), S(0.02, doorH, 0.02)));
  for (const y of [0.45, 1.5]) l.plain.add(box, IRON, at(dm, T(-0.12, y, 0.09), S(0.74, 0.1, 0.03)));
  l.plain.add(new TorusGeometry(0.07, 0.02, 4, 10), IRON, at(dm, T(0.32, 1.0, 0.1)));
  l.stone.add(box, "#9a95aa", at(dm, T(0, 0.07, 0.5), S(1.5, 0.14, 0.7)));
  // the hood over the door: two small slopes on brackets
  for (const s of [-1, 1]) l.slate.add(box, pick(rand, ROOF_PALETTES[c.roof]), at(dm, T(s * 0.48, doorH + 0.62, 0.42), RZ(-s * 0.55), S(1.0, 0.1, 0.9)));
  for (const s of [-1, 1]) l.wood.add(box, TIMBER[0], at(dm, T(s * 0.72, doorH + 0.28, 0.44), RZ(s * 0.7), S(0.07, 0.6, 0.07)));
  // a lantern on the wall by the door
  l.plain.add(box, IRON, at(dm, T(1.0, 1.95, 0.14), S(0.04, 0.3, 0.04)));
  l.plain.add(box, IRON, at(dm, T(1.0, 2.1, 0.22), S(0.04, 0.04, 0.2)));
  l.glow.add(new SphereGeometry(0.1, 6, 5), FLAME_ORANGE, at(dm, T(1.0, 1.9, 0.3)));
  cottageWindow(l, rand, at(front, T(w / 2 - 1.25, foot + 0.9, 0.06)), pick(rand, SHUTTER));
  if (h > 3.6) cottageWindow(l, rand, at(front, T(dx + 0.2, h - 0.75, 0.06)), pick(rand, SHUTTER));
  cottageWindow(l, rand, at(g, T(w / 2, foot + 0.9, 0), RY(Math.PI / 2)), pick(rand, SHUTTER));
  // The roof: courses of tiles with an overhang, a ridge cap, barge boards, the gable and a chimney.
  const rh = w * 0.58;
  const slope = Math.atan2(rh, w / 2 + 0.45);
  const slab = Math.hypot(w / 2 + 0.45, rh);
  const palette = ROOF_PALETTES[c.roof];
  for (const side of [-1, 1]) roofCourses(l, rand, at(g, T(side * (w / 4 + 0.22), h + rh / 2 + 0.05, 0), RZ(-side * slope)), slab, d + 1.0, palette);
  l.stone.add(box, "#a09bb0", at(g, T(0, h + rh + 0.2, 0), S(0.34, 0.22, d + 1.1)));
  for (const end of [-1, 1]) {
    l.plaster.add(gableGeometry(w + 0.1, rh, 0.3), pick(rand, PLASTER), at(g, T(0, h, end * (d / 2 - 0.1))));
    for (const side of [-1, 1]) l.wood.add(box, TIMBER[0], at(g, T(side * (w / 4 + 0.3), h + rh / 2 + 0.12, end * (d / 2 + 0.5)), RZ(-side * slope), S(slab + 0.1, 0.16, 0.08)));
  }
  l.wood.add(box, TIMBER[1], at(g, T(0, h + 0.09, d / 2 + 0.03), S(w, 0.14, 0.1)));
  l.wood.add(box, TIMBER[1], at(g, T(0, h + rh * 0.4, d / 2 + 0.03), S(0.12, rh * 0.8, 0.1)));
  gothicWindow(l, at(g, T(0, h + rh * 0.38, d / 2 + 0.02)), 0.34, 0.5, WINDOW_WARM);
  if (c.roof === "moss") for (let i = 0; i < 24; i++) l.plain.add(new SphereGeometry(0.16 + rand() * 0.12, 5, 4), pick(rand, IVY), at(g, T((rand() - 0.5) * w * 0.9, h + 0.15 + rand() * rh * 0.7, (rand() - 0.5) * d), S(1.3, 0.5, 1.3)));
  // the chimney
  const cx = w / 4 + 0.3;
  const cz = -d / 4;
  l.stone.add(box, STONE[0], at(g, T(cx, h + rh * 0.62, cz), S(0.7, rh * 1.0 + 0.6, 0.7)));
  l.stone.add(box, "#a09bb0", at(g, T(cx, h + rh * 1.1 + 0.4, cz), S(0.9, 0.14, 0.9)));
  for (const s of [-1, 1]) l.plain.add(new CylinderGeometry(0.09, 0.11, 0.3, 6), "#7a4a35", at(g, T(cx + s * 0.18, h + rh * 1.1 + 0.6, cz)));
  // a pile of logs under the side window, and ivy up a corner
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) l.wood.add(new CylinderGeometry(0.11, 0.11, 1.1, 7), pick(rand, WOOD), at(g, T(-w / 2 - 0.32 - row * 0.2, 0.12 + row * 0.2, -d / 4 + 0.1 + (i + row * 0.5) * 0.24), RX(Math.PI / 2)));
  if (c.ivy > 0) ivyPatch(l, rand, at(g, T(-w / 2 + 0.5, 0.3, d / 2 + 0.08)), 0.9, h * (0.45 + c.ivy * 0.45));
}

/** A stone balustrade: pillars with ball finials at the ends and every few units, between them a rail on turned balusters. */
function buildBalustrade(b: CastleSpecs["balustrades"][number], l: Lists): void {
  const alongX = b.from[1] === b.to[1];
  const len = Math.abs(alongX ? b.to[0] - b.from[0] : b.to[1] - b.from[1]);
  const cx = (b.from[0] + b.to[0]) / 2;
  const cz = (b.from[1] + b.to[1]) / 2;
  const g = at(new Matrix4().makeTranslation(cx, b.base, cz), RY(alongX ? 0 : Math.PI / 2));
  const h = b.height;
  const stone = "#aaa5b8";
  const posts = Math.max(2, Math.round(len / 1.9) + 1);
  for (let i = 0; i < posts; i++) {
    const x = -len / 2 + (len * i) / (posts - 1);
    l.stone.add(box, stone, at(g, T(x, h / 2, 0), S(0.3, h + 0.08, 0.3)));
    l.stone.add(box, "#bab5c6", at(g, T(x, h + 0.1, 0), S(0.42, 0.1, 0.42)));
    l.stone.add(new SphereGeometry(0.13, 8, 6), "#bab5c6", at(g, T(x, h + 0.28, 0)));
    l.stone.add(box, DARK_STONE, at(g, T(x, 0.08, 0), S(0.38, 0.16, 0.38)));
    if (i < posts - 1) {
      const x1 = -len / 2 + (len * (i + 1)) / (posts - 1);
      const mid = (x + x1) / 2;
      const span = x1 - x - 0.3;
      l.stone.add(box, "#b4afc2", at(g, T(mid, h - 0.04, 0), S(span + 0.28, 0.12, 0.24)));
      l.stone.add(box, stone, at(g, T(mid, 0.14, 0), S(span + 0.28, 0.12, 0.2)));
      const n = Math.max(2, Math.round(span / 0.2));
      for (let k = 0; k < n; k++) {
        const bx = x + 0.15 + (span * (k + 0.5)) / n;
        l.stone.add(new CylinderGeometry(0.04, 0.05, h - 0.3, 6), stone, at(g, T(bx, h / 2 + 0.03, 0)));
        l.stone.add(new SphereGeometry(0.075, 6, 5), stone, at(g, T(bx, h * 0.45, 0), S(1, 1.3, 1)));
      }
    }
  }
}

/** One small thing on the ground (see scatterSchema), flat or low so it never gets in the cat's way. */
function buildLitter(t: CastleSpecs["litter"][number], l: Lists): void {
  const rand = lcg(t.seed + 5);
  const g = at(new Matrix4().makeTranslation(t.position[0], t.position[1], t.position[2]), RY(t.rotationY), S(t.scale, t.scale, t.scale));
  switch (t.kind) {
    case "leaf":
      l.plain.add(box, pick(rand, ["#8a5a2a", "#a8742c", "#6e4a2a", "#7a6a4a", "#5a4a6a", "#8f3f2a"]), at(g, T(0, 0.012, 0), RX((rand() - 0.5) * 0.3), S(0.12, 0.008, 0.075)));
      break;
    case "stone":
      l.stone.add(box, pick(rand, STONE), at(g, T(0, 0.05, 0), RX(rand() * 0.4), RZ(rand() * 0.4), S(0.14 + rand() * 0.14, 0.09 + rand() * 0.06, 0.12 + rand() * 0.12)));
      break;
    case "tuft":
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rand();
        l.plain.add(new ConeGeometry(0.025, 0.26 + rand() * 0.12, 3), pick(rand, IVY), at(g, T(Math.cos(a) * 0.05, 0.13, Math.sin(a) * 0.05), RZ(Math.cos(a) * 0.35), RX(-Math.sin(a) * 0.35)));
      }
      break;
    case "crack":
      l.plain.add(box, "#26223a", at(g, T(0, 0.008, 0), S(0.5 + rand() * 0.9, 0.012, 0.025)));
      l.plain.add(box, "#26223a", at(g, T(0.2, 0.008, 0.06), RY(0.6), S(0.35, 0.012, 0.02)));
      break;
    case "moss":
      l.plain.add(new SphereGeometry(0.28, 6, 4), pick(rand, IVY), at(g, T(0, 0.01, 0), S(1.4, 0.1, 1.1)));
      break;
    case "scrap":
      l.plain.add(box, "#d8cfb4", at(g, T(0, 0.01, 0), RX((rand() - 0.5) * 0.2), S(0.15, 0.008, 0.2)));
      break;
  }
}
