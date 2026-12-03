// The village and the beach joined into one world: one coordinate space, a road between them, nothing to press and no fade.
import { describe, expect, it } from "vitest";
import { STEP_UP, isClear, supportHeight } from "../../player/colliders";
import { regionMap } from "./regions";
import { heightAt, surfaceAt } from "./terrain";

const world = regionMap("pawsfield");
const village = regionMap("market-street");
const beach = regionMap("meowshore-beach");
const DX = 79;
const DZ = -6;
const RADIUS = 8 * 0.0155;

function reach(step = 0.15) {
  const floorAt = (x: number, z: number) => heightAt(world.terrainGrid, x, z);
  const key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
  const seen = new Set<string>([key(world.spawn.x, world.spawn.z)]);
  const queue: [number, number, number][] = [[world.spawn.x, world.spawn.z, floorAt(world.spawn.x, world.spawn.z)]];
  while (queue.length) {
    const [x, z, y] = queue.pop() as [number, number, number];
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = x + dx;
      const nz = z + dz;
      if (seen.has(key(nx, nz))) continue;
      const there = Math.max(floorAt(nx, nz), supportHeight({ x: nx, z: nz }, RADIUS, world.colliders, y));
      if (Math.abs(there - y) > STEP_UP || !isClear({ x: nx, z: nz }, RADIUS, world.colliders, world.walkBounds, there)) continue;
      seen.add(key(nx, nz));
      queue.push([nx, nz, there]);
    }
  }
  return (x: number, z: number) => seen.has(key(x, z));
}

describe("the joined world", () => {
  it("is one map that opens in the village, with the beach to the west in the beach's own coordinates", () => {
    expect(world.id).toBe("pawsfield");
    expect(world.spawn.x).toBeCloseTo(village.spawn.x + DX, 6);
    expect(world.spawn.z).toBeCloseTo(village.spawn.z + DZ, 6);
    expect(world.mood).toBe("outdoor");
    expect(world.walkBounds.minX).toBeLessThan(beach.walkBounds.minX + 0.01);
    expect(world.walkBounds.maxX).toBeGreaterThan(village.walkBounds.maxX + DX - 0.01);
  });

  it("has everything from both: every house, piece, lamp, interaction, tree, pier, boat and cat, with the village moved and the beach where it was", () => {
    expect(world.interactables.length).toBe(beach.interactables.length - 1 + village.interactables.length - 1);
    expect(world.coast.docks).toHaveLength(beach.coast.docks.length);
    expect(world.coast.boats).toHaveLength(beach.coast.boats.length);
    expect(world.coast.npcs).toHaveLength(beach.coast.npcs.length);
    expect(world.coast.collectibles).toHaveLength(beach.coast.collectibles.length);
    // the trees on the road are cleared and the country is planted, so the count is near the sum, not exactly it
    const trees = beach.worldProps.trees.length + village.worldProps.trees.length;
    expect(world.worldProps.trees.length).toBeGreaterThan(trees * 0.85);
    expect(world.worldProps.trees.length).toBeLessThan(trees * 1.15);
    // (and the lamp that marks the end of the castle road)
    expect(world.lamps.length).toBe(beach.lamps.length + village.lamps.length + 1);
    const fountain = village.interactables.find((i) => i.id === "fountain")!;
    const moved = world.interactables.find((i) => i.id === "fountain")!;
    expect(moved.x).toBeCloseTo(fountain.x + DX, 6);
    expect(moved.z).toBeCloseTo(fountain.z + DZ, 6);
    const shop = beach.interactables.find((i) => i.id === "enter-shop")!;
    const same = world.interactables.find((i) => i.id === "enter-shop")!;
    expect([same.x, same.z]).toEqual([shop.x, shop.z]);
  });

  it("has no way between the village and the beach that has to be pressed: it is one road", () => {
    for (const i of world.interactables.filter((w) => w.verb === "travel")) {
      expect(["market-street", "meowshore-beach"], i.id).not.toContain(i.travel?.map);
    }
    // The ways that remain lead into the shop, the lighthouse and the cave, and out to Gloomwhisk.
    expect(world.interactables.filter((w) => w.verb === "travel").map((w) => w.travel?.map).sort()).toEqual(["fishing-shop", "gloomwhisk-castle", "lighthouse-tower", "sea-cave"]);
  });

  it("can be walked from the village's start across the road to the beach, and to every door, pier and place on it", () => {
    const has = reach();
    const places: [string, number, number][] = [["the village fountain", 79 + 1.2, -6 + 3.7], ["the village's gate", 1 + DX, 18.6 + DZ], ["the road", 60, 16.5], ["the beach lane", 40.2, 13.4], ["the shop door", 9.5, 12.6], ["the pier's end", 22, -20.6], ["the lighthouse door", -29, -17.5], ["the cave", -34.2, 14.9]];
    for (const [name, x, z] of places) expect(has(x, z), name).toBe(true);
    for (const i of world.interactables) expect(has(i.approach?.x ?? i.x, i.approach?.z ?? i.z), i.id).toBe(true);
  });

  it("lays the road over land, with grass and earth between the lane and the village, never in the water", () => {
    for (const [x, z] of [[47, 12.8], [55, 14.8], [64, 18.4], [74, 19.6]] as const) {
      expect(surfaceAt(world.terrainGrid, x, z), `${x},${z}`).not.toBe("water");
      expect(heightAt(world.terrainGrid, x, z), `${x},${z}`).toBe(0);
    }
    expect(surfaceAt(world.terrainGrid, 64, 18.4)).toBe("dirt");
  });
});
