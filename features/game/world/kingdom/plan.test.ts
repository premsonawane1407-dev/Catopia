import { describe, expect, it } from "vitest";
import { isClear, type Bounds, type Collider } from "../../player/colliders";
import { chamberLayouts } from "./chamber-layout";
import { hallLayout } from "./layout";
import { BACK, CHAMBERS, CHAMBER_DOOR, DOOR, FRONT, HALL, NAVE_OUTER, ROOM_WALL, VAULT, WALL, WING_OUTER, placeCollider, planColliders } from "./plan";

const open: Bounds = { minX: -1e6, maxX: 1e6, minZ: -1e6, maxZ: 1e6 };
/** The cat's collision radius (8 sprite pixels). */
const CAT = 8 * 0.0155;
const walls = planColliders();
const clear = (x: number, z: number, colliders: readonly Collider[] = walls, y = 0) => isClear({ x, z }, CAT, colliders, open, y);
/** Whether a cat can walk the straight line between two spots without touching anything. */
const walkable = (a: [number, number], b: [number, number], colliders: readonly Collider[] = walls, y = 0) => {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
  for (let i = 0; i <= n; i++) if (!clear(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, colliders, y)) return false;
  return true;
};

describe("the castle's walls", () => {
  it("reach round the whole castle: the facade in front, the back wall behind and each wing's outer wall", () => {
    const left = Math.min(...walls.map((c) => (c.kind === "box" ? c.x - c.hx : c.x - c.r)));
    const right = Math.max(...walls.map((c) => (c.kind === "box" ? c.x + c.hx : c.x + c.r)));
    const south = Math.max(...walls.map((c) => (c.kind === "box" ? c.z + c.hz : c.z + c.r)));
    const north = Math.min(...walls.map((c) => (c.kind === "box" ? c.z - c.hz : c.z - c.r)));
    expect(left).toBeCloseTo(-WING_OUTER, 6);
    expect(right).toBeCloseTo(WING_OUTER, 6);
    expect(south).toBeCloseTo(FRONT, 6);
    expect(north).toBeCloseTo(BACK, 6);
  });

  it("leave the great doors open to walk straight in, and wall the front off everywhere else", () => {
    expect(walkable([0, FRONT + 1], [0, HALL.south - 3])).toBe(true);
    // either side of the door, in the thickness of the facade
    const inWall = FRONT - WALL / 2;
    expect(clear(DOOR.width / 2 - 0.3, inWall)).toBe(true);
    expect(clear(DOOR.width / 2 + 0.3, inWall)).toBe(false);
    expect(clear(-(DOOR.width / 2 + 0.3), inWall)).toBe(false);
    expect(clear(HALL.halfWidth - 1, inWall)).toBe(false);
  });

  it("have a door to each chamber that can be walked through, and wall either side of it", () => {
    for (const c of CHAMBERS) {
      const wallX = c.side * (HALL.halfWidth + WALL / 2);
      const middle = c.side * ((c.x0 + c.x1) / 2);
      expect(walkable([c.side * (HALL.halfWidth - 1), c.doorZ], [middle, c.doorZ]), `${c.id}'s door`).toBe(true);
      for (const dz of [-(CHAMBER_DOOR.width / 2 + 0.4), CHAMBER_DOOR.width / 2 + 0.4]) expect(clear(wallX, c.doorZ + dz), `${c.id}'s wall`).toBe(false);
    }
  });

  it("keep each chamber closed to the rest of the wing: a cat inside it cannot walk out except by its door", () => {
    for (const c of CHAMBERS) {
      const middle: [number, number] = [c.side * ((c.x0 + c.x1) / 2), (c.zN + c.zS) / 2];
      // out through the outer wall, and through each end wall (the storeroom's north end has the tapestry door, tried below)
      const outer: [number, number] = [c.side * (WING_OUTER + 1), middle[1]];
      expect(walkable(middle, outer), `${c.id} outer wall`).toBe(false);
      if (c.id !== "storeroom") expect(walkable(middle, [middle[0], c.zN - ROOM_WALL - 0.5]), `${c.id} north wall`).toBe(false);
      expect(walkable(middle, [middle[0], c.zS + ROOM_WALL + 0.5]), `${c.id} south wall`).toBe(false);
    }
  });

  it("hide the vault behind the storeroom's tapestry: one narrow way in, and no other", () => {
    const store = CHAMBERS.find((c) => c.id === "storeroom")!;
    const inside: [number, number] = [VAULT.doorX, (VAULT.zN + VAULT.zS) / 2];
    const storeFloor: [number, number] = [VAULT.doorX, store.zN + 1];
    expect(walkable(storeFloor, inside)).toBe(true);
    const wallZ = (VAULT.zS + store.zN) / 2;
    for (const dx of [-(VAULT.doorWidth / 2 + 0.4), VAULT.doorWidth / 2 + 0.4]) expect(clear(VAULT.doorX + dx, wallZ)).toBe(false);
    // the vault is round the back of the hall's west wing, not open to the nave or to the outside
    expect(walkable(inside, [0, inside[1]])).toBe(false);
    expect(walkable(inside, [-(WING_OUTER + 1), inside[1]])).toBe(false);
    expect(VAULT.zN).toBeGreaterThan(BACK);
    expect(VAULT.zS).toBeLessThan(store.zN);
  });
});

describe("the chambers' plan", () => {
  it("fits them inside the castle, each with its door between its own ends, and with solid wall between the rooms of a wing", () => {
    for (const c of CHAMBERS) {
      expect(c.x0).toBeGreaterThanOrEqual(NAVE_OUTER);
      expect(c.x1).toBeLessThan(WING_OUTER);
      expect(c.zN).toBeLessThan(c.doorZ);
      expect(c.doorZ).toBeLessThan(c.zS);
      expect(c.zN - ROOM_WALL).toBeGreaterThan(BACK);
      expect(c.zS + ROOM_WALL).toBeLessThan(FRONT);
      // the door and its moulding stay within the room's own length
      expect(c.doorZ - CHAMBER_DOOR.width / 2).toBeGreaterThan(c.zN);
      expect(c.doorZ + CHAMBER_DOOR.width / 2).toBeLessThan(c.zS);
    }
    for (const side of [-1, 1] as const) {
      const rooms = CHAMBERS.filter((c) => c.side === side).sort((a, b) => a.zN - b.zN);
      for (let i = 1; i < rooms.length; i++) expect(rooms[i].zN - rooms[i - 1].zS).toBeGreaterThan(2 * ROOM_WALL);
    }
  });

  it("puts the library and the relic gallery at the doors' end, the storeroom and the chapel at the throne's", () => {
    const by = (id: string) => CHAMBERS.find((c) => c.id === id)!;
    expect(by("library").side).toBe(-1);
    expect(by("relics").side).toBe(1);
    expect(by("storeroom").side).toBe(-1);
    expect(by("chapel").side).toBe(1);
    expect(by("library").doorZ).toBeGreaterThan(0);
    expect(by("relics").doorZ).toBeGreaterThan(0);
    expect(by("storeroom").doorZ).toBeLessThan(-8);
    expect(by("chapel").doorZ).toBeLessThan(-8);
  });

  it("keeps every solid piece of furniture inside its own room (nothing pokes through a wall)", () => {
    for (const room of chamberLayouts(7)) {
      const xs = [room.side * room.x0, room.side * room.x1];
      const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
      expect(room.colliders.length, room.id).toBeGreaterThan(0);
      for (const c of room.colliders) {
        const hx = c.kind === "box" ? c.hx : c.r;
        const hz = c.kind === "box" ? c.hz : c.r;
        expect(c.x - hx, `${c.id} west`).toBeGreaterThanOrEqual(minX - 0.02);
        expect(c.x + hx, `${c.id} east`).toBeLessThanOrEqual(maxX + 0.02);
        expect(c.z - hz, `${c.id} north`).toBeGreaterThanOrEqual(room.zN - 0.02);
        expect(c.z + hz, `${c.id} south`).toBeLessThanOrEqual(room.zS + 0.02);
      }
    }
  });
});

/** How far two solid shapes run into each other on the floor plan (0 when they touch or stand apart). */
function overlapDepth(a: Collider, b: Collider): number {
  if (a.kind === "circle" && b.kind === "circle") return Math.max(0, a.r + b.r - Math.hypot(a.x - b.x, a.z - b.z));
  if (a.kind === "box" && b.kind === "box") {
    const x = Math.min(a.x + a.hx, b.x + b.hx) - Math.max(a.x - a.hx, b.x - b.hx);
    const z = Math.min(a.z + a.hz, b.z + b.hz) - Math.max(a.z - a.hz, b.z - b.hz);
    return x > 0 && z > 0 ? Math.min(x, z) : 0;
  }
  const box = (a.kind === "box" ? a : b) as Extract<Collider, { kind: "box" }>;
  const circle = (a.kind === "circle" ? a : b) as Extract<Collider, { kind: "circle" }>;
  const nearX = Math.max(box.x - box.hx, Math.min(circle.x, box.x + box.hx));
  const nearZ = Math.max(box.z - box.hz, Math.min(circle.z, box.z + box.hz));
  return Math.max(0, circle.r - Math.hypot(circle.x - nearX, circle.z - nearZ));
}

describe("the furnished chambers", () => {
  const rooms = chamberLayouts(7);

  it("stand no piece of furniture on another (a suit of armour once stood inside a relic case): at most a hair's breadth between neighbours", () => {
    for (const room of rooms) {
      // (a chair is pushed in under its table, a stool beside it: those are meant to meet)
      const solid = room.colliders.filter((c) => !/-(chair|stool)-/.test(c.id));
      for (let i = 0; i < solid.length; i++) {
        for (let j = i + 1; j < solid.length; j++) expect(overlapDepth(solid[i], solid[j]), `${solid[i].id} and ${solid[j].id}`).toBeLessThanOrEqual(0.12);
      }
    }
  });

  it("has a case for each of the five relics, in the relic gallery only, each on a plinth of its own", () => {
    const gallery = rooms.find((r) => r.kind === "relics")!;
    expect(Object.keys(gallery.relics)).toHaveLength(5);
    expect(new Set(Object.values(gallery.relics)).size).toBe(5);
    for (const id of Object.keys(gallery.relics)) expect(gallery.props.find((p) => p.id === id)?.kind, id).toBe("plinth");
    for (const room of rooms.filter((r) => r.kind !== "relics")) expect(Object.keys(room.relics), room.id).toHaveLength(0);
  });

  it("makes a floor-standing candle stand solid (the cat cannot walk through it), and nothing else that burns", () => {
    for (const room of rooms) {
      const stands = room.fires.filter((f) => f.kind === "candle" && f.position[1] === 0);
      for (const f of stands) expect(room.colliders.some((c) => c.id === f.id && c.kind === "circle"), f.id).toBe(true);
      for (const f of room.fires.filter((q) => !stands.includes(q))) expect(room.colliders.some((c) => c.id === f.id), f.id).toBe(false);
    }
  });
});

describe("placing the plan in the world", () => {
  it("moves a collider by the hall's origin and lifts its height by the floor it stands on, leaving the original alone", () => {
    const table: Collider = { kind: "box", id: "table", x: 1, z: 2, hx: 0.5, hz: 1.4, height: 0.9 };
    const placed = placeCollider(table, [10, 1, -20]);
    expect(placed).toMatchObject({ kind: "box", id: "table", x: 11, z: -18, hx: 0.5, hz: 1.4 });
    expect(placed.height).toBeCloseTo(1.9, 9);
    expect(table).toEqual({ kind: "box", id: "table", x: 1, z: 2, hx: 0.5, hz: 1.4, height: 0.9 });
    const urn = placeCollider({ kind: "circle", id: "urn", x: -3, z: 4, r: 0.4, height: 1.2 }, [0, 0.25, 0]);
    expect(urn.height).toBeCloseTo(1.45, 9);
    // something with no height (a wall of unlimited height) stays that way
    expect("height" in placeCollider({ kind: "circle", id: "post", x: 0, z: 0, r: 1 }, [5, 1, 5])).toBe(false);
  });

  it("makes the walls tall enough to be walls, and the furniture solid to a cat standing on the raised floor", () => {
    const floor = 1;
    const hall = hallLayout(7, [0, floor, 0]);
    for (const c of hall.colliders.filter((q) => q.id.startsWith("hall-wall-") || q.id === "front-w")) expect(c.height ?? Infinity, c.id).toBeGreaterThan(floor + 5);
    // the library's reading table, its chairs, a barrel, a crate, a pew: all lower than a step above the floor in the plan's own numbers, so they would be walked through
    for (const prefix of ["library-table", "library-chair", "storeroom-barrel", "storeroom-crate", "chapel-pew"]) {
      const c = hall.colliders.find((q) => q.id.startsWith(prefix));
      expect(c, prefix).toBeDefined();
      const body = c as Collider;
      expect(body.height, prefix).toBeGreaterThan(floor + 0.5);
      // a cat on the floor is stopped by it; one standing on its top is not
      expect(clear(body.x, body.z, hall.colliders, floor), `${prefix} at floor`).toBe(false);
      expect(clear(body.x, body.z, hall.colliders, body.height as number), `${prefix} from above`).toBe(true);
    }
  });
});
