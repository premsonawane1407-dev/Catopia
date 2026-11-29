import { describe, expect, it } from "vitest";
import { coastColliders, dockFootprint, NO_COAST, placeCoast } from "./coast";
import { mapSchema } from "./map-schema";

const coastOf = (parts: object) => mapSchema.shape.coast.parse(parts);

describe("the seaside things of a map", () => {
  it("is empty when a map has none", () => {
    expect(placeCoast(coastOf({}), () => 0)).toEqual(NO_COAST);
    expect(coastColliders(NO_COAST)).toEqual([]);
  });

  it("stands everything on the ground under it, piers and lighthouses by their flat position", () => {
    const base = (x: number) => (x > 0 ? 1.5 : 0);
    const placed = placeCoast(
      coastOf({
        docks: [{ position: [4, 2], axis: "z", length: 6, width: 2, seed: 1 }],
        lighthouses: [{ position: [-3, 0], seed: 2 }],
        palms: [{ position: [5, 0.2, 5], seed: 3 }],
        decor: [{ kind: "shell", position: [-1, 0, -1], seed: 4 }],
        creatures: [{ kind: "gull", position: [6, 0, 1], seed: 5 }],
        npcs: [{ id: "n", name: "N", position: [7, 0.16, 1], coat: "storm" }],
      }),
      base,
    );
    expect(placed.docks[0].position).toEqual([4, 1.5, 2]);
    expect(placed.lighthouses[0].position).toEqual([-3, 0, 0]);
    expect(placed.palms[0].position[1]).toBeCloseTo(1.7, 9);
    expect(placed.decor[0].position).toEqual([-1, 0, -1]);
    expect(placed.creatures[0].position[1]).toBe(1.5);
    expect(placed.npcs[0].position[1]).toBeCloseTo(1.66, 9);
  });

  it("works out a pier's footprint along either axis", () => {
    expect(dockFootprint({ position: [10, -5], axis: "x", length: 8, width: 2 })).toEqual({ minX: 6, maxX: 14, minZ: -6, maxZ: -4 });
    expect(dockFootprint({ position: [10, -5], axis: "z", length: 8, width: 2 })).toEqual({ minX: 9, maxX: 11, minZ: -9, maxZ: -1 });
  });

  it("makes a pier a floor, the lighthouse and trunks walls, and some decorations low things to hop onto", () => {
    const placed = placeCoast(
      coastOf({
        docks: [{ position: [0, 0], axis: "x", length: 6, width: 2, height: 0.16, seed: 1 }],
        lighthouses: [{ position: [10, 0], scale: 2, seed: 2 }],
        palms: [{ position: [20, 0, 0], scale: 1.5, seed: 3 }],
        decor: [
          { kind: "lounger", position: [30, 0, 0], seed: 1 },
          { kind: "lounger", position: [31, 0, 0], rotationY: 1.5708, scale: 2, seed: 1 },
          { kind: "shell", position: [32, 0, 0], seed: 1 },
        ],
        npcs: [{ id: "n", name: "N", position: [40, 0, 0], coat: "storm", scale: 0.8 }],
      }),
      () => 0,
    );
    const colliders = coastColliders(placed);
    expect(colliders.find((c) => c.id === "dock-0")).toMatchObject({ kind: "box", x: 0, z: 0, hx: 3, hz: 1, height: 0.16 });
    expect(colliders.find((c) => c.id === "lighthouse-0")).toMatchObject({ kind: "circle", r: 2.1 });
    expect(colliders.find((c) => c.id === "palm-0")).toMatchObject({ kind: "circle", r: 0.24 });
    // A lounger is a low box; turned a quarter it swaps its sides, and scaled it grows.
    expect(colliders.find((c) => c.id === "decor-0")).toMatchObject({ kind: "box", hx: 0.3, hz: 0.8, height: 0.3 });
    expect(colliders.find((c) => c.id === "decor-1")).toMatchObject({ kind: "box", hx: 1.6, hz: 0.6, height: 0.6 });
    // A shell is not an obstacle.
    expect(colliders.some((c) => c.id === "decor-2")).toBe(false);
    const npc = colliders.find((c) => c.id === "npc-0");
    expect(npc).toMatchObject({ kind: "circle" });
    expect((npc as { r: number }).r).toBeCloseTo(0.192, 9);
  });

  it("refuses a pier that is too tall to walk onto from the sand", () => {
    expect(() => coastOf({ docks: [{ position: [0, 0], axis: "x", length: 4, width: 2, height: 0.5, seed: 1 }] })).toThrow();
  });
});
