// The things to do on Meowshore Beach and in the places inside it: the shells and treasures, fishing, the boat, the shop, the doors.
// These check that the data fits the rules (every promise the map makes can be kept) and that a player can really get through it.
import { describe, expect, it } from "vitest";
import { RUN_SPEED_PX, WALK_SPEED_PX } from "../../cat/clips";
import { STEP_UP, isClear, supportHeight } from "../../player/colliders";
import { COLLECTION_ITEMS, FISHING_SPOTS, SHOPS, itemInfo } from "../../progress/items";
import { holds, pickLine } from "../../progress/dialogue";
import { newProgress, give } from "../../progress/progress";
import type { SimEnv } from "../../player/player-sim";
import { ROWBOAT, hullClear, nearMooring, stepBoat } from "../boat-motion";
import { boatPassable } from "../boat-water";
import { REGION_IDS, regionMap } from "./regions";
import { heightAt, surfaceAt } from "./terrain";

const beach = regionMap("meowshore-beach");
const UPP = 0.0155;
const walkParams = { walkSpeed: WALK_SPEED_PX * UPP, runSpeed: RUN_SPEED_PX * UPP, radius: 8 * UPP };

/** Everywhere the cat can walk to from the start of a region (a grid search that climbs only what a cat can climb). */
function reachable(id: string, step = 0.15) {
  const map = regionMap(id);
  const floorAt = (x: number, z: number) => heightAt(map.terrainGrid, x, z);
  const key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
  const startY = floorAt(map.spawn.x, map.spawn.z);
  const seen = new Map<string, number>([[key(map.spawn.x, map.spawn.z), startY]]);
  const queue: [number, number, number][] = [[map.spawn.x, map.spawn.z, startY]];
  while (queue.length) {
    const [x, z, y] = queue.pop() as [number, number, number];
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = x + dx;
      const nz = z + dz;
      const k = key(nx, nz);
      if (seen.has(k)) continue;
      const there = Math.max(floorAt(nx, nz), supportHeight({ x: nx, z: nz }, walkParams.radius, map.colliders, y));
      if (Math.abs(there - y) > STEP_UP || !isClear({ x: nx, z: nz }, walkParams.radius, map.colliders, map.walkBounds, there)) continue;
      seen.set(k, there);
      queue.push([nx, nz, there]);
    }
  }
  return { map, has: (x: number, z: number) => seen.has(key(x, z)), height: (x: number, z: number) => seen.get(key(x, z)) };
}

describe("the shells and treasures", () => {
  // The joined map repeats the beach's things, so it is counted once, as the beach.
  const all = REGION_IDS.filter((id) => id !== "pawsfield").flatMap((id) => regionMap(id).coast.collectibles.map((c) => ({ ...c, region: id })));

  it("has a way to pick up every one, an item that exists, and a different id each", () => {
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    for (const c of all) {
      expect(itemInfo(c.item), c.id).toBeDefined();
      const way = regionMap(c.region).interactables.find((i) => i.action?.kind === "collect" && i.action.id === c.id);
      expect(way, `${c.id} can be picked up`).toBeDefined();
      expect(Math.hypot(way!.x - c.position[0], way!.z - c.position[2]), c.id).toBeLessThan(0.5);
    }
  });

  it("hides all eight of the collection's shells and treasures somewhere in the world, none twice over", () => {
    const items = all.map((c) => c.item);
    for (const id of COLLECTION_ITEMS) expect(items.filter((i) => i === id), id).toHaveLength(1);
  });

  it("lets the cat walk to each one", () => {
    for (const id of ["meowshore-beach", "sea-cave"]) {
      const r = reachable(id);
      for (const c of r.map.coast.collectibles) {
        const way = r.map.interactables.find((i) => i.action?.kind === "collect" && i.action.id === c.id)!;
        expect(r.has(way.approach.x, way.approach.z), `${id}: ${c.id}`).toBe(true);
      }
    }
  });

  it("leaves enough lying about on the beach to pay for a fishing rod, so a player with nothing can start fishing", () => {
    const rod = SHOPS[0].sells.find((e) => e.item === "rod")!;
    const worth = beach.coast.collectibles.reduce((n, c) => n + (itemInfo(c.item)?.sell ?? 0) + (c.coins ?? 0), 0);
    expect(worth).toBeGreaterThanOrEqual(rod.price);
  });
});

describe("fishing", () => {
  const spots = beach.interactables.filter((i) => i.action?.kind === "fish");

  it("has places to fish from at both piers and on the rocks, each a real spot, with water to cast into", () => {
    expect(spots.length).toBeGreaterThanOrEqual(3);
    for (const s of spots) {
      const a = s.action as { kind: "fish"; spot: string; cast: { x: number; z: number } };
      expect(FISHING_SPOTS.some((f) => f.id === a.spot), s.id).toBe(true);
      expect(surfaceAt(beach.terrainGrid, a.cast.x, a.cast.z), `${s.id} casts into water`).toBe("water");
      // The cat sits down at the spot, facing the water.
      expect(s.settle, s.id).toBe(true);
    }
    expect(new Set(spots.map((s) => (s.action as { spot: string }).spot))).toEqual(new Set(["pier", "rocks"]));
  });

  it("lets the cat walk out to every place to fish", () => {
    const r = reachable("meowshore-beach");
    for (const s of spots) expect(r.has(s.approach.x, s.approach.z), s.id).toBe(true);
  });

  it("catches things that sell, and a rare one", () => {
    for (const spot of FISHING_SPOTS) {
      const kinds = spot.catches.map((c) => itemInfo(c.item)!);
      expect(kinds.some((k) => k.sell >= 15), `${spot.id} has a rare catch`).toBe(true);
      expect(kinds.some((k) => k.kind === "junk"), `${spot.id} sometimes brings up junk`).toBe(true);
      const total = spot.catches.reduce((n, c) => n + c.weight, 0);
      const rare = spot.catches.filter((c) => itemInfo(c.item)!.sell >= 15).reduce((n, c) => n + c.weight, 0);
      expect(rare / total).toBeLessThan(0.1);
    }
  });
});

describe("the boat", () => {
  const ride = beach.interactables.find((i) => i.action?.kind === "ride")!;
  const action = ride.action as { kind: "ride"; boat: string; bounds: { minX: number; maxX: number; minZ: number; maxZ: number } };
  // What the hull may float over: open water inside the bounds, clear of the piers, buoys and other boats (the same rule the game uses).
  const passable = boatPassable(beach, action.bounds, action.boat);
  const boat = beach.coast.boats.find((x) => x.id === action.boat)!;

  it("is a rowboat moored by the second pier, in water the hull can float in, and the cat can reach it from the pier", () => {
    expect(boat.kind).toBe("row");
    expect(hullClear(boat.position[0], boat.position[2], boat.rotationY, ROWBOAT.reach, passable)).toBe(true);
    expect(reachable("meowshore-beach").has(ride.approach.x, ride.approach.z)).toBe(true);
    // It is moored within tying-up distance of where the cat steps in.
    expect(nearMooring({ x: ride.approach.x, z: ride.approach.z }, { x: boat.position[0], z: boat.position[2] })).toBe(true);
  });

  it("opens the whole bay to the rower: the harbour, the front of the beach, the lighthouse and the open sea can all be reached by water", () => {
    const cell = 0.5;
    const key = (x: number, z: number) => `${Math.round(x / cell)},${Math.round(z / cell)}`;
    const seen = new Set<string>([key(boat.position[0], boat.position[2])]);
    const queue: [number, number][] = [[boat.position[0], boat.position[2]]];
    while (queue.length) {
      const [x, z] = queue.pop() as [number, number];
      for (const [dx, dz] of [[cell, 0], [-cell, 0], [0, cell], [0, -cell]]) {
        const nx = x + dx;
        const nz = z + dz;
        if (seen.has(key(nx, nz)) || !hullClear(nx, nz, 0, 0.5, passable)) continue;
        seen.add(key(nx, nz));
        queue.push([nx, nz]);
      }
    }
    for (const [name, x, z] of [["the harbour", 26.2, -11.5], ["the front of the beach", 0, -8], ["off the lighthouse headland", -14, -22], ["the open sea", 0, -30], ["the far side of the bay", 40, -12]] as const) expect(seen.has(key(x, z)), name).toBe(true);
    expect(seen.size).toBeGreaterThan(1500);
    // Land is not on the map of the sea: the beach, the headland and the pier decks are all outside it.
    for (const [name, x, z] of [["the beach", 0, 0], ["the headland", -30, -10], ["the first pier", 22, -15]] as const) expect(seen.has(key(x, z)), name).toBe(false);
  });

  it("can really be rowed there: a player steering toward the lighthouse arrives, never leaving the water, and can come back", () => {
    let s = { x: boat.position[0], z: boat.position[2], heading: boat.rotationY, speed: 0 };
    const legs: [number, number][] = [[31, -26], [-5, -27], [-14, -22], [-5, -27], [31, -26], [boat.position[0], boat.position[2]]];
    let seconds = 0;
    for (const [tx, tz] of legs) {
      for (let t = 0; t < 120 && Math.hypot(tx - s.x, tz - s.z) > 1.2; t += 1 / 30, seconds += 1 / 30) {
        const d = Math.hypot(tx - s.x, tz - s.z);
        s = stepBoat(s, { x: (tx - s.x) / d, z: (tz - s.z) / d }, 1 / 30, ROWBOAT, passable);
        expect(hullClear(s.x, s.z, s.heading, ROWBOAT.reach, passable), `afloat at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`).toBe(true);
      }
      expect(Math.hypot(tx - s.x, tz - s.z), `reached ${tx}, ${tz}`).toBeLessThanOrEqual(1.3);
    }
    // Round the bay and home within a few minutes of rowing.
    expect(seconds).toBeLessThan(180);
    expect(nearMooring(s, { x: boat.position[0], z: boat.position[2] })).toBe(true);
  });

  it("is won from Skipper: the key comes from three fish and nothing else, and the dialogue can be followed to the end", () => {
    const skipper = beach.interactables.find((i) => i.id === "talk-skipper")!.action as { kind: "talk"; dialogue: Parameters<typeof pickLine>[0] };
    let p = newProgress();
    expect(pickLine(skipper.dialogue, p)?.text).toContain("Bring me three fish");
    // Fish of any kind (junk is not fish) count.
    expect(holds(give(p, "old-boot", 3), { hasKind: { kind: "fish", count: 3 } })).toBe(false);
    p = give(give(p, "sardine", 2), "mackerel", 1);
    const line = pickLine(skipper.dialogue, p)!;
    expect(line.effect?.give).toEqual([{ item: "boat-key" }]);
    expect(line.effect?.takeKind).toEqual({ kind: "fish", count: 3 });
  });
});

describe("the doors and the places inside", () => {
  it("has the shop, the lighthouse and the sea cave, each entered from the beach and left the same way", () => {
    for (const [door, region] of [["enter-shop", "fishing-shop"], ["enter-lighthouse", "lighthouse-tower"], ["enter-cave", "sea-cave"]] as const) {
      const way = beach.interactables.find((i) => i.id === door)!;
      expect(way.travel?.map, door).toBe(region);
      const inside = regionMap(region);
      expect(inside.interactables.some((i) => i.travel?.map === "pawsfield"), `${region} has a way out`).toBe(true);
      expect(["indoor", "cave"], region).toContain(inside.mood);
      expect(inside.ambience.room, region).not.toBe("none");
    }
  });

  it("lets the cat out where the door is: the arrival points are on the beach, clear, and near the door", () => {
    for (const region of ["fishing-shop", "lighthouse-tower", "sea-cave"]) {
      const out = regionMap(region).interactables.find((i) => i.verb === "travel")!;
      const t = out.travel!;
      const there = Math.max(heightAt(beach.terrainGrid, t.x, t.z), supportHeight({ x: t.x, z: t.z }, walkParams.radius, beach.colliders, heightAt(beach.terrainGrid, t.x, t.z)));
      expect(isClear({ x: t.x, z: t.z }, walkParams.radius, beach.colliders, beach.walkBounds, there), `${region} arrives on clear ground`).toBe(true);
      const door = beach.interactables.find((i) => i.travel?.map === region)!;
      expect(Math.hypot(t.x - door.x, t.z - door.z), `${region} arrives by its door`).toBeLessThan(4.5);
    }
  });

  it("reaches every spot inside each place from where the cat comes in", () => {
    for (const region of ["fishing-shop", "lighthouse-tower", "sea-cave"]) {
      const r = reachable(region);
      const env: SimEnv = { unitsPerPx: UPP, motion: true, params: walkParams, colliders: r.map.colliders, bounds: r.map.walkBounds, interactables: r.map.interactables };
      expect(isClear(r.map.spawn, env.params.radius, r.map.colliders, r.map.walkBounds, heightAt(r.map.terrainGrid, r.map.spawn.x, r.map.spawn.z)), `${region} start`).toBe(true);
      for (const i of r.map.interactables) expect(r.has(i.approach.x, i.approach.z), `${region}: ${i.id}`).toBe(true);
    }
  });

  it("winds the lighthouse stair up to the lamp: every step a cat can climb, ending on a platform beside the great lens", () => {
    const r = reachable("lighthouse-tower", 0.1);
    const lens = r.map.interactables.find((i) => i.id === "tower-lens")!;
    expect(r.height(lens.approach.x, lens.approach.z) ?? 0).toBeGreaterThan(3.8);
    // It really is a stair of a few dozen steps: heights climb from 0 to about four units.
    const view = r.map.interactables.find((i) => i.id === "tower-view")!;
    expect(r.height(view.approach.x, view.approach.z) ?? 0).toBeGreaterThan(3.8);
    // And the spiral winds: the stair does not go straight up one side. Sampled round the tower, the floor climbs in steps of 0.17 at most.
    let steps = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      let prev = 0;
      for (let rad = 3.9; rad > 1.2; rad -= 0.05) {
        const h = heightAt(r.map.terrainGrid, Math.cos(a) * rad, Math.sin(a) * rad);
        if (Math.abs(h - prev) > 0.001) steps++;
        prev = h;
      }
    }
    expect(steps).toBeGreaterThan(40);
  });

  it("puts a shop counter, a shopkeeper behind it, and the shop's wares on offer", () => {
    const shop = regionMap("fishing-shop");
    const browse = shop.interactables.find((i) => i.action?.kind === "shop")!;
    expect((browse.action as { shop: string }).shop).toBe(SHOPS[0].id);
    expect(shop.coast.npcs.map((n) => n.id)).toEqual(["marlin"]);
    expect(shop.coast.decor.some((d) => d.kind === "counter")).toBe(true);
    // Marlin stands behind the counter, not in front of it (the cat comes in from the south).
    const counter = shop.coast.decor.find((d) => d.kind === "counter")!;
    expect(shop.coast.npcs[0].position[2]).toBeLessThan(counter.position[2]);
  });

  it("has a glowing cave with crystals, mushrooms, a pool and two hidden finds", () => {
    const cave = regionMap("sea-cave");
    const kinds = new Set<string>(cave.coast.decor.map((d) => d.kind));
    for (const k of ["crystal", "glowshroom"]) expect(kinds.has(k), k).toBe(true);
    expect(cave.coast.collectibles.map((c) => c.item).sort()).toEqual(["gold-button", "pearl"]);
    expect(cave.lamps.length).toBeGreaterThanOrEqual(4);
    expect(cave.glows.length).toBeGreaterThanOrEqual(2);
    let water = 0;
    for (let x = -10; x < 10; x += 0.5) for (let z = -8; z < 10; z += 0.5) if (surfaceAt(cave.terrainGrid, x, z) === "water") water++;
    expect(water).toBeGreaterThan(20);
  });
});
