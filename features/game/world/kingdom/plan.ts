// The castle's plan, in the throne hall's own frame (x across, z along the hall: the great doors are at the south end, +z, and the throne at the north end,
// -z; y up from the floor). Pure numbers, shared by what draws the castle (hall, chambers, outside) and by what is solid in it, so they always agree.
//
//   - The hall (the nave): 16 wide inside, from its south wall to its north wall, a vault of 11.2 high, a flight of steps up to the throne's dais at the north end.
//   - Its long walls are 1.6 thick. In the middle of the hall's length they are outer walls, with the tall stained-glass windows (two bays of them on each side). At
//     each end a block of masonry stands out either side of the hall, 7.6 high with a battlemented roof, and holds the side chambers, each reached through an
//     arched door from the hall's aisle: at the doors' end the library (west) and the relic gallery (east); at the throne's end the storeroom (west) and the chapel (east).
//   - Behind a tapestry in the storeroom's north wall is a hidden vault.
//   - The facade (the front wall, 1.6 thick, with the great doors) is flush across the whole castle; so is the back.
import type { Collider } from "../../player/colliders";

export type XYZ = [number, number, number];

/** The hall's inside measurements. */
export const HALL = {
  halfWidth: 8,
  south: 14,
  north: -18,
  wallHeight: 11.2,
  /** The dais: its steps rise from DAIS_FOOT to the platform, which runs to the north wall. */
  daisFoot: -12,
  daisTop: -16.8,
  daisHeight: 1.2,
  nave: 4.3,
  carpetHalf: 1.55,
} as const;

/** The thickness of the hall's long walls and of its front wall. */
export const WALL = 1.6;
/** Where the castle ends: the front wall's outer face, the back wall's outer face, and each wing's outer face (all measured in the hall's frame). */
export const FRONT = HALL.south + WALL;
export const BACK = -19.6;
export const WING_OUTER = 17.4;
/** The outer face of the hall's long walls (the wings' inner side): everything between it and WING_OUTER is chambers and the masonry round them. */
export const NAVE_OUTER = HALL.halfWidth + WALL;
/** The great doors: width of the opening and where the arch springs (the height to the point is `spring + width * 0.866`). */
export const DOOR = { width: 3.4, spring: 3.2 } as const;
export const DOOR_HEIGHT = DOOR.spring + DOOR.width * 0.866;

export type ChamberKind = "library" | "relics" | "storeroom" | "chapel";
export interface Chamber {
  id: string;
  kind: ChamberKind;
  /** -1 the west, +1 the east. */
  side: -1 | 1;
  /** The room's inside, in absolute x (from the hall's wall out to the wing's outer wall) and z (north end, south end). */
  x0: number;
  x1: number;
  zN: number;
  zS: number;
  /** Where its door is on the hall's wall (z of the middle), and the door's size. */
  doorZ: number;
}

/** The size of a chamber door in the hall's wall. */
export const CHAMBER_DOOR = { width: 2.7, spring: 2.1 } as const;
export const CHAMBER_DOOR_HEIGHT = CHAMBER_DOOR.spring + CHAMBER_DOOR.width * 0.866;
const CH_X0 = NAVE_OUTER;
const CH_X1 = WING_OUTER - 1.2;
const mkChamber = (id: string, kind: ChamberKind, side: -1 | 1, zN: number, zS: number, doorZ: number): Chamber => ({ id, kind, side, x0: CH_X0, x1: CH_X1, zN, zS, doorZ });
export const CHAMBERS: readonly Chamber[] = [
  mkChamber("library", "library", -1, 5.8, 13.8, 9.8),
  mkChamber("relics", "relics", 1, 5.8, 13.8, 9.8),
  mkChamber("storeroom", "storeroom", -1, -14.6, -9.0, -11.8),
  mkChamber("chapel", "chapel", 1, -16.0, -8.6, -11.8),
];
/** How thick the walls between and round the chambers are (north and south ends). */
export const ROOM_WALL = 0.9;

/** The hidden vault behind the storeroom's north wall (west wing): its inside, and the tapestry door that leads to it from the storeroom. */
export const VAULT = { x0: CH_X0, x1: CH_X1, zN: BACK + 1.2, zS: -15.4, doorX: -12.9, doorWidth: 1.5 } as const;

/** The two bays of tall windows in the hall's long walls, where the walls are outer walls (between the two blocks of chambers). */
export const WINDOW_BAYS = [0.5, -4.5] as const;
/** The bays where the aisle is railed off (a balustrade runs between the piers on the nave's side), so the windows are seen over it like a gallery's. */
export const RAILED_BAYS = [0.5, -4.5] as const;
export const PIER_Z = [8, 3, -2, -7, -11.5] as const;
/** x of the balustrade's line, just outside the piers. */
export const RAIL_X = HALL.nave + 0.78;

const box = (id: string, x0: number, x1: number, z0: number, z1: number, height = 12): Collider => ({ kind: "box", id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, height });

/**
 * The castle's walls and solid masses, in the hall's frame. Every wall is a box (the cat's collision is made of boxes and circles); the openings are left
 * as gaps: the great doors, the four chamber doors, the tapestry door to the vault. `gap` is where the openings are in each long wall.
 */
export function planColliders(): Collider[] {
  const out: Collider[] = [];
  // the front wall, with the great doors' opening in the middle
  const dw = DOOR.width / 2 + 0.05;
  out.push(box("front-w", -WING_OUTER, -dw, HALL.south, FRONT), box("front-e", dw, WING_OUTER, HALL.south, FRONT));
  // the back wall, across the whole castle, and the part of it behind the nave
  out.push(box("back", -WING_OUTER, WING_OUTER, BACK, BACK + 1.2), box("back-nave", -NAVE_OUTER, NAVE_OUTER, BACK + 1.2, HALL.north));
  for (const side of [-1, 1] as const) {
    const lo = side * (WING_OUTER - 1.2);
    const hi = side * WING_OUTER;
    const rooms = CHAMBERS.filter((c) => c.side === side).sort((p, q) => p.zN - q.zN);
    const south = rooms[rooms.length - 1];
    const north = rooms[0];
    // the wings' outer walls, along each block
    out.push(box(`wing-outer-${side}-s`, Math.min(lo, hi), Math.max(lo, hi), south.zN - ROOM_WALL, FRONT), box(`wing-outer-${side}-n`, Math.min(lo, hi), Math.max(lo, hi), BACK, north.zS + ROOM_WALL));
    // the hall's long wall, cut by the chamber doors
    const cuts = rooms.map((c) => [c.doorZ - CHAMBER_DOOR.width / 2 - 0.05, c.doorZ + CHAMBER_DOOR.width / 2 + 0.05] as const);
    let cursor = BACK;
    const x0 = Math.min(side * HALL.halfWidth, side * NAVE_OUTER);
    const x1 = Math.max(side * HALL.halfWidth, side * NAVE_OUTER);
    cuts.forEach(([a0, a1], i) => {
      out.push(box(`hall-wall-${side}-${i}`, x0, x1, cursor, a0));
      cursor = a1;
    });
    out.push(box(`hall-wall-${side}-end`, x0, x1, cursor, HALL.south));
    // each chamber's own end walls
    const wx0 = Math.min(side * NAVE_OUTER, side * (WING_OUTER - 1.2));
    const wx1 = Math.max(side * NAVE_OUTER, side * (WING_OUTER - 1.2));
    // (the storeroom's north wall is made below, with the tapestry door cut in it)
    for (const c of rooms) {
      if (c.id !== "storeroom") out.push(box(`${c.id}-wall-n`, wx0, wx1, c.zN - ROOM_WALL, c.zN));
      out.push(box(`${c.id}-wall-s`, wx0, wx1, c.zS, c.zS + ROOM_WALL));
    }
  }
  // the east wing's rear block is solid behind the chapel
  const chapel = CHAMBERS.find((c) => c.id === "chapel")!;
  out.push(box("chapel-behind", NAVE_OUTER, WING_OUTER - 1.2, BACK + 1.2, chapel.zN - ROOM_WALL));
  // the storeroom's north wall with the tapestry door cut in it, and the vault's own south wall
  const store = CHAMBERS.find((c) => c.id === "storeroom")!;
  const d0 = VAULT.doorX - VAULT.doorWidth / 2;
  const d1 = VAULT.doorX + VAULT.doorWidth / 2;
  out.push(box("storeroom-north-w", -(WING_OUTER - 1.2), d0, VAULT.zS, store.zN), box("storeroom-north-e", d1, -NAVE_OUTER, VAULT.zS, store.zN));
  return out;
}

/**
 * Moves a collider from the hall's frame to the world (the hall's origin is where its local (0, 0) stands, on the floor at `origin[1]`). A collider's `height` is
 * the world height of its top (a cat above it stands on it), so a prop's own height is lifted by the floor it stands on: without that a table 0.9 tall on a floor
 * at 1.0 would count as lying beneath the cat's feet and be walked straight through. A wall (no height) stays a wall.
 */
export function placeCollider(c: Collider, origin: readonly [number, number, number]): Collider {
  const placed = { ...c, x: c.x + origin[0], z: c.z + origin[2] };
  if (c.height !== undefined) placed.height = c.height + origin[1];
  return placed;
}
