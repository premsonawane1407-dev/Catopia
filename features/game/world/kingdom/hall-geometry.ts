// The throne hall's stone, wood and iron: the long nave with its clustered piers and ribbed vault, the side walls with their deep-set lancets and blind
// arcades, the great window wall behind the dais, the low south wall with its portal and half-open oak doors, the dais's balustrades, the two knights, the
// throne, the sconces, braziers and candle stands, urns, a lectern, portraits and the gold cat insignia. (The glass, the flames, the cloth, the
// chandeliers and the carpet are separate components: they move, or they light.) Built in world coordinates, x across, z along the hall.
import { BufferGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from "three";
import { CANDLE_MIDDLE, CANDLE_RING, CANDLE_RING_RADIUS, CANDLE_TRAY, TAPER_HEIGHT } from "./fire-points";
import { BACK, CHAMBERS, CHAMBER_DOOR, CHAMBER_DOOR_HEIGHT, DOOR, DOOR_HEIGHT, HALL, type HallLayout } from "./layout";
import { buildKnight } from "./knight-geometry";
import { buildThrone } from "./throne-geometry";
import { panesOf, windowFrame } from "./windows";
import {
  BRONZE,
  GOLD,
  IRON,
  LEAF,
  OAK,
  RX,
  RY,
  RZ,
  S,
  STONE,
  STONE_DARK,
  STONE_LIGHT,
  T,
  archPoints,
  archRing,
  archSlab,
  ashlar,
  at,
  box,
  brazier,
  column,
  curveOf,
  lcg,
  ledge,
  leafClump,
  mergeKit,
  newKit,
  onGround,
  pick,
  pinnacle,
  range,
  sconce,
  stoneCat,
  taperedTube,
  vine,
  type KitLists,
  type Rand,
} from "./kit";

const I = () => new Matrix4();
const cyl = (rt: number, rb: number, h: number, seg = 12) => new CylinderGeometry(rt, rb, h, seg);
/** How far a block-faced wall's face stands from its frame's origin (see `ashlar`: blocks span 0.25d..0.75d with d = 1). */
const FACE = 0.73;
const SIDE_WALL = 11.2;

// ---------------------------------------------------------------- ribs
/** Points of a pointed arch of half-span `a` and rise `h`, from (-a, 0) over the point to (a, 0): two arcs struck from the springing line. */
function pointedArc(a: number, h: number, n = 26): [number, number][] {
  const cx = (a * a - h * h) / (2 * a);
  const R = a - cx;
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const u = -a + (2 * a * i) / n;
    const v = Math.sqrt(Math.max(0, R * R - (Math.abs(u) - cx) ** 2));
    pts.push([u, v]);
  }
  return pts;
}

/** A moulded rib: a round-sectioned stone tube along a curve, with a thinner fillet beside it. */
function rib(k: KitLists, pts: [number, number, number][], r: number, color: string): void {
  const curve = curveOf(pts);
  k.stone.add(taperedTube(curve, r, r, Math.max(12, pts.length * 2), 6), color);
}

// ---------------------------------------------------------------- small pieces
/** A gold cat's head in a round shield, flat to the wall: `m` at its middle, facing +z; about `s` units across. */
export function insignia(k: KitLists, m: Matrix4, s: number): void {
  k.plain.add(cyl(0.5 * s, 0.5 * s, 0.05 * s, 22), "#2a1d12", at(m, RX(Math.PI / 2)));
  k.plain.add(new TorusGeometry(0.47 * s, 0.035 * s, 6, 24), GOLD, at(m, T(0, 0, 0.02 * s)));
  k.plain.add(new SphereGeometry(0.27 * s, 12, 8), GOLD, at(m, T(0, -0.02 * s, 0.04 * s), S(1, 0.9, 0.42)));
  for (const side of [-1, 1]) {
    k.plain.add(new ConeGeometry(0.1 * s, 0.22 * s, 4), GOLD, at(m, T(side * 0.17 * s, 0.22 * s, 0.04 * s), RY(Math.PI / 4), S(1, 1, 0.5)));
    k.plain.add(new SphereGeometry(0.035 * s, 6, 4), "#241810", at(m, T(side * 0.09 * s, 0.03 * s, 0.1 * s), S(1, 1.3, 0.6)));
    for (let w = -1; w <= 1; w++) k.plain.add(box, GOLD, at(m, T(side * 0.2 * s, -0.09 * s + w * 0.03 * s, 0.09 * s), RX(0), S(0.22 * s, 0.008 * s, 0.01 * s)));
  }
  k.plain.add(new SphereGeometry(0.03 * s, 6, 4), "#7a3a30", at(m, T(0, -0.05 * s, 0.12 * s), S(1.3, 0.9, 0.7)));
}

/** A blind pointed arch let into a wall: a lighter moulding round a darker recess, as an arcade of niches. `m` at the foot's middle on the face. */
function blindArch(k: KitLists, m: Matrix4, w: number, spring: number): void {
  k.stone.add(archRing(w, spring, 0.12, 0.1), STONE_LIGHT, at(m, T(0, 0, 0.0)));
  k.plain.add(archSlab(w - 0.02, spring, 0.02), "#17161b", at(m, T(0, 0, 0.0)));
}

/** A stand for candles: a splayed foot, a fluted stem with knops, a tray and five wax candles with drips. `m` at the foot. */
export function candleStand(k: KitLists, m: Matrix4, s: number, rand: Rand): void {
  const iron = IRON[0];
  k.metal.add(cyl(0.22 * s, 0.3 * s, 0.1 * s, 12), IRON[1], at(m, T(0, 0.05 * s, 0)));
  for (let i = 0; i < 3; i++) k.metal.add(cyl(0.025 * s, 0.045 * s, 0.5 * s, 5), iron, at(m, RY((i / 3) * Math.PI * 2), T(0.17 * s, 0.22 * s, 0), new Matrix4().makeRotationZ(0.5)));
  k.metal.add(cyl(0.035 * s, 0.05 * s, CANDLE_TRAY * s, 8), iron, at(m, T(0, (CANDLE_TRAY * s) / 2, 0)));
  for (const y of [0.35, 0.8, 1.2]) k.metal.add(new SphereGeometry(0.075 * s, 8, 6), IRON[2], at(m, T(0, y * s, 0), S(1, 0.7, 1)));
  k.metal.add(cyl(0.3 * s, 0.1 * s, 0.07 * s, 12), IRON[1], at(m, T(0, (CANDLE_TRAY - 0.02) * s, 0)));
  k.metal.add(new TorusGeometry(0.3 * s, 0.014 * s, 5, 16), IRON[2], at(m, T(0, (CANDLE_TRAY + 0.015) * s, 0), RX(Math.PI / 2)));
  const wax = () => (rand() < 0.5 ? "#d9cfb2" : "#c7bb99");
  const candle = (x: number, z: number, h: number, r: number) => {
    k.plain.add(cyl(r, r * 1.08, h, 8), wax(), at(m, T(x, (CANDLE_TRAY + 0.03) * s + h / 2, z)));
    // a drip down one side, and the black wick
    k.plain.add(cyl(r * 0.45, r * 0.3, h * range(rand, 0.3, 0.6), 5), "#e6dcc0", at(m, T(x + r * 0.9, (CANDLE_TRAY + 0.03) * s + h * 0.7, z)));
    k.plain.add(cyl(0.004, 0.004, 0.04, 3), "#0e0c0a", at(m, T(x, (CANDLE_TRAY + 0.03) * s + h + 0.02, z)));
  };
  candle(0, 0, CANDLE_MIDDLE * s, 0.034 * s);
  const r = CANDLE_RING_RADIUS * s;
  candle(r, 0, CANDLE_RING * s, 0.028 * s);
  candle(-r, 0, CANDLE_RING * s, 0.028 * s);
  candle(0, r, CANDLE_RING * s, 0.028 * s);
  candle(0, -r, CANDLE_RING * s, 0.028 * s);
  // pooled wax on the tray
  k.plain.add(cyl(0.2 * s, 0.22 * s, 0.015 * s, 10), "#cfc4a4", at(m, T(0, (CANDLE_TRAY + 0.025) * s, 0)));
}

/** A single taper in a small brass holder: a dished foot, a short stem, a wax candle with a drip. `m` at the foot. */
export function taperStick(k: KitLists, m: Matrix4, s: number, rand: Rand): void {
  k.metal.add(cyl(0.1 * s, 0.12 * s, 0.025 * s, 12), BRONZE[0], at(m, T(0, 0.0125 * s, 0)));
  k.metal.add(cyl(0.022 * s, 0.03 * s, 0.14 * s, 8), BRONZE[1], at(m, T(0, 0.095 * s, 0)));
  k.metal.add(new SphereGeometry(0.04 * s, 8, 6), BRONZE[1], at(m, T(0, 0.1 * s, 0), S(1, 0.7, 1)));
  k.metal.add(cyl(0.07 * s, 0.03 * s, 0.03 * s, 12), BRONZE[0], at(m, T(0, 0.17 * s, 0)));
  const h = (TAPER_HEIGHT - 0.19) * s;
  k.plain.add(cyl(0.026 * s, 0.03 * s, h, 8), rand() < 0.5 ? "#d9cfb2" : "#c7bb99", at(m, T(0, 0.19 * s + h / 2, 0)));
  k.plain.add(cyl(0.012 * s, 0.01 * s, h * 0.4, 5), "#e6dcc0", at(m, T(0.026 * s, 0.19 * s + h * 0.72, 0)));
  k.plain.add(cyl(0.004, 0.004, 0.035, 3), "#0e0c0a", at(m, T(0, 0.19 * s + h + 0.017, 0)));
}

/** A framed oil portrait of a grave old cat (a dark ground, a gold-brown face, a red collar, a small crown): `m` at the middle, facing +z. */
function portrait(k: KitLists, m: Matrix4, w: number, h: number, rand: Rand): void {
  const frame = pick(rand, BRONZE);
  k.plain.add(box, frame, at(m, T(0, 0, 0.03), S(w, h, 0.07)));
  k.plain.add(box, "#2a2012", at(m, T(0, 0, 0.07), S(w - 0.1, h - 0.1, 0.03)));
  k.plain.add(box, "#160f0b", at(m, T(0, 0, 0.09), S(w - 0.26, h - 0.26, 0.02)));
  const fy = h * 0.06;
  k.plain.add(new SphereGeometry(w * 0.2, 14, 10), "#b88a4c", at(m, T(0, fy, 0.1), S(1, 1.05, 0.12)));
  for (const s of [-1, 1]) {
    k.plain.add(new ConeGeometry(w * 0.075, w * 0.15, 4), "#a67a42", at(m, T(s * w * 0.15, fy + w * 0.2, 0.1), RY(Math.PI / 4), S(1, 1, 0.2)));
    k.plain.add(new SphereGeometry(w * 0.028, 6, 4), "#16120c", at(m, T(s * w * 0.075, fy + w * 0.03, 0.115), S(1, 1.2, 0.3)));
  }
  k.plain.add(new SphereGeometry(w * 0.03, 6, 4), "#7a3a30", at(m, T(0, fy - w * 0.035, 0.118), S(1.3, 0.9, 0.3)));
  k.plain.add(cyl(w * 0.34, w * 0.2, h * 0.3, 10), "#5a1a1c", at(m, T(0, -h * 0.3, 0.1), S(1, 1, 0.14)));
  k.plain.add(cyl(w * 0.18, w * 0.2, h * 0.07, 10), GOLD, at(m, T(0, fy + w * 0.24, 0.1), S(1, 1, 0.3)));
}

/** A stone urn on a plinth, turned on a lathe: a bellied body, a pinched neck and a lip. `m` at its foot. */
function urn(k: KitLists, m: Matrix4, s: number, rand: Rand): void {
  const profile = [[0.0, 0], [0.3, 0], [0.32, 0.06], [0.22, 0.2], [0.3, 0.38], [0.4, 0.66], [0.38, 0.9], [0.24, 1.08], [0.2, 1.16], [0.3, 1.24], [0.31, 1.3], [0.0, 1.3]].map(([x, y]) => new Vector2(x * s, y * s));
  k.stone.add(new LatheGeometry(profile, 14), pick(rand, STONE), m);
  k.stone.add(box, STONE_DARK, at(m, T(0, 0.04 * s, 0), S(0.8 * s, 0.08 * s, 0.8 * s)));
  k.stone.add(new TorusGeometry(0.4 * s, 0.025 * s, 5, 14), STONE_LIGHT, at(m, T(0, 0.66 * s, 0), RX(Math.PI / 2)));
  for (let i = 0; i < 4; i++) k.foliage.add(new SphereGeometry(range(rand, 0.04, 0.07) * s, 5, 4), pick(rand, LEAF), at(m, T(range(rand, -0.25, 0.25) * s, range(rand, 0.4, 1.0) * s, range(rand, 0.1, 0.35) * s), S(1.4, 0.6, 1)));
  // a dead stalk or two in it
  for (let i = 0; i < 3; i++) k.foliage.add(cyl(0.008, 0.012, 0.6 * s, 4), "#3b2c20", at(m, T(range(rand, -0.1, 0.1), 1.5 * s, range(rand, -0.1, 0.1)), new Matrix4().makeRotationZ(range(rand, -0.5, 0.5))));
}

/** A reading lectern: a carved stone-and-oak stand with a tilted top, an open book, a few more stacked beside it, and a candle. `m` at the foot. */
export function lectern(k: KitLists, m: Matrix4, rand: Rand): void {
  k.stone.add(box, STONE_DARK, at(m, T(0, 0.08, 0), S(0.8, 0.16, 0.7)));
  k.wood.add(cyl(0.1, 0.16, 1.0, 8), pick(rand, OAK), at(m, T(0, 0.66, 0)));
  k.wood.add(new SphereGeometry(0.15, 8, 6), pick(rand, OAK), at(m, T(0, 0.5, 0), S(1, 0.8, 1)));
  k.wood.add(box, pick(rand, OAK), at(m, T(0, 1.22, 0.0), RX(0.42), S(0.82, 0.07, 0.62)));
  k.plain.add(box, "#e3d9bd", at(m, T(0, 1.3, 0.02), RX(0.42), S(0.62, 0.03, 0.42)));
  k.plain.add(box, "#4a1c15", at(m, T(0, 1.28, 0.02), RX(0.42), S(0.68, 0.025, 0.46)));
  k.plain.add(box, "#16120c", at(m, T(0, 1.325, 0.02), RX(0.42), S(0.01, 0.02, 0.4)));
  // books stacked on the floor beside it
  const colors = ["#4a1c15", "#2a3a2a", "#3a2a18", "#2c2a3e"];
  for (let i = 0; i < 4; i++) k.plain.add(box, colors[i], at(m, T(0.62 + range(rand, -0.04, 0.04), 0.06 + i * 0.1, 0.1), RY(range(rand, -0.4, 0.4)), S(0.44 - i * 0.03, 0.09, 0.32)));
  k.plain.add(box, "#d9cfb2", at(m, T(0.62, 0.06 + 0.2, 0.1 + 0.17), S(0.3, 0.2, 0.01)));
}

/** A door leaf's outline: the half of the doorway's pointed arch from the hinge side to the middle, in the leaf's own frame (hinge at x = 0, the stile at x = width/2). */
function leafGeometry(width: number, spring: number, depth: number): BufferGeometry {
  const pts: Vector2[] = [];
  for (const p of archPoints(width, spring)) {
    if (p.x > 1e-6) break;
    pts.push(new Vector2(p.x + width / 2, p.y));
  }
  pts.push(new Vector2(width / 2, 0));
  const g = new ExtrudeGeometry(new Shape(pts), { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** One oak door leaf, hinge at the origin of `m`, extending along +x and facing +z: planks, iron straps with studs, a ring pull, the foot rotted. */
function doorLeaf(k: KitLists, m: Matrix4, width: number, spring: number, rand: Rand): void {
  const depth = 0.16;
  k.wood.add(leafGeometry(width, spring, depth), pick(rand, OAK), m);
  // planks: shallow ribs standing proud of the face
  const planks = 6;
  for (let i = 0; i < planks; i++) {
    const x = ((i + 0.5) / planks) * (width / 2);
    const top = Math.min(spring + 0.4 + x * 1.4, 4.4);
    for (const face of [-1, 1]) k.wood.add(box, pick(rand, OAK), at(m, T(x, top / 2, face * (depth / 2 + 0.008)), S(width / 2 / planks - 0.02, top - 0.04, 0.016)));
  }
  for (const [y, hold] of [[0.5, 1], [1.5, 1], [2.45, 1], [3.3, 0.78]] as const) {
    for (const face of [-1, 1]) {
      k.metal.add(box, IRON[1], at(m, T((width / 2) * hold * 0.5, y, face * (depth / 2 + 0.03)), S((width / 2) * hold - 0.04, 0.16, 0.03)));
      for (let s = 0; s < 6; s++) k.metal.add(new SphereGeometry(0.03, 5, 4), BRONZE[0], at(m, T(0.12 + ((s + 0.5) / 6) * ((width / 2) * hold - 0.22), y, face * (depth / 2 + 0.05))));
    }
  }
  // a ring pull near the stile
  k.metal.add(new TorusGeometry(0.13, 0.022, 6, 14), IRON[2], at(m, T(width / 2 - 0.22, 1.35, depth / 2 + 0.05)));
  k.metal.add(new SphereGeometry(0.05, 6, 5), BRONZE[1], at(m, T(width / 2 - 0.22, 1.5, depth / 2 + 0.05)));
  // heavy hinges
  for (const y of [0.35, 1.6, 2.1]) k.metal.add(box, IRON[0], at(m, T(0.04, y, 0), S(0.22, 0.28, depth + 0.1)));
}

// ---------------------------------------------------------------- the build
export function buildHallGeometries(layout: HallLayout): Record<keyof KitLists, BufferGeometry> {
  const k = newKit();
  /** The height of the floor in the world: the surface shader reads how far a part stands above it. */
  const oy = layout.origin[1];
  onGround(k, oy);
  const rand = lcg(layout.throne.seed);
  const half = HALL.halfWidth;
  const spanLen = HALL.south - HALL.north;
  const midZ = (HALL.south + HALL.north) / 2;

  // ---------------------------------------------------------------- the side walls: coursed ashlar, an opening cut for each lancet and each chamber door
  for (const side of [-1, 1] as const) {
    const lancets = layout.windows.filter((w) => Math.sign(w.position[0]) === side && w.kind === "lancet");
    const doors = CHAMBERS.filter((c) => c.side === side);
    type Cell = { z0: number; z1: number; win?: (typeof lancets)[number]; door?: (typeof doors)[number]; transom?: (typeof lancets)[number] };
    const cells: Cell[] = [];
    for (const w of lancets) {
      const door = doors.find((c) => Math.abs(c.doorZ - w.position[2]) < 0.01);
      // a lancet over a chamber door belongs to the door's cell; the others have a cell of their own, half a pair's pitch each side
      if (door) cells.push({ z0: door.doorZ - 1.7, z1: door.doorZ + 1.7, door, transom: w });
      else cells.push({ z0: w.position[2] - 1.08, z1: w.position[2] + 1.08, win: w });
    }
    cells.sort((p, q) => p.z0 - q.z0);
    const strips: Cell[] = [];
    let cursor = BACK;
    for (const c of cells) {
      if (c.z0 > cursor + 0.01) strips.push({ z0: cursor, z1: c.z0 });
      strips.push(c);
      cursor = c.z1;
    }
    if (cursor < HALL.south) strips.push({ z0: cursor, z1: HALL.south });
    for (const c of strips) {
      const zc = (c.z0 + c.z1) / 2;
      const len = c.z1 - c.z0;
      const m = (y: number) => at(I(), T(side * half, y, zc), RY(-side * (Math.PI / 2)), T(0, 0, -FACE));
      if (c.win) {
        const pane = panesOf(c.win)[0];
        ashlar(k, m(0), len, SIDE_WALL, 1.0, rand, { opening: { w: c.win.width, spring: pane.spring, y0: c.win.position[1] - c.win.height / 2 }, moss: 0.35 });
      } else if (c.door && c.transom) {
        // below: the chamber's door, right through the wall; above: a small lancet over it
        const lowH = 5.0;
        ashlar(k, m(0), len, lowH, 1.0, rand, { opening: { w: CHAMBER_DOOR.width, spring: CHAMBER_DOOR.spring }, through: true, moss: 0.6 });
        const pane = panesOf(c.transom)[0];
        ashlar(k, m(lowH), len, SIDE_WALL - lowH, 1.0, rand, { opening: { w: c.transom.width, spring: pane.spring, y0: c.transom.position[1] - c.transom.height / 2 - lowH }, moss: 0.2 });
      } else {
        ashlar(k, m(0), len, SIDE_WALL, 1.0, rand, { moss: 0.9 });
      }
    }
    const face = at(I(), T(side * half, 0, 0), RY(-side * (Math.PI / 2)));
    // string courses at the sills and under the vault, and the great cornice
    ledge(k, at(face, T(side * midZ, 2.52, 0)), spanLen, 0.16, 0.2);
    ledge(k, at(face, T(side * midZ, 8.85, 0)), spanLen, 0.2, 0.26, STONE[3]);
    ledge(k, at(face, T(side * midZ, 10.7, 0)), spanLen, 0.34, 0.5, STONE_LIGHT);
    // corbel blocks under the cornice
    for (let z = HALL.north + 0.6; z < HALL.south; z += 1.6) k.stone.add(box, STONE_DARK, at(face, T(side * z, 10.35, 0), S(0.34, 0.5, 0.28)));
    // the windows' mouldings and the blind arcade of niches under them
    for (const w of lancets) {
      const m = at(I(), T(side * half, w.position[1] - w.height / 2, w.position[2]), RY(w.facing));
      windowFrame(k, m, w, rand, { depth: 0.44 });
      if (!doors.some((c) => Math.abs(c.doorZ - w.position[2]) < 0.01)) blindArch(k, at(face, T(side * w.position[2], 0.35, 0)), 1.5, 0.85);
    }
    // the chamber doors: three orders of mouldings on the hall's face, jamb shafts, a hood and a gold cat over the arch
    for (const c of doors) {
      const dm = at(face, T(side * c.doorZ, 0, 0));
      const cw = CHAMBER_DOOR.width;
      const cs = CHAMBER_DOOR.spring;
      k.stone.add(archRing(cw, cs, 0.3, 0.12), STONE_LIGHT, at(dm, T(0, 0, 0.02)));
      k.stone.add(archRing(cw + 0.62, cs + 0.14, 0.24, 0.1), STONE[1], at(dm, T(0, 0, 0.07)));
      k.stone.add(archRing(cw + 1.12, cs + 0.26, 0.14, 0.14), STONE_LIGHT, at(dm, T(0, 0, 0.12)));
      for (const j of [-1, 1]) {
        column(k, at(dm, T(j * (cw / 2 + 0.22), 0, 0.22), S(0.44, 0.5, 0.44)), 0.24, cs + 0.55, rand, { shafts: 0 });
        pinnacle(k, at(dm, T(j * (cw / 2 + 0.95), cs + 0.7, 0.14)), 0.7, 0.18);
      }
      k.stone.add(new ConeGeometry(0.16, 0.42, 4), STONE_LIGHT, at(dm, T(0, CHAMBER_DOOR_HEIGHT + 0.62, 0.2), RY(Math.PI / 4)));
      insignia(k, at(dm, T(0, CHAMBER_DOOR_HEIGHT + 0.12, 0.2)), 0.5);
      // a worn threshold stone
      k.stone.add(box, STONE_LIGHT, at(dm, T(0, 0.025, -0.4), S(cw + 0.3, 0.05, 1.7)));
    }
    // pilasters on the wall at each pier: a shaft with a moulded base and a leaf capital, the wall rib's springing
    for (const z of layout.pillars.filter((p) => p.x * side > 0).map((p) => p.z)) {
      const pm = at(face, T(side * z, 0, 0.2));
      k.stone.add(box, STONE_DARK, at(pm, T(0, 0.38, 0), S(0.62, 0.76, 0.52)));
      k.stone.add(box, STONE_LIGHT, at(pm, T(0, 0.78, 0.0), S(0.52, 0.08, 0.44)));
      const shaft = 8.35 - 0.8;
      for (let i = 0; i < 4; i++) k.stone.add(cyl(0.21, 0.22, shaft / 4 - 0.02, 12), pick(rand, STONE), at(pm, T(0, 0.8 + (i + 0.5) * (shaft / 4), 0)));
      for (const s of [-1, 1]) k.stone.add(cyl(0.07, 0.07, shaft, 6), STONE[2], at(pm, T(s * 0.2, 0.8 + shaft / 2, 0.12)));
      k.stone.add(cyl(0.3, 0.22, 0.34, 12), STONE[3], at(pm, T(0, 8.55, 0)));
      k.stone.add(box, STONE_LIGHT, at(pm, T(0, 8.82, 0), S(0.6, 0.2, 0.5)));
      k.stone.add(box, STONE[1], at(pm, T(0, 9.05, 0), S(0.5, 0.28, 0.4)));
      // gold cat on the shaft just above the sconce
      insignia(k, at(pm, T(0, 5.4, 0.28), RX(0)), 0.5);
    }
    // a portrait on the plain wall beside the dais
    portrait(k, at(face, T(side * -15.0, 5.2, 0.03)), 2.1, 3.0, rand);
  }

  // ---------------------------------------------------------------- the north wall: the great window recess, the stone either side, the dais's back
  {
    const mAt = (x: number, y: number, back: number) => at(I(), T(x, y, HALL.north - back - FACE));
    for (const side of [-1, 1]) ashlar(k, mAt(side * 5.5, 0, 0), 5.0, SIDE_WALL, 1.0, rand, { moss: 0.5 });
    ashlar(k, mAt(0, 0, 0), 6.0, 3.0, 1.0, rand, { moss: 0.6 });
    ashlar(k, mAt(0, 3.0, 0.45), 6.0, 7.0, 1.0, rand, { course: 0.7, palette: [STONE_DARK, STONE[2], STONE[0]] });
    ashlar(k, mAt(0, 10.0, 0), 6.0, SIDE_WALL - 10.0, 1.0, rand);
    const win = layout.windows.find((w) => w.id === "north-triple");
    if (win) windowFrame(k, at(I(), T(win.position[0], win.position[1] - win.height / 2, HALL.north)), win, rand, { depth: 0.44 });
    // a heavy sill and the cornice
    ledge(k, at(I(), T(0, 2.82, HALL.north + 0.0)), 6.6, 0.2, 0.62, STONE_LIGHT);
    ledge(k, at(I(), T(0, 10.7, HALL.north + 0.22)), 2 * half, 0.34, 0.5, STONE_LIGHT);
    ledge(k, at(I(), T(0, 8.85, HALL.north + 0.12)), 2 * half, 0.2, 0.26, STONE[3]);
    // portraits either side of the great window, behind the banners
    for (const side of [-1, 1]) portrait(k, at(I(), T(side * 6.95, 4.3, HALL.north)), 1.25, 2.1, rand);
  }

  // ---------------------------------------------------------------- the south wall: full height, the great doors in it with oak leaves half open (the facade's outside is the castle's)
  {
    const m = at(I(), T(0, 0, HALL.south), RY(Math.PI), T(0, 0, -FACE));
    ashlar(k, m, 2 * half, SIDE_WALL, 1.0, rand, { opening: { w: DOOR.width, spring: DOOR.spring }, through: true, moss: 0.8 });
    const wall = at(I(), T(0, 0, HALL.south), RY(Math.PI));
    ledge(k, at(wall, T(0, 2.52, 0)), 2 * half, 0.16, 0.2);
    ledge(k, at(wall, T(0, 8.85, 0)), 2 * half, 0.2, 0.26, STONE[3]);
    ledge(k, at(wall, T(0, 10.7, 0)), 2 * half, 0.34, 0.5, STONE_LIGHT);
    // the doorway: three orders of mouldings round its inner edge, jamb shafts, a hood, a gold cat
    const spring = DOOR.spring;
    k.stone.add(archRing(DOOR.width, spring, 0.34, 0.16), STONE_LIGHT, at(wall, T(0, 0, 0.04)));
    k.stone.add(archRing(DOOR.width + 0.7, spring + 0.14, 0.28, 0.12), STONE[1], at(wall, T(0, 0, 0.1)));
    k.stone.add(archRing(DOOR.width + 1.3, spring + 0.3, 0.2, 0.14), STONE[4], at(wall, T(0, 0, 0.15)));
    for (const side of [-1, 1]) {
      column(k, at(wall, T(side * (DOOR.width / 2 + 0.36), 0, 0.26), S(0.5, 0.52, 0.5)), 0.28, spring + 0.9, rand, { shafts: 0 });
      pinnacle(k, at(wall, T(side * (DOOR.width / 2 + 1.1), spring + 1.0, 0.14)), 0.8, 0.2);
    }
    k.stone.add(new ConeGeometry(0.2, 0.55, 4), STONE_LIGHT, at(wall, T(0, DOOR_HEIGHT + 0.95, 0.3), RY(Math.PI / 4)));
    insignia(k, at(wall, T(0, DOOR_HEIGHT + 0.38, 0.2)), 0.8);
    // two oak leaves, hinged at the jambs and swung inward, nearly open
    const hingeZ = HALL.south - 0.14;
    doorLeaf(k, at(I(), T(-DOOR.width / 2, 0, hingeZ), RY(1.38)), DOOR.width, spring, rand);
    doorLeaf(k, at(I(), T(DOOR.width / 2, 0, hingeZ), RY(Math.PI - 1.38)), DOOR.width, spring, rand);
    // a worn threshold, rubbed hollow, and iron straps across it
    k.stone.add(box, STONE_LIGHT, at(I(), T(0, 0.04, HALL.south + 0.5), S(DOOR.width + 0.4, 0.08, 1.8)));
  }

  // ---------------------------------------------------------------- the piers, their arches and the vault
  for (const p of layout.pillars) {
    column(k, at(I(), T(p.x, 0, p.z)), p.r, p.height, rand);
    // a gold cat on the shaft's nave face
    const toNave = -Math.sign(p.x);
    insignia(k, at(I(), T(p.x + toNave * (p.r + 0.04), 3.0, p.z), RY(toNave * (Math.PI / 2))), 0.55);
    // a pier ring of weathering: moss and rain stains at the foot
    for (let i = 0; i < 6; i++) k.foliage.add(new SphereGeometry(range(rand, 0.05, 0.1), 5, 3), pick(rand, ["#3d5a2b", "#4a6a30", "#33502a"]), at(I(), T(p.x + range(rand, -0.6, 0.6), range(rand, 0.9, 1.3), p.z + range(rand, -0.6, 0.6)), S(1.5, 0.6, 1.5)));
  }
  // iron rods for the banners and curtains: finials at the ends, brackets back to the pier or wall, rings on the curtain rods
  for (const b of layout.banners) {
    const m = at(I(), T(b.position[0], b.position[1], b.position[2]), RY(b.facing));
    const w = b.width + 0.34;
    k.metal.add(cyl(0.032, 0.032, w, 8), IRON[0], at(m, T(0, 0.05, 0.06), RZ(Math.PI / 2)));
    for (const sgn of [-1, 1]) {
      k.metal.add(new SphereGeometry(0.06, 8, 6), BRONZE[1], at(m, T(sgn * (w / 2 + 0.02), 0.05, 0.06)));
      k.metal.add(box, IRON[1], at(m, T(sgn * (b.width / 2.6), 0.05, -0.1), S(0.05, 0.05, 0.34)));
    }
    if (b.kind === "curtain") for (let x = -b.width / 2 + 0.1; x <= b.width / 2; x += 0.24) k.metal.add(new TorusGeometry(0.05, 0.01, 5, 10), BRONZE[0], at(m, T(x, 0.05, 0.06), RY(Math.PI / 2)));
  }
  const bays = [...new Set(layout.pillars.map((p) => p.z))].sort((a, b) => b - a);
  const spring = 8.55;
  // transverse ribs across the nave, a boss at each crown, longitudinal ribs between the piers of one side, and wall ribs out to the pilasters
  for (const z of bays) {
    const arc = pointedArc(HALL.nave, 2.5);
    rib(k, arc.map(([u, v]) => [u, spring + v, z] as [number, number, number]), 0.24, STONE[1]);
    k.stone.add(new SphereGeometry(0.24, 10, 8), STONE_LIGHT, at(I(), T(0, spring + 2.5 - 0.02, z), S(1, 0.8, 1)));
    k.plain.add(new TorusGeometry(0.2, 0.025, 5, 14), GOLD, at(I(), T(0, spring + 2.5 - 0.22, z), RX(Math.PI / 2)));
    for (const side of [-1, 1]) {
      // the aisle's arch: from the pier's capital out to the pilaster's
      const aisle = pointedArc((half - 0.2 - HALL.nave) / 2, 1.7);
      const mid = (half - 0.2 + HALL.nave) / 2;
      rib(k, aisle.map(([u, v]) => [side * (mid + u), spring + v, z] as [number, number, number]), 0.17, STONE[0]);
    }
  }
  for (let i = 0; i < bays.length - 1; i++) {
    const za = bays[i];
    const zb = bays[i + 1];
    const a = Math.abs(za - zb) / 2;
    const arc = pointedArc(a, 1.7);
    for (const side of [-1, 1]) rib(k, arc.map(([u, v]) => [side * HALL.nave, spring + 0.1 + v, (za + zb) / 2 + u] as [number, number, number]), 0.19, STONE[3]);
    // a pointed arch across each aisle bay too, its infill a dark spandrel
  }
  // the dark underside of the vault, seen only in glimpses between the ribs, and the ceiling roses the chandeliers hang from
  k.stone.add(box, STONE_DARK, at(I(), T(0, 11.45, midZ), S(2 * half + 1.4, 0.5, spanLen + 1.4)));
  for (const c of layout.chandeliers) {
    k.stone.add(cyl(0.55, 0.62, 0.22, 14), STONE[3], at(I(), T(c.position[0], 11.1, c.position[2])));
    k.metal.add(new TorusGeometry(0.2, 0.04, 6, 12), IRON[2], at(I(), T(c.position[0], 10.9, c.position[2]), RX(Math.PI / 2)));
  }

  // ---------------------------------------------------------------- the dais: balustrades down the steps with the newel cats, the riser's cornice and insignia
  for (const side of [-1, 1]) {
    const run = HALL.daisFoot - HALL.daisTop;
    const angle = Math.atan2(HALL.daisHeight, run);
    const len = Math.hypot(run, HALL.daisHeight);
    const cx = side * 3.85;
    const cz = (HALL.daisFoot + HALL.daisTop) / 2;
    k.stone.add(box, STONE[1], at(I(), T(cx, HALL.daisHeight / 2 + 0.45, cz), RX(angle), S(0.4, 0.8, len)));
    k.stone.add(box, STONE_LIGHT, at(I(), T(cx, HALL.daisHeight / 2 + 0.88, cz), RX(angle), S(0.5, 0.1, len + 0.1)));
    // little balusters under the rail
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const z = HALL.daisFoot - run * t;
      k.stone.add(cyl(0.07, 0.09, 0.5, 6), STONE[3], at(I(), T(side * 3.62, HALL.daisHeight * t + 0.4, z)));
    }
    // newel at the foot, with a stone cat
    k.stone.add(box, STONE[1], at(I(), T(cx, 0.55, HALL.daisFoot + 0.25), S(0.6, 1.1, 0.6)));
    k.stone.add(box, STONE_LIGHT, at(I(), T(cx, 1.13, HALL.daisFoot + 0.25), S(0.72, 0.1, 0.72)));
    stoneCat(k, at(I(), T(cx, 1.18, HALL.daisFoot + 0.25), RY(-side * 0.3), S(0.5, 0.5, 0.5)), rand);
    // the moulding along the top of the riser and a gold cat on its face
    ledge(k, at(I(), T(side * 5.9, HALL.daisHeight - 0.2, HALL.daisTop + 0.08)), 4.5, 0.2, 0.3, STONE_LIGHT);
    insignia(k, at(I(), T(side * 5.9, 0.62, HALL.daisTop + 0.04)), 0.7);
  }
  onGround(k, oy + HALL.daisHeight);
  // the throne itself, a little smaller than its own reference so its horns stay under the vault
  buildThrone(k, at(I(), T(layout.throne.position[0], layout.throne.position[1], layout.throne.position[2]), S(0.82, 0.82, 0.82)), lcg(layout.throne.seed + 3));
  onGround(k, oy);
  // the dais steps in dressed stone: the terrain under them is only a heightfield, so each tread and riser is built here, with a worn nosing
  {
    const treads = 8;
    const depth = (HALL.daisFoot - HALL.daisTop) / treads;
    for (let n = 0; n < treads - 1; n++) {
      const h = HALL.daisHeight * (1 - (n + 1) / treads);
      const zNorth = HALL.daisTop + n * depth;
      const zSouth = zNorth + depth;
      k.stone.add(box, STONE[(n + 1) % 3], at(I(), T(0, h / 2 + 0.006, (zNorth + zSouth + 0.06) / 2), S(7.2, h + 0.012, depth + 0.06)));
      k.stone.add(box, STONE[3], at(I(), T(0, h + 0.004, zSouth + 0.02), S(7.24, 0.03, 0.12)));
      k.stone.add(box, STONE_DARK, at(I(), T(0, h - 0.07, zSouth + 0.075), S(7.2, 0.05, 0.02)));
    }
  }
  onGround(k, oy);

  // ---------------------------------------------------------------- the balustrades between the piers of the two window bays, and their newel posts
  {
    const vase = new LatheGeometry([[0.0, 0], [0.06, 0], [0.05, 0.06], [0.07, 0.18], [0.095, 0.32], [0.07, 0.46], [0.045, 0.58], [0.05, 0.72], [0.075, 0.78], [0.0, 0.78]].map(([x, y]) => new Vector2(x, y)), 8);
    for (const b of layout.balustrades) {
      const len = b.z1 - b.z0;
      const m = at(I(), T(b.x, 0, (b.z0 + b.z1) / 2));
      k.stone.add(box, STONE[1], at(m, T(0, 0.15, 0), S(0.46, 0.3, len)));
      k.stone.add(box, STONE_LIGHT, at(m, T(0, 0.31, 0), S(0.4, 0.04, len + 0.05)));
      k.stone.add(box, STONE_LIGHT, at(m, T(0, 1.13, 0), S(0.36, 0.13, len + 0.08)));
      k.stone.add(box, STONE[3], at(m, T(0, 1.215, 0), S(0.3, 0.04, len + 0.1)));
      const n = Math.max(3, Math.round(len / 0.27));
      for (let i = 0; i <= n; i++) k.stone.add(vase, pick(rand, STONE), at(m, T(0, 0.33, -len / 2 + (i / n) * len)));
      for (const z of [-len / 2, len / 2]) {
        k.stone.add(box, STONE[1], at(m, T(0, 0.78, z), S(0.46, 1.56, 0.46)));
        k.stone.add(box, STONE_LIGHT, at(m, T(0, 1.58, z), S(0.56, 0.1, 0.56)));
        k.stone.add(new SphereGeometry(0.2, 10, 8), STONE_LIGHT, at(m, T(0, 1.8, z), S(1, 1.1, 1)));
      }
    }
  }

  // ---------------------------------------------------------------- the knights at the doors
  layout.statues.forEach((s, i) => {
    if (s.kind !== "knight") return;
    buildKnight(k, at(I(), T(s.position[0], s.position[1], s.position[2]), RY(s.facing), S(s.scale, s.scale, s.scale)), lcg(s.seed), i === 0 ? 0.32 : 0.72);
  });

  // ---------------------------------------------------------------- the iron: sconces, braziers, candle stands
  for (const f of layout.fires) {
    const m = at(I(), T(f.position[0], f.position[1], f.position[2]), RY(f.facing));
    if (f.kind === "sconce") {
      sconce(k, m);
      // soot streaked up the stone above it
      k.plain.add(box, "#17120f", at(m, T(0, 0.9, 0.012), S(0.34, 1.0, 0.01)));
    } else if (f.kind === "brazier") {
      brazier(k, m, f.scale, rand);
      k.stone.add(cyl(0.7 * f.scale, 0.8 * f.scale, 0.18, 12), STONE[3], at(m, T(0, 0.09, 0)));
    } else if (f.kind === "candle") {
      candleStand(k, m, f.scale, rand);
    } else if (f.kind === "taper") {
      taperStick(k, m, f.scale, rand);
    }
  }

  // ---------------------------------------------------------------- dressing: urns, the lectern, the floor's inlay, the jungle's finger in the hall
  for (const u of layout.urns) urn(k, at(I(), T(u.position[0], u.position[1], u.position[2])), u.scale, lcg(u.seed));
  lectern(k, at(I(), T(layout.lectern.position[0], layout.lectern.position[1], layout.lectern.position[2]), RY(layout.lectern.facing)), lcg(layout.lectern.seed));
  // inlay: a double line either side of the carpet and a band across at each pier
  for (const side of [-1, 1]) {
    k.stone.add(box, STONE_LIGHT, at(I(), T(side * 2.12, 0.012, 0.5), S(0.12, 0.024, 25.5)));
    k.stone.add(box, STONE_DARK, at(I(), T(side * 2.32, 0.012, 0.5), S(0.06, 0.024, 25.5)));
  }
  for (const z of bays) k.stone.add(box, STONE_DARK, at(I(), T(0, 0.012, z), S(2 * HALL.nave, 0.024, 0.1)));
  // vines hanging from the ribs, and a clump of broad leaves where the roof has let the rain and light in
  for (const [x, z] of [[-4.2, 3], [4.4, -2], [-3.9, -7], [4.1, 8], [-6.4, 5.5]] as const) vine(k, rand, new Vector3(x, 9.0 + rand() * 0.6, z), range(rand, 2.6, 4.4), 0.3);
  for (const [x, z] of [[-7.0, 12.9], [7.0, 12.9], [-6.9, -3.2]] as const) leafClump(k, at(I(), T(x, 0, z)), 0.8, rand, 6);
  // a few fallen blocks and chips of stone by the west wall
  for (let i = 0; i < 8; i++) k.stone.add(box, pick(rand, STONE), at(I(), T(range(rand, -7, -5.6), 0.12, range(rand, -2, 1.5)), RY(rand() * Math.PI), S(range(rand, 0.2, 0.5), range(rand, 0.12, 0.3), range(rand, 0.2, 0.45))));
  return mergeKit(k);
}
