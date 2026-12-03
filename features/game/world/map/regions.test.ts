import { describe, expect, it } from "vitest";
import { REGION_IDS, START_REGION, isRegionId, regionMap } from "./regions";

describe("the regions of the world", () => {
  it("has the village and the beach, and opens on the village", () => {
    // The village and the beach are one map now (pawsfield); the two they were made from stay as source maps, for tests and for looking at one alone.
    expect(REGION_IDS).toEqual(expect.arrayContaining(["pawsfield", "market-street", "meowshore-beach"]));
    expect(START_REGION).toBe("pawsfield");
  });

  it("knows which ids are regions (and never answers for a made-up one)", () => {
    expect(isRegionId("meowshore-beach")).toBe(true);
    expect(isRegionId("nowhere")).toBe(false);
    expect(isRegionId(null)).toBe(false);
    expect(isRegionId("toString")).toBe(false);
    expect(() => regionMap("nowhere")).toThrow(/no region/);
  });

  it("builds a region once and hands back the same map after that", () => {
    expect(regionMap("market-street")).toBe(regionMap("market-street"));
    expect(regionMap("market-street").id).toBe("market-street");
  });

  it("joins the regions both ways: every way out arrives somewhere real, on ground the cat can stand on", () => {
    // (The two source maps are not part of the game's world: their old ways between each other are not ways any more.)
    for (const id of REGION_IDS.filter((r) => r !== "market-street" && r !== "meowshore-beach")) {
      const map = regionMap(id);
      for (const way of map.interactables.filter((i) => i.verb === "travel")) {
        expect(isRegionId(way.travel?.map), `${id} / ${way.id}`).toBe(true);
        const there = regionMap(way.travel!.map);
        const { x, z } = way.travel!;
        expect(x, way.id).toBeGreaterThan(there.walkBounds.minX);
        expect(x, way.id).toBeLessThan(there.walkBounds.maxX);
        expect(z, way.id).toBeGreaterThan(there.walkBounds.minZ);
        expect(z, way.id).toBeLessThan(there.walkBounds.maxZ);
        // ... and the way back is there, so nobody is stranded.
        expect(there.interactables.some((i) => i.verb === "travel" && i.travel?.map === id), `${way.id} has a way back`).toBe(true);
      }
    }
  });
});
