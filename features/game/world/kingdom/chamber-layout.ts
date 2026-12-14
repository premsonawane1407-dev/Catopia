// The castle's side chambers, furnished: where every shelf, table, barrel, case, pew and candle stands in the library, the storeroom, the relic gallery and the
// chapel, and in the hidden vault behind the storeroom's tapestry. In the hall's frame (see plan.ts). Nothing here draws anything: the drawing is in
// chamber-geometry.ts, and the collisions are the ones listed here.
import type { Collider } from "../../player/colliders";
import { CHAMBERS, VAULT, type Chamber, type ChamberKind } from "./plan";
import type { Banner, Fire, GlassWindow, XYZ } from "./layout";

export type PropKind =
  | "shelf"
  | "lowshelf"
  | "table"
  | "roundtable"
  | "chair"
  | "stool"
  | "barrel"
  | "cask"
  | "crate"
  | "sack"
  | "plinth"
  | "armour"
  | "altar"
  | "pew"
  | "chest"
  | "ladder"
  | "globe"
  | "lectern"
  | "jars"
  | "hay"
  | "bookstack"
  | "rug";

export interface Prop {
  id: string;
  kind: PropKind;
  position: XYZ;
  /** Turn about y: 0 faces +z (south). */
  rotationY: number;
  /** For things with a length (a shelf, a table, a pew, a rug). */
  w: number;
  /** For things with a depth (a table, a rug). */
  d: number;
  seed: number;
}

/** The display cases: a plinth's top is this high, and the brass-framed case standing on it is this tall (its own lamp hangs under the case's cap). */
export const PLINTH_TOP = 1.35;
export const CASE_HEIGHT = 0.72;

/** A floor-standing candle stand's footprint and height: the cat cannot walk through one (the hall's stands and the chambers' are the same). */
export const CANDLE_STAND = { r: 0.2, height: 1.8 } as const;

/** The stand of a floor-standing candle as a collider, or null for a flame that is not on the floor (a taper on a table, a sconce, a brazier, a torch). */
export function standCollider(fire: Fire): Collider | null {
  if (fire.kind !== "candle" || fire.position[1] !== 0) return null;
  return { kind: "circle", id: fire.id, x: fire.position[0], z: fire.position[2], r: CANDLE_STAND.r, height: CANDLE_STAND.height };
}

/** What the relics are, in the gallery's cases, in order. */
export const RELICS = ["crown", "scepter", "idol", "collar", "orb"] as const;
export type Relic = (typeof RELICS)[number];

export interface ChamberLayout {
  id: string;
  kind: ChamberKind | "vault";
  side: -1 | 1;
  /** The room's inside: x as a distance from the hall's axis (the hall's wall to the wing's outer wall), z as the north and south ends. */
  x0: number;
  x1: number;
  zN: number;
  zS: number;
  props: Prop[];
  fires: Fire[];
  /** The stained glass in the room's outer wall (or, in the chapel, a self-lit panel behind the altar). */
  windows: GlassWindow[];
  banners: Banner[];
  /** Which relic each case holds, by prop id. */
  relics: Record<string, Relic>;
  colliders: Collider[];
}

/** The sizes the props stand on the floor with: [width, depth, height] of the footprint for a box, or a radius for a circle. */
const FOOT: Record<PropKind, { box?: [number, number]; r?: number; h: number }> = {
  shelf: { box: [2.0, 0.62], h: 3.8 },
  lowshelf: { box: [2.0, 0.62], h: 2.0 },
  table: { box: [2.6, 1.1], h: 1.0 },
  roundtable: { r: 1.05, h: 1.0 },
  chair: { r: 0.3, h: 1.0 },
  stool: { r: 0.26, h: 0.6 },
  barrel: { r: 0.44, h: 1.1 },
  cask: { r: 0.52, h: 1.0 },
  crate: { box: [0.95, 0.95], h: 0.95 },
  sack: { r: 0.36, h: 0.6 },
  plinth: { box: [1.0, 1.0], h: 2.2 },
  armour: { r: 0.5, h: 3.2 },
  altar: { box: [2.4, 0.95], h: 1.3 },
  pew: { box: [2.5, 0.6], h: 1.0 },
  chest: { box: [1.1, 0.7], h: 0.7 },
  ladder: { h: 0 },
  globe: { r: 0.4, h: 1.7 },
  lectern: { r: 0.45, h: 1.6 },
  jars: { h: 0 },
  hay: { h: 0 },
  bookstack: { h: 0 },
  rug: { h: 0 },
};

/** The footprint of a prop as a collider (a turn of a quarter-circle swaps the box's sides), or null for what the cat may walk over or through. */
function colliderOf(p: Prop): Collider | null {
  const foot = FOOT[p.kind];
  if (foot.r !== undefined) return { kind: "circle", id: p.id, x: p.position[0], z: p.position[2], r: foot.r * (p.w > 0 && p.kind === "roundtable" ? p.w : 1), height: foot.h };
  if (!foot.box) return null;
  const quarter = Math.abs(Math.sin(p.rotationY)) > 0.7;
  const w = (p.w > 0 ? p.w : foot.box[0]) / 2;
  const d = (p.d > 0 ? p.d : foot.box[1]) / 2;
  return { kind: "box", id: p.id, x: p.position[0], z: p.position[2], hx: quarter ? d : w, hz: quarter ? w : d, height: foot.h };
}

const HALF_PI = Math.PI / 2;

function build(chamber: Chamber | { id: string; kind: "vault"; side: -1; x0: number; x1: number; zN: number; zS: number }, seed: number): ChamberLayout {
  const props: Prop[] = [];
  const fires: Fire[] = [];
  const windows: GlassWindow[] = [];
  const banners: Banner[] = [];
  const relics: Record<string, Relic> = {};
  const side = chamber.side;
  const sgn = side;
  let n = 0;
  const id = (k: string) => `${chamber.id}-${k}-${n++}`;
  const put = (kind: PropKind, x: number, z: number, rotationY = 0, w = 0, d = 0): Prop => {
    const p: Prop = { id: id(kind), kind, position: [x, 0, z], rotationY, w, d, seed: seed + n * 13 };
    props.push(p);
    return p;
  };
  const flame = (kind: Fire["kind"], x: number, y: number, z: number, facing = 0, scale = 1, light = false) => fires.push({ id: id(kind), kind, position: [x, y, z], facing, scale, light, seed: seed + 500 + n * 7 });
  const win = (x: number, y: number, z: number, facing: number, width: number, height: number, palette: number, casts = true) =>
    windows.push({ id: id("window"), kind: "lancet", position: [x, y, z], facing, width, height, palette, casts, seed: seed + 900 + n * 11 });
  const door = (chamber as Chamber).doorZ;
  const cz = (chamber.zN + chamber.zS) / 2;
  // the outer wall's inner face, and the hall wall's: x of each, with the sign of the wing
  const outerX = sgn * chamber.x1;
  const hallX = sgn * chamber.x0;
  /** Facing of a window or sconce on the outer wall, looking into the room (the room is on the hall's side of it). */
  const faceIn = -sgn * HALF_PI;
  const faceOut = sgn * HALF_PI;
  // two windows in the outer wall, either side of the door's height
  const outerWindows = (palettes: [number, number]) => {
    win(outerX + -sgn * 0.3, 3.7, cz - 2.2, faceIn, 1.15, 3.5, palettes[0]);
    win(outerX + -sgn * 0.3, 3.7, cz + 2.2, faceIn, 1.15, 3.5, palettes[1]);
  };

  if (chamber.kind === "library") {
    outerWindows([1, 0]);
    // shelves along the north and south walls, low cases under the window, taller ones either side of the door
    for (const x of [-15.0, -12.9, -10.8]) {
      put("shelf", x, chamber.zN + 0.34, 0, 2.0);
      put("shelf", x, chamber.zS - 0.34, Math.PI, 2.0);
    }
    for (const z of [cz - 2.2, cz + 2.2]) put("lowshelf", outerX + 0.34 * -sgn, z, faceIn, 2.0);
    put("shelf", hallX + -sgn * 0.34 * -1, door - 2.45, faceOut, 2.0);
    put("shelf", hallX + -sgn * 0.34 * -1, door + 2.45, faceOut, 2.0);
    // the reading table with its chairs, the rug under it, a lectern and a globe
    put("rug", -12.8, door, 0, 4.6, 3.4);
    put("table", -12.8, door, HALF_PI, 2.8, 1.15);
    put("chair", -12.8, door - 1.25, 0);
    put("chair", -12.8, door + 1.25, Math.PI);
    put("stool", -14.4, door + 0.7, 0.4);
    put("lectern", -10.6, chamber.zN + 1.4, 0.6);
    put("globe", -15.2, chamber.zS - 1.2, 0);
    put("ladder", -12.9, chamber.zN + 0.62, 0);
    put("bookstack", -14.4, door - 0.3, 0.3);
    flame("candle", -14.9, 0, door + 1.7, 0, 0.95);
    flame("candle", -11.0, 0, door - 1.7, 0, 0.95);
    flame("sconce", -16.0, 3.0, cz, faceIn, 0.9);
    flame("sconce", -13.0, 3.1, chamber.zN + 0.1, 0, 0.9);
    flame("sconce", -13.0, 3.1, chamber.zS - 0.1, Math.PI, 0.9);
    // two tapers on the reading table, one on the lectern's shelf
    flame("taper", -12.8, 0.98, door - 0.6, 0, 1);
    flame("taper", -12.8, 0.98, door + 0.7, 0, 1);
  } else if (chamber.kind === "storeroom") {
    outerWindows([3, 1]);
    // barrels and casks along the west wall, crates stacked in the corners, sacks, jars on shelves, a broken table
    put("barrel", -15.6, chamber.zN + 0.7);
    put("barrel", -14.55, chamber.zN + 0.55);
    put("barrel", -15.65, chamber.zN + 1.75);
    put("cask", -15.4, chamber.zN + 3.4, HALF_PI);
    put("cask", -15.4, chamber.zN + 4.5, HALF_PI);
    put("crate", -10.6, chamber.zN + 0.65, 0.2);
    put("crate", -10.55, chamber.zN + 1.7, -0.1);
    put("crate", -10.65, chamber.zS - 0.7, 0.35);
    put("sack", -12.0, chamber.zS - 0.6);
    put("sack", -11.4, chamber.zS - 1.28);
    put("sack", -13.0, chamber.zS - 0.55);
    put("shelf", -14.3, chamber.zS - 0.34, Math.PI, 2.0);
    put("jars", -14.3, chamber.zS - 0.34, Math.PI, 2.0);
    put("hay", -13.5, chamber.zN + 2.6, 0.3, 2.2, 1.6);
    put("chair", -13.0, chamber.zN + 4.4, 2.2);
    flame("sconce", -13.3, 3.0, chamber.zS - 0.1, Math.PI, 0.9);
    flame("sconce", -16.0, 3.0, cz, faceIn, 0.9);
    flame("taper", -10.6, 0.96 + 0.95, chamber.zN + 0.65, 0, 1);
    flame("candle", -11.2, 0, chamber.zN + 3.0, 0, 0.9);
    // the tapestry in the north wall, over the passage to the vault
    banners.push({ id: id("tapestry"), kind: "tapestry", position: [VAULT.doorX, 3.3, chamber.zN + 0.1], facing: 0, width: 1.95, height: 3.25, seed: seed + 77 });
  } else if (chamber.kind === "relics") {
    outerWindows([2, 3]);
    // five cases, one for each relic, on plinths round the walls (a full plinth's width apart, none on another); a suit of armour in each of the hall-side corners,
    // turned to face the room; a round table with a map; the rug
    const cases: [number, number, number][] = [
      [outerX - sgn * 0.75, cz - 3.0, faceIn],
      [outerX - sgn * 0.75, cz + 3.0, faceIn],
      [hallX + sgn * 2.3, chamber.zN + 0.8, 0],
      [hallX + sgn * 4.1, chamber.zN + 0.8, 0],
      [hallX + sgn * 3.6, chamber.zS - 0.8, Math.PI],
    ];
    cases.forEach(([x, z, rot], i) => {
      const p = put("plinth", x, z, rot);
      relics[p.id] = RELICS[i];
    });
    put("rug", 13.0, door, 0, 4.6, 3.6);
    put("roundtable", 13.0, door, 0, 0.85);
    // (each faces the middle of the room: the angle from +z to the direction from the corner to the table)
    const armourAt = (x: number, z: number) => put("armour", x, z, Math.atan2(13.0 - x, door - z));
    armourAt(hallX + sgn * 0.75, chamber.zN + 0.75);
    armourAt(hallX + sgn * 0.75, chamber.zS - 0.75);
    flame("candle", 11.2, 0, door - 2.3, 0, 0.95);
    flame("candle", 11.2, 0, door + 2.3, 0, 0.95);
    // two more stands along the outer wall, between the windows, so the cases there are not in the dark
    flame("candle", 15.3, 0, door - 1.4, 0, 1.0);
    flame("candle", 15.3, 0, door + 1.4, 0, 1.0);
    flame("sconce", 16.0, 3.0, cz, faceIn, 0.9);
    flame("sconce", 13.0, 3.1, chamber.zS - 0.1, Math.PI, 0.9);
    flame("sconce", 13.0, 3.1, chamber.zN + 0.1, 0, 0.9);
    flame("taper", 13.0, 0.98, door, 0, 1);
  } else if (chamber.kind === "chapel") {
    // the altar against the east wall, with tall candles either side; six pews in three rows facing it, an aisle down the middle to the door
    put("altar", 15.6, door, -HALF_PI, 2.4, 0.95);
    for (const x of [11.4, 12.9, 14.4]) {
      put("pew", x, door - 2.25, HALF_PI, 2.1, 0.6);
      // (the chapel's door is nearer its south end than its north, so this row stands a little closer to the aisle to stay clear of the south wall)
      put("pew", x, door + 2.15, HALF_PI, 2.1, 0.6);
    }
    put("rug", 13.0, door, HALF_PI, 6.2, 1.5);
    flame("candle", 15.0, 0, door - 2.0, 0, 1.15, true);
    flame("candle", 15.0, 0, door + 2.0, 0, 1.15, true);
    flame("candle", 11.0, 0, chamber.zN + 0.6, 0, 1.0);
    flame("candle", 11.0, 0, chamber.zS - 0.6, 0, 1.0);
    flame("sconce", 16.0, 3.0, door - 3.2, faceIn, 0.9);
    flame("sconce", 16.0, 3.0, door + 3.2, faceIn, 0.9);
    // a stained-glass panel above the altar, lit from behind
    win(outerX + -sgn * 0.12, 4.1, door, faceIn, 1.9, 3.6, 2, false);
    win(outerX + -sgn * 0.3, 3.7, door - 3.5, faceIn, 0.9, 3.0, 0, true);
    win(outerX + -sgn * 0.3, 3.7, door + 3.5, faceIn, 0.9, 3.0, 3, true);
  } else {
    // the hidden vault: a pedestal with the Royal Collar, two chests, shelves with goblets, candles
    put("plinth", VAULT.doorX, chamber.zN + 1.4, 0);
    put("chest", sgn * (chamber.x0 + 1.0), chamber.zN + 0.7, 0.15, 1.2, 0.75);
    put("chest", sgn * (chamber.x1 - 1.0), chamber.zN + 0.75, -0.2, 1.0, 0.7);
    put("jars", sgn * (chamber.x1 - 0.34), cz + 0.2, -sgn * HALF_PI, 1.8);
    put("barrel", sgn * (chamber.x0 + 0.6), chamber.zS - 0.7);
    flame("candle", sgn * (chamber.x1 - 1.3), 0, chamber.zS - 0.9, 0, 0.9);
    flame("candle", sgn * (chamber.x0 + 1.2), 0, chamber.zS - 1.1, 0, 0.9);
    flame("sconce", sgn * (chamber.x1 - 0.1), 2.8, cz, faceIn, 0.8);
    flame("sconce", sgn * (chamber.x0 + 0.1), 2.8, cz, -faceIn, 0.8);
    flame("taper", VAULT.doorX - 0.6, 1.35, chamber.zN + 1.4, 0, 1);
  }
  const colliders = [...props.map(colliderOf), ...fires.map(standCollider)].filter((c): c is Collider => c !== null);
  return { id: chamber.id, kind: chamber.kind, side: chamber.side, x0: chamber.x0, x1: chamber.x1, zN: chamber.zN, zS: chamber.zS, props, fires, windows, banners, relics, colliders };
}

/** Every chamber and the vault, furnished. */
export function chamberLayouts(seed: number): ChamberLayout[] {
  const rooms = CHAMBERS.map((c, i) => build(c, seed + i * 101));
  rooms.push(build({ id: "vault", kind: "vault", side: -1, x0: VAULT.x0, x1: VAULT.x1, zN: VAULT.zN, zS: VAULT.zS }, seed + 909));
  return rooms;
}
