// The village and the beach joined into one world: one coordinate space, a road between them, nothing to press and no fade.
import { describe, expect, it } from "vitest";
import { chaseAt, type ChaseZone } from "../../player/chase-camera";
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
    // (and the castle's: the great doors to look at, the knights, the throne, the kitten, the four chambers, the vault, the library cat and the royal collar)
    const castle = ["look-castle-doors", "look-knights", "look-throne", "wake-kitten", "awaken-throne", "look-throne-empty", "look-library", "look-relics", "look-storeroom", "look-chapel", "look-vault", "talk-biscuit", "collect-vault-collar"];
    expect(castle.every((id) => world.interactables.some((i) => i.id === id))).toBe(true);
    expect(world.interactables.length).toBe(beach.interactables.length - 1 + village.interactables.length - 1 + castle.length);
    expect(world.coast.docks).toHaveLength(beach.coast.docks.length);
    expect(world.coast.boats).toHaveLength(beach.coast.boats.length);
    // (the beach's characters and finds, and the castle's: the library cat Biscuit and the royal collar in the hidden vault)
    expect(world.coast.npcs).toHaveLength(beach.coast.npcs.length + 1);
    expect(world.coast.collectibles).toHaveLength(beach.coast.collectibles.length + 1);
    // the trees on the road are cleared and the country is planted, so the count is near the sum, not exactly it
    const trees = beach.worldProps.trees.length + village.worldProps.trees.length;
    // (the jungle round the castle, behind and beside it, is new: it is counted on its own)
    const jungle = world.worldProps.trees.filter((p) => p.position[0] > 49 && p.position[2] < -21.4);
    const country = world.worldProps.trees.length - jungle.length;
    expect(country).toBeGreaterThan(trees * 0.85);
    expect(country).toBeLessThan(trees * 1.15);
    expect(jungle.length).toBeGreaterThan(200);
    // (the castle's own light is its torches, braziers and windows, not a lamp)
    expect(world.lamps.length).toBe(beach.lamps.length + village.lamps.length);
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
    // The ways that remain lead into the shop, the lighthouse and the cave (the castle's great doors are walked through, not taken: they lead nowhere else).
    expect(world.interactables.filter((w) => w.verb === "travel").map((w) => w.travel?.map).sort()).toEqual(["fishing-shop", "lighthouse-tower", "sea-cave"]);
  });

  it("can be walked from the village's start across the road to the beach, and to every door, pier and place on it", () => {
    const has = reach();
    const places: [string, number, number][] = [["the village fountain", 79 + 1.2, -6 + 3.7], ["the village's gate", 1 + DX, 18.6 + DZ], ["the road", 60, 16.5], ["the beach lane", 40.2, 13.4], ["the shop door", 9.5, 12.6], ["the pier's end", 22, -20.6], ["the lighthouse door", -29, -17.5], ["the cave", -34.2, 14.9]];
    for (const [name, x, z] of places) expect(has(x, z), name).toBe(true);
    for (const i of world.interactables) expect(has(i.approach?.x ?? i.x, i.approach?.z ?? i.z), i.id).toBe(true);
  });

  it("shows the castle from behind the cat everywhere inside it, blending in only through the great doors", () => {
    const zones = world.camera.chase ?? [];
    expect(zones.map((z) => z.id)).toEqual(["castle-inside"]);
    const weight = (x: number, z: number) => chaseAt(zones as ChaseZone[], x, z).weight;
    const doors = world.interactables.find((i) => i.id === "look-castle-doors")!;
    // the forecourt and the steps are the diorama's: the third-person view has not begun
    expect(weight(doors.approach?.x ?? doors.x, doors.approach?.z ?? doors.z)).toBe(0);
    expect(weight(79.4, -23)).toBe(0);
    // walking in through the middle of the doors it comes in smoothly and never goes back: no jump bigger than a few per cent between two spots a tenth of a unit apart
    let last = 0;
    let steepest = 0;
    for (let z = -29; z > -42; z -= 0.1) {
      const w = weight(79.4, z);
      expect(w, `z ${z.toFixed(1)}`).toBeGreaterThanOrEqual(last - 1e-9);
      steepest = Math.max(steepest, w - last);
      last = w;
    }
    expect(last).toBe(1);
    expect(steepest).toBeLessThan(0.05);
    // every spot the cat can stand on more than a few units inside the doors, the far ends of the library, the relic gallery, the chapel, the storeroom, the vault and
    // the throne hall too, has the whole view (the doorway and the rooms' ends nearest the doors the most of it that the blend has reached); nothing in the castle
    // is left half in the diorama's
    const has = reach(0.3);
    let spots = 0;
    for (let x = 62.4; x < 96.4; x += 0.3) {
      for (let z = -66.5; z < -32; z += 0.3) {
        if (!has(x, z)) continue;
        spots++;
        const w = weight(x, z);
        expect(w, `${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThanOrEqual(z <= -34.8 ? 0.999 : 0.25);
      }
    }
    expect(spots).toBeGreaterThan(1000);
    // and the places the castle's own interactions are at
    for (const id of ["look-knights", "look-throne", "wake-kitten", "awaken-throne", "look-throne-empty", "look-library", "look-relics", "look-storeroom", "look-chapel", "look-vault", "talk-biscuit", "collect-vault-collar"]) {
      const i = world.interactables.find((w) => w.id === id)!;
      expect(weight(i.approach?.x ?? i.x, i.approach?.z ?? i.z), id).toBeGreaterThanOrEqual(0.8);
    }
  });

  it("offers the awakening until the act is played, then the empty throne instead", async () => {
    const { holds } = await import("../../progress/dialogue");
    const { newProgress, setFlag } = await import("../../progress/progress");
    const offered = (flags: string[]) => {
      const p = flags.reduce(setFlag, newProgress());
      return world.interactables.filter((i) => holds(p, i.when)).map((i) => i.id);
    };
    const fresh = offered([]);
    expect(fresh).toContain("awaken-throne");
    expect(fresh).toContain("look-throne");
    expect(fresh).toContain("wake-kitten");
    expect(fresh).not.toContain("look-throne-empty");
    const done = offered(["act1-rebirth-complete"]);
    expect(done).not.toContain("awaken-throne");
    expect(done).not.toContain("look-throne");
    expect(done).not.toContain("wake-kitten");
    expect(done).toContain("look-throne-empty");
    // the awakening starts the act the shell knows how to host, and the shell sets the flag that ends the offer
    const awaken = world.interactables.find((i) => i.id === "awaken-throne")!;
    expect(awaken.action).toEqual({ kind: "encounter", id: "act1-rebirth" });
  });

  it("lays the road over land, with grass and earth between the lane and the village, never in the water", () => {
    for (const [x, z] of [[47, 12.8], [55, 14.8], [64, 18.4], [74, 19.6]] as const) {
      expect(surfaceAt(world.terrainGrid, x, z), `${x},${z}`).not.toBe("water");
      expect(heightAt(world.terrainGrid, x, z), `${x},${z}`).toBe(0);
    }
    expect(surfaceAt(world.terrainGrid, 64, 18.4)).toBe("dirt");
  });
});
