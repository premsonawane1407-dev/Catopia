import { describe, expect, it } from "vitest";
import { SURFACES, mapSchema } from "./map-schema";
import { heightAt, rasterizeTerrain, shoreDistances, surfaceAt, surfaceIndex } from "./terrain";
import { blobOutline, strokeShape } from "./terrain-shapes";

const terrain = (paint: object[], extra: object = {}) => mapSchema.shape.terrain.parse({ size: [20, 20], surface: "water", repeat: 3, cell: 0.1, paint, ...extra });

describe("sand and rock", () => {
  it("are surfaces of their own, after the old ones (so the numbers in the ground shader did not move)", () => {
    expect(SURFACES.slice(0, 7)).toEqual(["cobbles", "road", "paving", "grass", "dirt", "bed", "water"]);
    expect(surfaceIndex("sand")).toBe(7);
    expect(surfaceIndex("rock")).toBe(8);
    expect(surfaceIndex("planks")).toBe(9);
  });

  it("paint like any other surface, and a seaside map can start from the sea", () => {
    const g = rasterizeTerrain(terrain([{ surface: "sand", blob: { points: [[-6, -6], [6, -6], [6, 6], [-6, 6]] } }, { surface: "rock", height: 1, circle: { x: 0, z: 0, r: 2 } }], { sea: true, wall: "rock" }));
    expect(surfaceAt(g, 8.5, 8.5)).toBe("water");
    expect(surfaceAt(g, 4, 4)).toBe("sand");
    expect(surfaceAt(g, 0, 0)).toBe("rock");
    expect(heightAt(g, 0, 0)).toBe(1);
  });

  it("take a map option for the sea and for natural rock walls, defaulting to the village's way", () => {
    const plain = mapSchema.shape.terrain.parse({ size: [4, 4], surface: "grass", repeat: 1 });
    expect(plain.sea).toBe(false);
    expect(plain.wall).toBe("stone");
  });
});

describe("the distance to the shore of a sea", () => {
  const lake = rasterizeTerrain(terrain([{ surface: "sand", rect: { minX: -10, maxX: -4, minZ: -10, maxZ: 10 } }]));

  it("is measured in finer steps for a sea (25 to the unit, reaching ten units) than for a canal (100, reaching two and a half)", () => {
    const canal = shoreDistances(lake);
    const sea = shoreDistances(lake, 25);
    const at = (d: Uint8Array, x: number, z: number) => d[Math.floor((z - lake.minZ) / lake.cell) * lake.cols + Math.floor((x - lake.minX) / lake.cell)];
    // Seven units out in the water: the canal's byte is full, the sea's still counts.
    expect(at(canal, 3, 0)).toBe(255);
    expect(at(sea, 3, 0)).toBeGreaterThan(150);
    expect(at(sea, 3, 0)).toBeLessThan(255);
    // The same distance, in different units.
    expect(at(sea, -2, 0) / 25).toBeCloseTo(at(canal, -2, 0) / 100, 1);
  });
});

describe("filling a smooth outline quickly", () => {
  // The outline is sorted into bands so a point only tests the edges that can cross its row; the answer must not change.
  const points = [[-8, -3], [-3, -8], [4, -7], [9, -1], [6, 6], [-1, 9], [-7, 5], [-3, 0], [1, 2]];
  const outline = blobOutline(points);
  const naive = (x: number, z: number) => {
    let inside = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, zi] = outline[i];
      const [xj, zj] = outline[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  };

  it("gives the same answer as testing every edge, everywhere, for an awkward concave outline", () => {
    const shape = strokeShape(terrain([{ surface: "sand", blob: { points, wobble: 0 } }]).paint[0]);
    let inside = 0;
    for (let x = -12; x <= 12; x += 0.137) {
      for (let z = -12; z <= 12; z += 0.151) {
        const want = naive(x, z);
        expect(shape.has(x, z), `${x}, ${z}`).toBe(want);
        if (want) inside++;
      }
    }
    expect(inside).toBeGreaterThan(1000);
  });
});
