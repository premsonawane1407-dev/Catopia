// The whole world on foot: every place can be walked to from the start, and walked back from, with nothing to press and no jump
// by menu. The ways between places are walked through (see player/walk-through.test.ts); this checks that they join up for real,
// on the real maps, with the real collisions and the real walk of the cat.
import { describe, expect, it } from "vitest";
import { RUN_SPEED_PX, WALK_SPEED_PX } from "../../cat/clips";
import { STEP_UP, isClear, supportHeight } from "../../player/colliders";
import type { Interactable } from "../../player/interactions";
import { WALK_IN_DISTANCE, createPlayer, stepPlayer, type SimEnv } from "../../player/player-sim";
import { REGION_IDS, START_REGION, regionMap } from "./regions";
import { heightAt } from "./terrain";

const UPP = 0.0155;
const DT = 1 / 60;
const RADIUS = 8 * UPP;
/** The places a player can be. (The village and the beach on their own are kept for /play?region=, but nothing leads to them.) */
const PLAYABLE = ["pawsfield", "fishing-shop", "lighthouse-tower", "sea-cave"] as const;
type Place = (typeof PLAYABLE)[number];

const exitsOf = (id: string): Interactable[] => regionMap(id).interactables.filter((i) => i.verb === "travel");
const floorAt = (id: string, x: number, z: number) => heightAt(regionMap(id).terrainGrid, x, z);

/** Where the cat can walk from a place's own start, by the same rules as its walk (a step up, a wall, the edge of the walkable area). */
const cache = new Map<string, (x: number, z: number) => boolean>();
function reachable(id: string): (x: number, z: number) => boolean {
  const known = cache.get(id);
  if (known) return known;
  const map = regionMap(id);
  // The same fineness as pawsfield.test.ts: a coarser grid misses the narrow gaps between trees that a cat can slip through.
  const step = 0.15;
  const floor = (x: number, z: number) => heightAt(map.terrainGrid, x, z);
  const key = (x: number, z: number) => (Math.round(x / step) + 20000) * 100000 + (Math.round(z / step) + 20000);
  const seen = new Set<number>([key(map.spawn.x, map.spawn.z)]);
  const queue: [number, number, number][] = [[map.spawn.x, map.spawn.z, floor(map.spawn.x, map.spawn.z)]];
  while (queue.length) {
    const [x, z, y] = queue.pop() as [number, number, number];
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = x + dx;
      const nz = z + dz;
      if (seen.has(key(nx, nz))) continue;
      const there = Math.max(floor(nx, nz), supportHeight({ x: nx, z: nz }, RADIUS, map.colliders, y));
      if (Math.abs(there - y) > STEP_UP || !isClear({ x: nx, z: nz }, RADIUS, map.colliders, map.walkBounds, there)) continue;
      seen.add(key(nx, nz));
      queue.push([nx, nz, there]);
    }
  }
  // A cell the walk visited, or one beside it (the walk's own steps are not on the key grid).
  const has = (x: number, z: number) => {
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) if (seen.has(key(x + dx * step, z + dz * step))) return true;
    return false;
  };
  cache.set(id, has);
  return has;
}

const envOf = (id: string): SimEnv => {
  const map = regionMap(id);
  return { unitsPerPx: UPP, motion: true, params: { walkSpeed: WALK_SPEED_PX * UPP, runSpeed: RUN_SPEED_PX * UPP, radius: RADIUS }, colliders: map.colliders, bounds: map.walkBounds, interactables: map.interactables };
};

/** Is a straight walk from one spot to another clear all the way (no wall, no step too high)? */
function straightClear(id: string, from: { x: number; z: number }, to: { x: number; z: number }): boolean {
  const map = regionMap(id);
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  let previous = floorAt(id, from.x, from.z);
  for (let d = 0; d <= length; d += 0.05) {
    const x = from.x + ((to.x - from.x) * d) / (length || 1);
    const z = from.z + ((to.z - from.z) * d) / (length || 1);
    const y = Math.max(floorAt(id, x, z), supportHeight({ x, z }, RADIUS, map.colliders, previous));
    if (Math.abs(y - previous) > STEP_UP || !isClear({ x, z }, RADIUS, map.colliders, map.walkBounds, y)) return false;
    previous = y;
  }
  return true;
}

describe("the ways between places", () => {
  it("has a visible, reachable destination signpost in every map", () => {
    for (const id of REGION_IDS) {
      const map = regionMap(id);
      expect(map.worldProps.signposts.length, `${id} has a signpost`).toBeGreaterThan(0);
      const destinations = map.interactables.filter((i) => i.id.startsWith("signpost-destination-"));
      expect(destinations.length, `${id} offers travel from a signpost`).toBeGreaterThan(0);
      expect(destinations.some((i) => reachable(id)(i.approach.x, i.approach.z)), `${id} signpost can be reached`).toBe(true);
    }
  });

  it("are all walked through, and lead to places in the world", () => {
    for (const id of PLAYABLE) {
      expect(exitsOf(id).length, id).toBeGreaterThan(0);
      for (const e of exitsOf(id)) {
        expect(e.travel?.walk, `${id}/${e.id}`).toBeGreaterThan(0);
        expect(PLAYABLE as readonly string[], `${id}/${e.id} leads to ${e.travel?.map}`).toContain(e.travel?.map);
      }
    }
  });

  it("join every place to the start and back: the world is one walk", () => {
    const edges = (from: string) => exitsOf(from).map((e) => e.travel!.map);
    const reach = (start: string, next: (from: string) => string[]) => {
      const seen = new Set<string>([start]);
      for (const place of seen) for (const to of next(place)) seen.add(to);
      return seen;
    };
    // Out from the start to every place...
    expect([...reach(START_REGION, edges)].sort()).toEqual([...PLAYABLE].sort());
    // ...and from every place back to the start.
    for (const id of PLAYABLE) expect(reach(id, edges).has(START_REGION), `${id} back to the start`).toBe(true);
  });

  it("land the cat on ground it can walk to from that place's own start", () => {
    for (const id of PLAYABLE) {
      for (const e of exitsOf(id)) {
        const to = e.travel!;
        const map = regionMap(to.map);
        expect(isClear({ x: to.x, z: to.z }, RADIUS, map.colliders, map.walkBounds, floorAt(to.map, to.x, to.z)), `${id}/${e.id} lands on clear ground`).toBe(true);
        expect(reachable(to.map)(to.x, to.z), `${id}/${e.id} lands somewhere the cat can walk from the start of ${to.map}`).toBe(true);
      }
    }
  });
});

describe("walking into a way", () => {
  for (const id of PLAYABLE) {
    for (const e of exitsOf(id)) {
      it(`takes the cat through ${id}/${e.id} when it walks straight at it from where the cat can stand`, () => {
        const walk = e.travel!.walk!;
        const has = reachable(id);
        // A spot a little outside the way's reach, on ground the cat can walk to, from which a straight walk at it is clear.
        let start: { x: number; z: number } | null = null;
        for (let r = walk + 0.5; r <= walk + 1.8 && !start; r += 0.1) {
          for (let a = 0; a < 24 && !start; a++) {
            const spot = { x: e.x + Math.cos((a / 24) * Math.PI * 2) * r, z: e.z + Math.sin((a / 24) * Math.PI * 2) * r };
            if (has(spot.x, spot.z) && isClear(spot, RADIUS, regionMap(id).colliders, regionMap(id).walkBounds, floorAt(id, spot.x, spot.z)) && straightClear(id, spot, { x: e.x, z: e.z })) start = spot;
          }
        }
        expect(start, `a clear walk at ${e.id}`).not.toBeNull();
        const env = envOf(id);
        const s = createPlayer(start!.x, start!.z, 0, floorAt(id, start!.x, start!.z), env.interactables);
        expect(s.disarmed.has(e.id), "the cat starts outside the way").toBe(false);
        const length = Math.hypot(e.x - start!.x, e.z - start!.z);
        const push = { x: (e.x - start!.x) / length, z: (e.z - start!.z) / length };
        let taken = false;
        for (let t = 0; t < 8 && !taken; t += DT) {
          stepPlayer(s, { dt: DT, move: { ...push, gait: "walk" }, target: null, interact: false }, env);
          taken = s.travel !== null;
        }
        expect(taken, `${e.id} was taken`).toBe(true);
        expect(s.travel, `${e.id} leads where it says`).toEqual(e.travel);
      });
    }
  }
});

describe("arriving", () => {
  for (const id of PLAYABLE) {
    for (const e of exitsOf(id)) {
      it(`through ${id}/${e.id} does not send the cat straight back, even while it walks on into the place`, () => {
        const to = e.travel!;
        const env = envOf(to.map);
        const s = createPlayer(to.x, to.z, to.direction, floorAt(to.map, to.x, to.z), env.interactables, to.walk !== undefined ? WALK_IN_DISTANCE : 0);
        for (let t = 0; t < 6; t += DT) {
          stepPlayer(s, { dt: DT, move: null, target: null, interact: false }, env);
          expect(s.travel, `${id}/${e.id} sent the cat back at ${t.toFixed(2)} s`).toBeNull();
        }
      });
    }
  }
});

describe("the street", () => {
  it("does not take the cat into the shop when it only walks past the door", () => {
    const env = envOf("pawsfield");
    const s = createPlayer(6.5, 13.8, 2, floorAt("pawsfield", 6.5, 13.8), env.interactables);
    for (let t = 0; t < 7; t += DT) {
      stepPlayer(s, { dt: DT, move: { x: 1, z: 0, gait: "walk" }, target: null, interact: false }, env);
      expect(s.travel, `taken at x=${s.motion.x.toFixed(2)}`).toBeNull();
    }
    // ...and it really did walk past the door (the shop's is at x 9.5).
    expect(s.motion.x).toBeGreaterThan(10.5);
  });
});

describe("the Forgotten Castle, walked into", () => {
  const place: Place = "pawsfield";
  const has = reachable("pawsfield");

  it("is walkable from the village's start up the castle track, across the forecourt, up its stair and in through the great doors, with no way to press and no place to be taken to", () => {
    for (const [x, z] of [[79.4, -24], [79.4, -27.5], [79.4, -29], [79.4, -31], [79.4, -33.6], [79.4, -38]]) expect(has(x, z), `the way in at ${x},${z}`).toBe(true);
    // the floor inside is the landing's: the cat steps in without climbing
    expect(floorAt(place, 79.4, -31)).toBeCloseTo(floorAt(place, 79.4, -38), 6);
  });

  it("reaches the whole hall, up the dais steps to the throne, and every chamber, and the hidden vault behind the storeroom's tapestry", () => {
    const spots: [string, number, number][] = [
      ["the nave", 79.4, -47],
      ["the foot of the dais", 79.4, -58.8],
      ["the top of the dais steps, in front of the throne", 79.4, -61.6],
      ["the west aisle, by a window", 72.8, -47],
      ["the east aisle, by a window", 86, -52],
      ["the library", 66.6, -40],
      ["the relic gallery", 92.2, -40],
      ["the storeroom", 66.6, -60],
      ["the chapel", 92.2, -58],
      ["the hidden vault", 66.5, -65],
    ];
    for (const [what, x, z] of spots) expect(has(x, z), what).toBe(true);
  });

  it("keeps the cat out of what is solid: the walls, the wings' masonry, the jungle behind the castle", () => {
    for (const [what, x, z] of [["inside the west wall", 70.1, -45], ["inside the east wall of the hall", 88.2, -52.3], ["behind the back wall", 79.4, -69.5], ["the jungle beside the castle", 60, -50], ["the throne itself", 79.4, -63.5]] as const) expect(has(x, z), what).toBe(false);
  });

  it("rises the dais in treads the cat walks up without jumping", () => {
    let last = floorAt(place, 79.4, -58);
    for (let z = -58; z >= -64; z -= 0.1) {
      const h = floorAt(place, 79.4, z);
      expect(h - last, `the step at z ${z.toFixed(1)}`).toBeLessThanOrEqual(0.2);
      last = h;
    }
    expect(last).toBeGreaterThan(floorAt(place, 79.4, -57) + 0.9);
  });
});
