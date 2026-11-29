import { describe, expect, it } from "vitest";
import { STEP_UP, isClear, supportHeight } from "../player/colliders";
import { regionMap } from "../world/map/regions";
import { heightAt, surfaceAt } from "../world/map/terrain";
import { FAR_TREES_KEPT, GROUND_COARSENESS, NEAR_MARGIN, coarsenessFor, thinCreatures, thinTrees } from "./scene-detail";
import { TIERS, TIER_ORDER } from "./tiers";

const beach = regionMap("meowshore-beach");

describe("thinning the scenery by quality tier", () => {
  it("draws everything at Full and never more at a cheaper tier, in steps", () => {
    const all = beach.worldProps.trees;
    const counts = TIER_ORDER.map((t) => thinTrees(all, beach.walkBounds, t).length);
    expect(counts[0]).toBe(all.length);
    expect(counts[1]).toBeLessThan(counts[0]);
    expect(counts[2]).toBeLessThan(counts[1]);
    // Even at Minimal, a good part of the woodland is there.
    expect(counts[2]).toBeGreaterThan(all.length * 0.4);
  });

  it("never thins a tree the cat can reach or that frames the view: they are the same at every tier (their colliders stay in the map)", () => {
    const w = beach.walkBounds;
    const near = beach.worldProps.trees.filter((t) => t.position[0] > w.minX - NEAR_MARGIN && t.position[0] < w.maxX + NEAR_MARGIN && t.position[2] > w.minZ - NEAR_MARGIN && t.position[2] < w.maxZ + NEAR_MARGIN);
    expect(near.length).toBeGreaterThan(30);
    for (const tier of TIER_ORDER) {
      const kept = new Set(thinTrees(beach.worldProps.trees, w, tier));
      for (const t of near) expect(kept.has(t), `${tier}: tree at ${t.position}`).toBe(true);
    }
  });

  it("thins the far woodland evenly, and the same way every time", () => {
    const a = thinTrees(beach.worldProps.trees, beach.walkBounds, "minimal");
    const b = thinTrees(beach.worldProps.trees, beach.walkBounds, "minimal");
    expect(a).toEqual(b);
    const [kept, of] = FAR_TREES_KEPT.minimal;
    const w = beach.walkBounds;
    const far = beach.worldProps.trees.filter((t) => !(t.position[0] > w.minX - NEAR_MARGIN && t.position[0] < w.maxX + NEAR_MARGIN && t.position[2] > w.minZ - NEAR_MARGIN && t.position[2] < w.maxZ + NEAR_MARGIN));
    const keptFar = a.filter((t) => far.includes(t));
    expect(keptFar.length).toBeCloseTo(far.length * (kept / of), -1);
  });

  it("makes the animals' flocks smaller at the cheaper tiers, never empty, and leaves Full alone", () => {
    const full = thinCreatures(beach.coast.creatures, TIERS.full);
    expect(full).toEqual(beach.coast.creatures);
    const light = thinCreatures(beach.coast.creatures, TIERS.light);
    const minimal = thinCreatures(beach.coast.creatures, TIERS.minimal);
    const total = (list: typeof full) => list.reduce((n, c) => n + c.count, 0);
    expect(total(light)).toBeLessThanOrEqual(total(full));
    expect(total(minimal)).toBeLessThan(total(full));
    for (const c of minimal) expect(c.count).toBeGreaterThanOrEqual(1);
    expect(minimal).toHaveLength(full.length);
  });

  it("asks for a coarser ground from the cheaper tiers: a quarter of the squares at Minimal", () => {
    expect(coarsenessFor("full")).toBe(1);
    expect(GROUND_COARSENESS.light).toBeGreaterThan(1);
    expect(GROUND_COARSENESS.minimal).toBeGreaterThan(GROUND_COARSENESS.light);
  });
});

describe("a map on a coarse ground (what a phone builds)", () => {
  const rough = regionMap("meowshore-beach", 2);

  it("is the same place with far fewer squares, built once and kept", () => {
    expect(rough.terrainGrid.cell).toBeCloseTo(beach.terrainGrid.cell * 2, 6);
    expect(rough.terrainGrid.cols * rough.terrainGrid.rows).toBeLessThan(beach.terrainGrid.cols * beach.terrainGrid.rows * 0.3);
    expect(regionMap("meowshore-beach", 2)).toBe(rough);
    expect(regionMap("meowshore-beach", 1)).toBe(beach);
    expect(rough.colliders.length).toBeLessThan(beach.colliders.length);
  });

  it("has the same sea, sand, headland and piers where they were", () => {
    expect(surfaceAt(rough.terrainGrid, 0, -14)).toBe("water");
    expect(surfaceAt(rough.terrainGrid, 0, 0)).toBe("sand");
    expect(heightAt(rough.terrainGrid, -30, -8)).toBeCloseTo(1.5, 6);
    expect(rough.coast.docks).toEqual(beach.coast.docks);
  });

  it("can still be walked from the start to every place to go (the shores and walls are blockier, not different)", () => {
    const radius = 8 * 0.0155;
    const step = 0.1;
    const key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
    const floorAt = (x: number, z: number) => heightAt(rough.terrainGrid, x, z);
    const startY = floorAt(rough.spawn.x, rough.spawn.z);
    const seen = new Set<string>([key(rough.spawn.x, rough.spawn.z)]);
    const queue: [number, number, number][] = [[rough.spawn.x, rough.spawn.z, startY]];
    while (queue.length) {
      const [x, z, y] = queue.pop() as [number, number, number];
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const nx = x + dx;
        const nz = z + dz;
        if (seen.has(key(nx, nz))) continue;
        const there = Math.max(floorAt(nx, nz), supportHeight({ x: nx, z: nz }, radius, rough.colliders, y));
        if (Math.abs(there - y) > STEP_UP || !isClear({ x: nx, z: nz }, radius, rough.colliders, rough.walkBounds, there)) continue;
        seen.add(key(nx, nz));
        queue.push([nx, nz, there]);
      }
    }
    for (const i of rough.interactables) expect(seen.has(key(i.approach.x, i.approach.z)), i.id).toBe(true);
    expect(seen.has(key(-35.7, 4.1)), "the lookout").toBe(true);
    expect(seen.has(key(22, -20)), "the end of the pier").toBe(true);
  });

  it("builds the village and the places inside as well", () => {
    for (const id of ["market-street", "fishing-shop", "lighthouse-tower", "sea-cave"]) expect(() => regionMap(id, 2), id).not.toThrow();
  });
});
