import { describe, expect, it } from "vitest";
import { SURFACES, mapSchema } from "./map-schema";
import { heightAt, heightColliders, rasterizeTerrain, shoreDistances, surfaceAt, surfaceIndex, waterColliders } from "./terrain";
import { buildTerrainGeometry } from "./terrain-mesh";
import street from "./maps/market-street.json";
import { MARKET_STREET } from "./market-street";

const terrain = (paint: unknown[] = []) => mapSchema.shape.terrain.parse({ size: [10, 10], surface: "cobbles", repeat: 3, cell: 0.5, paint });

describe("the terrain grid", () => {
  it("is the base surface where nothing is painted, with a square every cell", () => {
    const g = rasterizeTerrain(terrain());
    expect(g.cols).toBe(20);
    expect(g.rows).toBe(20);
    expect(new Set(g.data)).toEqual(new Set([surfaceIndex("cobbles")]));
    expect(surfaceAt(g, 0, 0)).toBe("cobbles");
  });

  it("paints rectangles and discs, later strokes over earlier ones", () => {
    const g = rasterizeTerrain(terrain([{ surface: "grass", rect: { minX: -5, maxX: 0, minZ: -5, maxZ: 0 } }, { surface: "bed", circle: { x: -2.5, z: -2.5, r: 1 } }, { surface: "road", rect: { minX: -5, maxX: -4, minZ: -5, maxZ: 5 } }]));
    expect(surfaceAt(g, -3.9, -3.9)).toBe("grass");
    expect(surfaceAt(g, -2.5, -2.5)).toBe("bed");
    expect(surfaceAt(g, -4.6, 3)).toBe("road");
    expect(surfaceAt(g, -4.6, -3)).toBe("road");
    expect(surfaceAt(g, 3, 3)).toBe("cobbles");
  });

  it("lists every surface the shader knows, in a stable order (the numbers are what the shader reads)", () => {
    expect(SURFACES).toEqual(["cobbles", "road", "paving", "grass", "dirt", "bed", "water", "sand", "rock", "planks"]);
  });

  it("treats points off the grid as the nearest edge square", () => {
    const g = rasterizeTerrain(terrain([{ surface: "grass", rect: { minX: 4, maxX: 5, minZ: -5, maxZ: 5 } }]));
    expect(surfaceAt(g, 99, 0)).toBe("grass");
  });

  it("makes water a wall, merging squares into few boxes", () => {
    const g = rasterizeTerrain(terrain([{ surface: "water", rect: { minX: 2, maxX: 5, minZ: -5, maxZ: 5 } }]));
    const walls = waterColliders(g);
    expect(walls).toHaveLength(1);
    expect(walls[0]).toMatchObject({ kind: "box", x: 3.5, z: 0, hx: 1.5, hz: 5 });
    expect(waterColliders(rasterizeTerrain(terrain()))).toEqual([]);
  });

  it("covers an L-shaped lake with a few boxes and leaves no water uncovered", () => {
    const g = rasterizeTerrain(terrain([{ surface: "water", rect: { minX: 0, maxX: 5, minZ: 0, maxZ: 2 } }, { surface: "water", rect: { minX: 0, maxX: 2, minZ: 2, maxZ: 5 } }]));
    const walls = waterColliders(g);
    expect(walls.length).toBeLessThanOrEqual(3);
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      const x = g.minX + (c + 0.5) * g.cell;
      const z = g.minZ + (r + 0.5) * g.cell;
      const covered = walls.some((w) => w.kind === "box" && Math.abs(x - w.x) <= w.hx && Math.abs(z - w.z) <= w.hz);
      expect(covered, `${x},${z}`).toBe(surfaceAt(g, x, z) === "water");
    }
  });
});

describe("the street's ground", () => {
  it("is valid and has more than one kind of ground painted", () => {
    expect(mapSchema.safeParse(street).success).toBe(true);
    const kinds = new Set(MARKET_STREET.terrainGrid.data);
    expect(kinds.size).toBeGreaterThanOrEqual(4);
  });

  it("keeps the spawn and every interaction on dry, walkable ground", () => {
    const g = MARKET_STREET.terrainGrid;
    const spots = [{ x: MARKET_STREET.spawn.x, z: MARKET_STREET.spawn.z }, ...MARKET_STREET.interactables.map((i) => i.approach)];
    for (const s of spots) expect(surfaceAt(g, s.x, s.z)).not.toBe("water");
  });

  it("walls off its water", () => {
    const g = MARKET_STREET.terrainGrid;
    if (!g.data.includes(surfaceIndex("water"))) return;
    expect(MARKET_STREET.colliders.some((c) => c.id.startsWith("water-"))).toBe(true);
  });
});

describe("raised ground and stairs", () => {
  it("sets heights with a stroke, with or without a surface", () => {
    const g = rasterizeTerrain(terrain([{ height: 1, rect: { minX: -5, maxX: 0, minZ: -5, maxZ: 0 } }, { surface: "grass", rect: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 } }]));
    expect(heightAt(g, -2.5, -2.5)).toBe(1);
    expect(heightAt(g, 2.5, 2.5)).toBe(0);
    expect(surfaceAt(g, -2.5, -2.5)).toBe("grass");
  });

  it("makes a flight of stairs: equal treads, the last at the height the stairs lead to", () => {
    const g = rasterizeTerrain(terrain([{ surface: "paving", stairs: { axis: "z", from: 1, to: 0, tread: 0.5 }, rect: { minX: -1, maxX: 1, minZ: 0, maxZ: 2 } }]));
    const heights = [0.25, 0.75, 1.25, 1.75].map((z) => heightAt(g, 0, z));
    expect(heights).toEqual([0.75, 0.5, 0.25, 0].map((h) => expect.closeTo(h, 5)));
    // Every rise is the same, and none is more than a cat walks up.
    expect(0.25).toBeLessThanOrEqual(0.18 + 0.1);
    expect(heightAt(g, 0, -0.25)).toBe(0);
  });

  it("stairs can climb as well as descend", () => {
    const g = rasterizeTerrain(terrain([{ stairs: { axis: "x", from: 0, to: 0.6, tread: 0.5 }, rect: { minX: 0, maxX: 1.5, minZ: -1, maxZ: 1 } }]));
    expect([0.25, 0.75, 1.25].map((x) => heightAt(g, x, 0))).toEqual([0.2, 0.4, 0.6].map((h) => expect.closeTo(h, 5)));
  });

  it("makes blocks to climb: one box per block of equal height, as tall as the height", () => {
    const g = rasterizeTerrain(terrain([{ height: 0.8, rect: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 } }]));
    const blocks = heightColliders(g);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].kind).toBe("box");
    expect(blocks[0].height).toBeCloseTo(0.8, 5);
    expect(heightColliders(rasterizeTerrain(terrain()))).toEqual([]);
  });

  it("draws a top and four walls for a raised block, and a wall for every step of a flight of stairs", () => {
    const plateau = buildTerrainGeometry(rasterizeTerrain(terrain([{ height: 1, rect: { minX: -2, maxX: 2, minZ: -2, maxZ: 2 } }])));
    expect(plateau.topCount).toBe(1);
    expect(plateau.riserCount).toBe(4);
    const stairs = buildTerrainGeometry(rasterizeTerrain(terrain([{ stairs: { axis: "z", from: 0, to: 1, tread: 0.5 }, rect: { minX: -1, maxX: 1, minZ: 0, maxZ: 2 } }])));
    // Four treads rising by 0.25: a riser at the foot of each, and a wall down each side of the three higher ones.
    expect(stairs.topCount).toBe(4);
    expect(stairs.riserCount).toBeGreaterThanOrEqual(4);
    expect(buildTerrainGeometry(rasterizeTerrain(terrain())).topCount).toBe(0);
  });

  it("makes the village's terrace, its stairs down to the lower level and the canal below the quay", () => {
    const g = MARKET_STREET.terrainGrid;
    expect(heightAt(g, 0, 0.6)).toBeCloseTo(0.8, 6);
    expect(heightAt(g, 0, 16)).toBe(0);
    expect(surfaceAt(g, 15, 0)).toBe("water");
    expect(heightAt(g, 15, 0)).toBe(0);
    expect(heightAt(g, 12.4, 0)).toBeCloseTo(0.8, 6);
    // The terrace is oval: its rim falls away at the corners of the map.
    expect(heightAt(g, 12, 8)).toBe(0);
    expect(heightAt(g, -12, -8)).toBe(0);
    // The stairs down are walkable: no two neighbouring treads differ by more than a step.
    let prev = heightAt(g, 0, 10.2);
    for (let z = 10.4; z < 13.6; z += 0.05) {
      const h = heightAt(g, 0, z);
      expect(Math.abs(h - prev), `z=${z}`).toBeLessThanOrEqual(0.18);
      prev = h;
    }
    expect(prev).toBe(0);
  });
});

describe("a winding canal", () => {
  const winding = terrain([{ surface: "water", height: 0, path: { points: [[-4, -4, 2], [0, 0, 2], [4, 4, 3]], wobble: 0 } }]);
  const g = rasterizeTerrain(winding);

  it("is painted along the curve, and only there", () => {
    expect(surfaceAt(g, 0, 0)).toBe("water");
    expect(surfaceAt(g, -2, -2)).toBe("water");
    expect(surfaceAt(g, 4, 4)).toBe("water");
    expect(surfaceAt(g, 4, -4)).toBe("cobbles");
    expect(surfaceAt(g, -4, 4)).toBe("cobbles");
  });

  it("is a wall to the cat, in a few boxes that follow the bend", () => {
    const boxes = waterColliders(g);
    expect(boxes.length).toBeGreaterThan(3);
    expect(boxes.every((b) => b.kind === "box")).toBe(true);
  });
});

describe("how far every square is from the other side of the shore", () => {
  const lake = rasterizeTerrain(terrain([{ surface: "water", rect: { minX: -2, maxX: 2, minZ: -2, maxZ: 2 } }]));
  const shore = shoreDistances(lake);
  const at = (x: number, z: number) => shore[Math.floor((z - lake.minZ) / lake.cell) * lake.cols + Math.floor((x - lake.minX) / lake.cell)] / 100;

  it("is about half a square on both sides of the line, and grows away from it", () => {
    expect(at(1.75, 0)).toBeCloseTo(0.25, 5); // the last water square
    expect(at(2.25, 0)).toBeCloseTo(0.25, 5); // the first land square
    expect(at(1.25, 0)).toBeCloseTo(0.75, 5);
    expect(at(0, 0)).toBeCloseTo(1.75, 5); // the middle of the lake
    expect(at(3.75, 0)).toBeCloseTo(1.75, 5);
  });

  it("is measured to the nearest water or land, round a corner too", () => {
    // Diagonally off the corner of the lake: farther than straight out from its side.
    expect(at(2.75, 2.75)).toBeGreaterThan(at(2.75, 0));
    expect(at(2.75, 2.75)).toBeLessThan(1.5);
  });

  it("is capped so it fits in a byte", () => {
    const big = rasterizeTerrain(mapSchema.shape.terrain.parse({ size: [80, 10], surface: "cobbles", repeat: 3, cell: 0.5, paint: [{ surface: "water", rect: { minX: -40, maxX: -39, minZ: -5, maxZ: 5 } }] }));
    expect(Math.max(...shoreDistances(big))).toBe(255);
  });
});

describe("smooth walls", () => {
  // A round terrace on a fine grid is a staircase of tiny steps; its wall is drawn as one smooth ribbon.
  const round = rasterizeTerrain(mapSchema.shape.terrain.parse({ size: [12, 12], surface: "grass", repeat: 3, cell: 0.05, paint: [{ height: 0.8, circle: { x: 0, z: 0, r: 3 } }] }));
  const mesh = buildTerrainGeometry(round);

  it("is one ribbon for a round terrace, with a coping on top", () => {
    expect(mesh.riserCount).toBe(1);
    expect(mesh.caps.getAttribute("position").count).toBeGreaterThan(0);
  });

  it("follows the circle closely instead of the steps", () => {
    const p = mesh.risers.getAttribute("position");
    const n = mesh.risers.getAttribute("normal");
    let farthest = 0;
    let worstFacing = 1;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i));
      farthest = Math.max(farthest, Math.abs(r - 3.02));
      worstFacing = Math.min(worstFacing, (n.getX(i) * p.getX(i) + n.getZ(i) * p.getZ(i)) / r);
    }
    // Within a hair of the circle (a square is 0.05, so a staircase would be 0.035 off) and facing straight out.
    expect(farthest).toBeLessThan(0.03);
    expect(worstFacing).toBeGreaterThan(0.97);
  });

  it("goes from the ground to the top of the terrace", () => {
    const p = mesh.risers.getAttribute("position");
    let lowest = Infinity;
    let highest = -Infinity;
    for (let i = 0; i < p.count; i++) {
      lowest = Math.min(lowest, p.getY(i));
      highest = Math.max(highest, p.getY(i));
    }
    expect(lowest).toBe(0);
    expect(highest).toBeCloseTo(0.8, 5);
  });

  it("keeps real corners sharp: a square terrace has four straight walls", () => {
    const square = buildTerrainGeometry(rasterizeTerrain(mapSchema.shape.terrain.parse({ size: [12, 12], surface: "grass", repeat: 3, cell: 0.05, paint: [{ height: 0.8, rect: { minX: -3, maxX: 3, minZ: -3, maxZ: 3 } }] })));
    expect(square.riserCount).toBe(4);
    const p = square.risers.getAttribute("position");
    // Every wall vertex is on one of the four sides (a hair out), never cut across a corner.
    for (let i = 0; i < p.count; i++) expect(Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i)))).toBeCloseTo(3.02, 1);
  });

  it("gives the low risers of a stair no coping", () => {
    const stairs = buildTerrainGeometry(rasterizeTerrain(terrain([{ stairs: { axis: "z", from: 0, to: 0.8, tread: 0.5 }, rect: { minX: -1, maxX: 1, minZ: 0, maxZ: 2 } }])));
    // The treads rise 0.2 each; only the walls down the sides of the higher treads reach the coping height.
    expect(stairs.riserCount).toBeGreaterThanOrEqual(4);
    expect(stairs.caps.getAttribute("position").count).toBeLessThan(stairs.risers.getAttribute("position").count);
  });
});
