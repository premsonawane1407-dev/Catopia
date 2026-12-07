// The Forgotten Kingdom, laid out: where every tower, wall, pillar, window, flame, banner and statue of the castle and its throne hall stands, and
// what is solid. The drawing (castle-geometry.ts, hall-geometry.ts, ...) and the collisions both read these lists, so what the cat sees and what
// it bumps into always agree. Nothing here draws anything.
//
// Two parts of one building:
//  - the castle's outside, in the jungle of Pawsfield. Laid out around its "gate" (the foot of the stair in front of the great doors, on the ground);
//    the castle stands behind it, to the north (-z), facing +z like every building in the world, so the camera sees its front.
//  - the throne hall and its side chambers, inside it: a frame of its own (x across, z along the hall, the great doors at +z and the throne at -z, see
//    plan.ts), standing in the world where the castle's front wall is. The cat walks in from the stair, through the great doors, with nothing to press.
import type { Collider } from "../../player/colliders";

import { BACK, CHAMBERS, CHAMBER_DOOR, CHAMBER_DOOR_HEIGHT, DOOR, DOOR_HEIGHT, FRONT, HALL, NAVE_OUTER, PIER_Z, RAILED_BAYS, RAIL_X, ROOM_WALL, VAULT, WALL, WING_OUTER, WINDOW_BAYS, planColliders, placeCollider, type Chamber } from "./plan";
import { chamberLayouts, standCollider, type ChamberLayout } from "./chamber-layout";

export { BACK, CHAMBERS, CHAMBER_DOOR, CHAMBER_DOOR_HEIGHT, DOOR, DOOR_HEIGHT, FRONT, HALL, NAVE_OUTER, PIER_Z, RAIL_X, ROOM_WALL, VAULT, WALL, WING_OUTER, WINDOW_BAYS };
export type { Chamber, ChamberLayout };

export type XZ = [number, number];
export type XYZ = [number, number, number];

/** How high the landing in front of the great doors is above the ground (the stair rises to it). */
export const LANDING_HEIGHT = 1.0;
/** Z (relative to the gate) of the foot of the great doors, and how far the stair and the landing reach out in front of them. */
export const DOOR_Z = -5.2;
export const STAIR_RUN = 3.3;
/** Half the width of the stair between its parapets' inner faces. */
export const STAIR_HALF = 2.3;

export interface Tower {
  x: number;
  z: number;
  r: number;
  /** Height of the shaft above its base. */
  h: number;
  /** Height of the conical spire (0 for a tower whose top has fallen). */
  spire: number;
  /** A tower whose top is broken off, with rubble. */
  ruined: boolean;
  /** How many slit windows it has on the side the camera sees. */
  slits: number;
  seed: number;
}
export interface WallRun {
  from: XZ;
  to: XZ;
  thickness: number;
  height: number;
  /** A gap, as fractions along the wall (fallen in, with rubble). */
  broken?: [number, number];
  seed: number;
}
export type FireKind = "torch" | "brazier" | "sconce" | "candle" | "chandelier" | "taper";
export interface Fire {
  id: string;
  kind: FireKind;
  position: XYZ;
  /** Turn about y: 0 faces +z (a sconce's mouth points this way). */
  facing: number;
  /** 1 is a hand torch; a brazier is bigger. */
  scale: number;
  /** Gets a real light of its own (only the few that matter most do). */
  light: boolean;
  seed: number;
}
export type GlassKind = "lancet" | "triple" | "rose" | "slit";
export interface GlassWindow {
  id: string;
  kind: GlassKind;
  /** The middle of the window's opening on the wall's face. */
  position: XYZ;
  /** Turn about y: 0 faces +z (looks toward the camera). The wall's inner face is the side that faces this way. */
  facing: number;
  width: number;
  height: number;
  /** Which stained-glass palette: 0 moonlit blues, 1 amber and gold, 2 crimson and rose, 3 emerald and teal. */
  palette: number;
  /** Throws a pattern of coloured light on the floor and across the room. */
  casts: boolean;
  seed: number;
}
export interface Banner {
  id: string;
  kind: "banner" | "curtain" | "tapestry";
  /** The top edge's middle, where it hangs from. */
  position: XYZ;
  facing: number;
  width: number;
  height: number;
  seed: number;
}
export interface Statue {
  id: string;
  kind: "knight" | "cat";
  position: XYZ;
  facing: number;
  scale: number;
  seed: number;
}
export interface Pillar {
  x: number;
  z: number;
  height: number;
  /** Radius of the main shaft. */
  r: number;
}

// ---------------------------------------------------------------- the castle's outside
export interface GateLayout {
  origin: XYZ;
  towers: Tower[];
  walls: WallRun[];
  /** The nave's block: x extent (each side of the doors), z of the front face and of the back, and the heights to its eaves and ridge. */
  keep: { x: number; zFront: number; zBack: number; height: number; ridge: number };
  /** The wings either side of the nave (the chambers' block): where they stand out to, and the height of their eaves. */
  wings: { x0: number; x1: number; height: number };
  /** The great doors: width of the opening, height to the point of the arch. */
  doorway: { width: number; height: number };
  fires: Fire[];
  statues: Statue[];
  windows: GlassWindow[];
  colliders: Collider[];
}

/** Gate-relative z of the hall's local origin: the front wall's outer face (FRONT in the hall's frame) is DOOR_Z from the gate. */
export const HALL_OFFSET_Z = DOOR_Z - FRONT;

/** Where the hall's local origin stands in the world for a castle whose gate is at `gate` on ground of height `ground`: the floor is the landing's height. */
export function hallOriginFor(gate: XZ, ground: number): XYZ {
  return [gate[0], ground + LANDING_HEIGHT, gate[1] + HALL_OFFSET_Z];
}

/** The castle's outside, in world coordinates, around the gate `(x, y, z)` (the foot of the stair, ground height y). */
export function gateLayout(gate: XZ, ground: number, seed: number): GateLayout {
  const [gx, gz] = gate;
  const at = (lx: number, lz: number): XZ => [gx + lx, gz + lz];
  /** A point in world coordinates from the gate-relative x and z and a world height. */
  const p3 = (lx: number, lz: number, y: number): XYZ => [gx + lx, y, gz + lz];
  const base = ground + LANDING_HEIGHT;
  const tower = (lx: number, lz: number, r: number, h: number, spire: number, ruined: boolean, slits: number, s: number): Tower => {
    const [x, z] = at(lx, lz);
    return { x, z, r, h, spire, ruined, slits, seed: seed * 31 + s };
  };
  /** A gate-relative z from a z in the hall's frame. */
  const hz = (z: number) => HALL_OFFSET_Z + z;
  const towers: Tower[] = [
    // the nave's front corners: tall, with slate spires
    tower(-(NAVE_OUTER + 0.9), DOOR_Z + 0.7, 2.3, 15.4, 7.6, false, 4, 1),
    tower(NAVE_OUTER + 0.9, DOOR_Z + 0.7, 2.3, 15.4, 7.6, false, 4, 2),
    // the wings' front ends: one broken off, one still capped
    tower(-(WING_OUTER - 0.4), DOOR_Z + 0.2, 2.1, 9.2, 0, true, 3, 3),
    tower(WING_OUTER - 0.4, DOOR_Z + 0.2, 2.1, 10.4, 5.6, false, 3, 4),
    // two slender turrets at the nave's back corners, seen above the roof
    tower(-(NAVE_OUTER - 0.3), hz(BACK) + 0.6, 1.6, 15.8, 6.6, false, 2, 5),
    tower(NAVE_OUTER - 0.3, hz(BACK) + 0.6, 1.6, 15.8, 6.6, false, 2, 6),
    // and the wings' back ends
    tower(-(WING_OUTER - 0.5), hz(BACK) + 0.4, 1.7, 9.6, 4.8, false, 2, 7),
    tower(WING_OUTER - 0.5, hz(BACK) + 0.4, 1.7, 9.0, 0, true, 2, 8),
  ];
  const walls: WallRun[] = [];
  const keep = { x: NAVE_OUTER, zFront: gz + DOOR_Z, zBack: gz + hz(BACK), height: 11.8, ridge: 19.8 };
  const wings = { x0: NAVE_OUTER, x1: WING_OUTER, height: 7.6 };
  const doorway = { width: DOOR.width, height: DOOR_HEIGHT };
  // Flames: four standing torches up the stair and landing, two sconces either side of the doors, two braziers at the foot of the stair.
  const sconceX = DOOR.width / 2 + 1.25;
  const fires: Fire[] = [
    { id: "stair-torch-w", kind: "torch", position: p3(-3.2, -0.3, ground), facing: 0, scale: 1.25, light: true, seed: seed + 11 },
    { id: "stair-torch-e", kind: "torch", position: p3(3.2, -0.3, ground), facing: 0, scale: 1.25, light: true, seed: seed + 12 },
    { id: "landing-torch-w", kind: "torch", position: p3(-2.7, DOOR_Z + 0.9, base), facing: 0, scale: 1.1, light: false, seed: seed + 13 },
    { id: "landing-torch-e", kind: "torch", position: p3(2.7, DOOR_Z + 0.9, base), facing: 0, scale: 1.1, light: false, seed: seed + 14 },
    { id: "door-sconce-w", kind: "sconce", position: [gx - sconceX, base + 3.4, gz + DOOR_Z + 0.3], facing: 0, scale: 0.9, light: false, seed: seed + 15 },
    { id: "door-sconce-e", kind: "sconce", position: [gx + sconceX, base + 3.4, gz + DOOR_Z + 0.3], facing: 0, scale: 0.9, light: false, seed: seed + 16 },
    { id: "foot-brazier-w", kind: "brazier", position: p3(-5.4, 1.0, ground), facing: 0, scale: 1, light: false, seed: seed + 17 },
    { id: "foot-brazier-e", kind: "brazier", position: p3(5.4, 1.0, ground), facing: 0, scale: 1, light: false, seed: seed + 18 },
  ];
  const statues: Statue[] = [
    { id: "cat-statue-w", kind: "cat", position: p3(-3.9, -1.6, ground), facing: 0.35, scale: 1, seed: seed + 21 },
    { id: "cat-statue-e", kind: "cat", position: p3(3.9, -1.6, ground), facing: -0.35, scale: 1, seed: seed + 22 },
    { id: "cat-statue-landing-w", kind: "cat", position: p3(-6.0, DOOR_Z + 0.2, base), facing: 0.2, scale: 0.8, seed: seed + 23 },
    { id: "cat-statue-landing-e", kind: "cat", position: p3(6.0, DOOR_Z + 0.2, base), facing: -0.2, scale: 0.8, seed: seed + 24 },
  ];
  // The lit windows of the castle's outside: a rose window and a triple lancet in the gable, a tall lancet in each flank tower, slits in the wings.
  const f = gz + DOOR_Z + 0.05;
  const windows: GlassWindow[] = [
    { id: "gable-rose", kind: "rose", position: [gx, base + 15.6, f], facing: 0, width: 3.0, height: 3.0, palette: 2, casts: false, seed: seed + 31 },
    { id: "gable-triple", kind: "triple", position: [gx, base + 10.1, f], facing: 0, width: 4.2, height: 3.3, palette: 0, casts: false, seed: seed + 32 },
    { id: "tower-w-lancet", kind: "lancet", position: [towers[0].x, base + 9.0, towers[0].z + towers[0].r - 0.02], facing: 0, width: 0.9, height: 2.5, palette: 1, casts: false, seed: seed + 33 },
    { id: "tower-e-lancet", kind: "lancet", position: [towers[1].x, base + 9.0, towers[1].z + towers[1].r - 0.02], facing: 0, width: 0.9, height: 2.5, palette: 3, casts: false, seed: seed + 34 },
  ];
  [[-1, 12.9, 3], [-1, 15.0, 1], [1, 12.9, 0], [1, 15.0, 2]].forEach(([side, ax, pal], i) => windows.push({ id: `wing-lancet-${i}`, kind: "lancet", position: [gx + side * ax, base + 4.4, f], facing: 0, width: 0.95, height: 3.0, palette: pal, casts: false, seed: seed + 40 + i }));
  const colliders: Collider[] = [];
  towers.forEach((t, i) => colliders.push({ kind: "circle", id: `castle-tower-${i}`, x: t.x, z: t.z, r: t.r, height: base + t.h }));
  // The low parapets that line the stair, with the blocks the cat statues stand on. (The castle's walls are the plan's: see hallLayout.)
  colliders.push(
    { kind: "box", id: "castle-parapet-w", x: gx - STAIR_HALF - 0.3, z: gz - STAIR_RUN / 2, hx: 0.3, hz: STAIR_RUN / 2, height: ground + LANDING_HEIGHT + 0.7 },
    { kind: "box", id: "castle-parapet-e", x: gx + STAIR_HALF + 0.3, z: gz - STAIR_RUN / 2, hx: 0.3, hz: STAIR_RUN / 2, height: ground + LANDING_HEIGHT + 0.7 },
  );
  statues.forEach((s) => colliders.push({ kind: "circle", id: `castle-${s.id}`, x: s.position[0], z: s.position[2], r: 0.55 * s.scale, height: s.position[1] + 1.8 * s.scale }));
  fires.filter((q) => q.kind === "torch" || q.kind === "brazier").forEach((q) => colliders.push({ kind: "circle", id: `castle-${q.id}`, x: q.position[0], z: q.position[2], r: q.kind === "brazier" ? 0.5 : 0.2, height: q.position[1] + 2 }));
  return { origin: [gx, ground, gz], towers, walls, keep, wings, doorway, fires, statues, windows, colliders };
}

// ---------------------------------------------------------------- the throne hall
/** How far the hall's coloured glass sits back from the wall's inner face, in the thickness of the wall (so the windows have a deep reveal). */
export const WINDOW_INSET = 0.3;

/** A stone balustrade between two piers, on the nave's side of an aisle: the windows behind it are seen over it as from a gallery. */
export interface Balustrade {
  id: string;
  /** x of its line (negative on the west). */
  x: number;
  /** The z range, from the north end to the south end. */
  z0: number;
  z1: number;
}

export interface HallLayout {
  /** Where the hall's local origin stands in the world. Every list below is in the hall's frame; only `colliders` are in the world. */
  origin: XYZ;
  pillars: Pillar[];
  windows: GlassWindow[];
  banners: Banner[];
  statues: Statue[];
  fires: Fire[];
  /** Chandeliers: where each hangs from (the top of its chain). */
  chandeliers: { id: string; position: XYZ; seed: number }[];
  throne: { position: XYZ; seed: number };
  /** The sleeping kitten's seat: the middle of the cushion's top. */
  seat: XYZ;
  /** Stone urns standing against the walls. */
  urns: { position: XYZ; scale: number; seed: number }[];
  /** A reading lectern with its books, near the dais. */
  lectern: { position: XYZ; facing: number; seed: number };
  balustrades: Balustrade[];
  /** The side chambers and the hidden vault, furnished. */
  chambers: ChamberLayout[];
  /** What the cat bumps into, in the world. */
  colliders: Collider[];
}

export const THRONE_SCALE = 0.82;

export function hallLayout(seed: number, origin: XYZ = [0, 0, 0]): HallLayout {
  const pillars: Pillar[] = PIER_Z.flatMap((z) => [-1, 1].map((side) => ({ x: side * HALL.nave, z, height: 8.6, r: 0.62 })));
  // Tall stained-glass lancets in pairs in the side walls' two window bays, a small one over each chamber door, and the great triple window behind the throne.
  const windows: GlassWindow[] = [];
  // each wall shows all four glasses: amber, blue, crimson, emerald
  const pairs: Record<number, number[][]> = { [-1]: [[1, 0], [2, 3]], [1]: [[0, 2], [3, 1]] };
  for (const side of [-1, 1] as const) {
    WINDOW_BAYS.forEach((bay, b) => {
      [-1, 1].forEach((half, h) => {
        windows.push({ id: `${side < 0 ? "w" : "e"}-${b}-${h}`, kind: "lancet", position: [side * (HALL.halfWidth + WINDOW_INSET), 5.4, bay + half * 1.08], facing: -side * (Math.PI / 2), width: 1.5, height: 5.8, palette: pairs[side][b][h], casts: true, seed: seed + 100 + (side < 0 ? 0 : 30) + b * 2 + h });
      });
    });
    CHAMBERS.filter((c) => c.side === side).forEach((c, i) => {
      windows.push({ id: `${side < 0 ? "w" : "e"}-door-${i}`, kind: "lancet", position: [side * (HALL.halfWidth + WINDOW_INSET), 7.4, c.doorZ], facing: -side * (Math.PI / 2), width: 1.4, height: 3.2, palette: (i + (side < 0 ? 1 : 3)) % 4, casts: true, seed: seed + 160 + (side < 0 ? 0 : 10) + i });
    });
  }
  windows.push({ id: "north-triple", kind: "triple", position: [0, 6.5, HALL.north - WINDOW_INSET], facing: 0, width: 5.6, height: 7.0, palette: 2, casts: true, seed: seed + 140 });
  // Banners hang from the inner piers; heavy curtains frame the great window.
  const banners: Banner[] = [];
  [8, -2].forEach((z, i) => {
    [-1, 1].forEach((side) => banners.push({ id: `banner-${i}-${side}`, kind: "banner", position: [side * (HALL.nave - 0.86), 7.3, z], facing: side > 0 ? -Math.PI / 2 : Math.PI / 2, width: 1.25, height: 4.6, seed: seed + 200 + i * 2 + (side > 0 ? 1 : 0) }));
  });
  banners.push({ id: "banner-north-w", kind: "banner", position: [-5.5, 9.0, HALL.north + 0.12], facing: 0, width: 1.4, height: 5.4, seed: seed + 210 });
  banners.push({ id: "banner-north-e", kind: "banner", position: [5.5, 9.0, HALL.north + 0.12], facing: 0, width: 1.4, height: 5.4, seed: seed + 211 });
  banners.push({ id: "curtain-w", kind: "curtain", position: [-3.5, 10.5, HALL.north + 0.2], facing: 0, width: 1.7, height: 9.2, seed: seed + 220 });
  banners.push({ id: "curtain-e", kind: "curtain", position: [3.5, 10.5, HALL.north + 0.2], facing: 0, width: 1.7, height: 9.2, seed: seed + 221 });
  // two long banners flank the great doors on the inside of the front wall
  banners.push({ id: "banner-door-w", kind: "banner", position: [-5.2, 8.4, HALL.south - 0.12], facing: Math.PI, width: 1.4, height: 5.2, seed: seed + 212 });
  banners.push({ id: "banner-door-e", kind: "banner", position: [5.2, 8.4, HALL.south - 0.12], facing: Math.PI, width: 1.4, height: 5.2, seed: seed + 213 });
  // The two knights guard the great doors, one each side, inside the hall.
  const statues: Statue[] = [
    { id: "knight-w", kind: "knight", position: [-3.3, 0, HALL.south - 2.4], facing: Math.PI * 0.04, scale: 1, seed: seed + 300 },
    { id: "knight-e", kind: "knight", position: [3.3, 0, HALL.south - 2.4], facing: -Math.PI * 0.04, scale: 1, seed: seed + 301 },
  ];
  const fires: Fire[] = [];
  // Wall torches in iron sconces on the pilasters, and the two great braziers before the dais.
  [8, 3, -2, -7].forEach((z, i) => {
    [-1, 1].forEach((side) => fires.push({ id: `sconce-${i}-${side}`, kind: "sconce", position: [side * (HALL.halfWidth - 0.4), 3.5, z], facing: side > 0 ? -Math.PI / 2 : Math.PI / 2, scale: 1, light: false, seed: seed + 400 + i * 2 + (side > 0 ? 1 : 0) }));
  });
  fires.push({ id: "brazier-w", kind: "brazier", position: [-3.6, 0, HALL.daisFoot + 0.9], facing: 0, scale: 1.45, light: false, seed: seed + 410 });
  fires.push({ id: "brazier-e", kind: "brazier", position: [3.6, 0, HALL.daisFoot + 0.9], facing: 0, scale: 1.45, light: false, seed: seed + 411 });
  // Candle stands in pairs down both sides of the carpet, and by the throne.
  const standZ = [9.2, 5.2, 1.2, -2.8, -6.8, -10.2];
  standZ.forEach((z, i) => [-1, 1].forEach((side) => fires.push({ id: `candle-${i}-${side}`, kind: "candle", position: [side * 2.55, 0, z], facing: 0, scale: 1, light: false, seed: seed + 420 + i * 2 + (side > 0 ? 1 : 0) })));
  [[-3.9, HALL.daisTop - 0.4], [3.9, HALL.daisTop - 0.4]].forEach(([x, z], i) => fires.push({ id: `throne-candle-${i}`, kind: "candle", position: [x, HALL.daisHeight, z], facing: 0, scale: 1.1, light: false, seed: seed + 430 + i }));
  const chandeliers = [{ id: "chandelier", position: [0, 11.1, -6] as XYZ, seed: seed + 500 }, { id: "chandelier-near", position: [0, 11.1, 6.5] as XYZ, seed: seed + 501 }];
  chandeliers.forEach((c) => fires.push({ id: c.id, kind: "chandelier", position: [c.position[0], 6.5, c.position[2]], facing: 0, scale: 1, light: false, seed: c.seed }));
  const throne = { position: [0, HALL.daisHeight, HALL.north + 1.75] as XYZ, seed: seed + 600 };
  // the cushion's top, in the throne's own frame (1.84 up, 0.12 forward), scaled and set where the throne stands
  const seat: XYZ = [throne.position[0], throne.position[1] + 1.84 * THRONE_SCALE, throne.position[2] + 0.12 * THRONE_SCALE];
  const urns = [0.5, -4.5].flatMap((z, i) => [-1, 1].map((side) => ({ position: [side * 7.3, 0, z] as XYZ, scale: 0.9 + ((i + (side > 0 ? 1 : 0)) % 3) * 0.12, seed: seed + 700 + i * 2 + (side > 0 ? 1 : 0) })));
  const lectern = { position: [-5.4, 0, HALL.daisFoot + 1.8] as XYZ, facing: 0.5, seed: seed + 720 };
  // the balustrades: between the piers of each railed bay
  const balustrades: Balustrade[] = [];
  for (const side of [-1, 1] as const) {
    for (const bay of RAILED_BAYS) {
      const piers = [...PIER_Z].sort((a, b) => b - a);
      const south = piers.filter((z) => z >= bay).pop() ?? bay + 2.5;
      const north = piers.filter((z) => z <= bay)[0] ?? bay - 2.5;
      balustrades.push({ id: `rail-${side}-${bay}`, x: side * RAIL_X, z0: north + 0.7, z1: south - 0.7 });
    }
  }
  const chambers = chamberLayouts(seed + 800);
  const local: Collider[] = [];
  urns.forEach((u, i) => local.push({ kind: "circle", id: `urn-${i}`, x: u.position[0], z: u.position[2], r: 0.42 * u.scale, height: 1.2 }));
  local.push({ kind: "circle", id: "lectern", x: lectern.position[0], z: lectern.position[2], r: 0.5, height: 1.6 });
  pillars.forEach((p, i) => local.push({ kind: "circle", id: `pillar-${i}`, x: p.x, z: p.z, r: p.r + 0.1, height: p.height }));
  local.push({ kind: "box", id: "throne", x: 0, z: throne.position[2] - 0.1, hx: 3.0, hz: 1.5, height: 12 });
  // the balustrades down either side of the dais steps
  for (const side of [-1, 1]) local.push({ kind: "box", id: `dais-cheek-${side}`, x: side * 3.85, z: (HALL.daisFoot + HALL.daisTop) / 2, hx: 0.22, hz: (HALL.daisFoot - HALL.daisTop) / 2 + 0.3, height: 1.7 });
  balustrades.forEach((b) => local.push({ kind: "box", id: b.id, x: b.x, z: (b.z0 + b.z1) / 2, hx: 0.2, hz: (b.z1 - b.z0) / 2, height: 1.2 }));
  statues.forEach((s) => local.push({ kind: "box", id: s.id, x: s.position[0], z: s.position[2], hx: 0.85, hz: 0.85, height: 6 }));
  fires.filter((q) => q.kind === "brazier").forEach((q) => local.push({ kind: "circle", id: q.id, x: q.position[0], z: q.position[2], r: 0.55 * q.scale, height: 2.5 }));
  for (const q of fires) {
    const stand = standCollider(q);
    if (stand) local.push(stand);
  }
  chambers.forEach((c) => local.push(...c.colliders));
  local.push(...planColliders());
  const colliders = local.map((c) => placeCollider(c, origin));
  return { origin, pillars, windows, banners, statues, fires, chandeliers, throne, seat, urns, lectern, balustrades, chambers, colliders };
}
