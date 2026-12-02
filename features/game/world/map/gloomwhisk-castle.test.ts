// Gloomwhisk Castle, outside: that the map keeps its promises (every place can be walked to, the ravine can only be crossed by the bridge, the
// gate is open and the walls are solid, a fallen wall has a gap), that the castle's pieces are built and different from one another, and that
// the way in from the village and the way back both land on open ground.
import { describe, expect, it } from "vitest";
import { STEP_UP, isClear, supportHeight } from "../../player/colliders";
import { buildCastleGeometries } from "../castle-geometry";
import { PartList } from "../part-list";
import { castleColliders, wallBox, wallStretches } from "./castle";
import { mapSchema } from "./map-schema";
import { regionMap } from "./regions";
import { heightAt, surfaceAt } from "./terrain";
import gloomwhiskJson from "./maps/gloomwhisk-castle.json";

const map = regionMap("gloomwhisk-castle");
const RADIUS = 8 * 0.0155;

/** Everywhere the cat can walk to from the start (a grid search that climbs only what a cat can climb). */
function reach(id: string, step = 0.25) {
  const m = regionMap(id);
  const floorAt = (x: number, z: number) => heightAt(m.terrainGrid, x, z);
  const key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
  const seen = new Set<string>([key(m.spawn.x, m.spawn.z)]);
  const queue: [number, number, number][] = [[m.spawn.x, m.spawn.z, floorAt(m.spawn.x, m.spawn.z)]];
  while (queue.length) {
    const [x, z, y] = queue.pop() as [number, number, number];
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = x + dx;
      const nz = z + dz;
      if (seen.has(key(nx, nz))) continue;
      const there = Math.max(floorAt(nx, nz), supportHeight({ x: nx, z: nz }, RADIUS, m.colliders, y));
      if (Math.abs(there - y) > STEP_UP || !isClear({ x: nx, z: nz }, RADIUS, m.colliders, m.walkBounds, there)) continue;
      seen.add(key(nx, nz));
      queue.push([nx, nz, there]);
    }
  }
  return (x: number, z: number) => seen.has(key(x, z));
}

describe("Gloomwhisk Castle, the region", () => {
  it("is a moonlit sample place with a start at the foot of the forest road", () => {
    expect(map.id).toBe("gloomwhisk-castle");
    expect(map.sample).toBe(true);
    expect(map.mood).toBe("moonlit");
    expect(map.spawn.z).toBeGreaterThan(35);
  });

  it("can be walked from the forest road over the bridge, through the village, up both stairs and the gate to the great doors", () => {
    const has = reach("gloomwhisk-castle");
    const places: [string, number, number][] = [["the bridge", 0, 10], ["the village", 0, -3], ["the graveyard", -16.6, -2.8], ["the chapel", 20, -5.2], ["the first stair's foot", 10, -19], ["the terrace", 4, -32], ["the second stair's foot", -10, -41], ["the ward", -10, -51], ["the gate", 0, -56], ["the courtyard", 8, -62], ["the great doors", 0, -69.4]];
    for (const [name, x, z] of places) expect(has(x, z), name).toBe(true);
    for (const i of map.interactables) expect(has(i.approach?.x ?? i.x, i.approach?.z ?? i.z), i.id).toBe(true);
  });

  it("has a ravine that can only be crossed by the bridge: the water is a wall, the bridge is the way over", () => {
    const has = reach("gloomwhisk-castle");
    expect(surfaceAt(map.terrainGrid, -16, 9)).toBe("water");
    expect(has(-16, 9)).toBe(false);
    expect(map.worldProps.bridges).toHaveLength(1);
    // Both banks are at the level of the bridge's ends, so a cat walks on without a step.
    expect(heightAt(map.terrainGrid, 0, 3)).toBeCloseTo(heightAt(map.terrainGrid, 0, 17), 6);
  });

  it("climbs in steps a cat can climb, to three levels, and the stairs are not flanked by traps (the ground either side can be walked back from)", () => {
    const g = map.terrainGrid;
    expect(heightAt(g, 0, -3)).toBeCloseTo(3, 6);
    expect(heightAt(g, 4, -32)).toBeCloseTo(5, 6);
    expect(heightAt(g, 0, -62)).toBeCloseTo(7, 6);
    for (const [x, from, to] of [[10, -28, -20], [-10, -50, -42]] as const) {
      let prev = heightAt(g, x, from - 0.5);
      for (let z = from; z <= to; z += 0.05) {
        const h = heightAt(g, x, z);
        expect(Math.abs(h - prev), `x=${x} z=${z.toFixed(2)}`).toBeLessThanOrEqual(STEP_UP);
        prev = h;
      }
    }
  });

  it("has an open gate between solid masses, solid walls, and a fallen wall with a gap", () => {
    const gate = map.castle.gates[0];
    const clear = (x: number, z: number) => isClear({ x, z }, RADIUS, map.colliders, map.walkBounds, heightAt(map.terrainGrid, x, z));
    expect(clear(gate.position[0], gate.position[2])).toBe(true);
    expect(clear(gate.position[0] + gate.opening / 2 + 1.5, gate.position[2])).toBe(false);
    expect(clear(gate.position[0] - gate.opening / 2 - 1.5, gate.position[2])).toBe(false);
    // The castle's front wall is solid, and the east half of it has fallen in a stretch.
    const west = map.castle.walls.find((w) => w.from[0] === -34 && w.from[1] === -56)!;
    expect(clear(-20, -56)).toBe(false);
    const east = map.castle.walls.find((w) => w.from[0] === 5.2 && w.from[1] === -56)!;
    const [a, b] = east.broken!;
    const gapX = east.from[0] + (east.to[0] - east.from[0]) * ((a + b) / 2);
    expect(clear(gapX, -56)).toBe(true);
    expect(west.broken).toBeUndefined();
  });
});

describe("the castle's pieces", () => {
  it("are different from one another: towers of many heights and roofs, halls of different sizes", () => {
    const { towers, keeps } = map.castle;
    expect(new Set(towers.map((t) => t.height)).size).toBeGreaterThanOrEqual(7);
    expect(new Set(towers.map((t) => t.roof)).size).toBe(4);
    expect(new Set(towers.map((t) => t.radius)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(keeps.map((k) => k.size.join("x"))).size).toBe(keeps.length);
    // The tallest tower is the observatory's, and stands above all else.
    expect(Math.max(...towers.map((t) => t.height))).toBeGreaterThanOrEqual(30);
  });

  it("stand on the ground under them, and the solid ones are in the colliders", () => {
    const ids = new Set(map.colliders.map((c) => String(c.id)));
    map.castle.towers.forEach((t, i) => {
      expect(t.position[1]).toBeCloseTo(heightAt(map.terrainGrid, t.position[0], t.position[2]), 6);
      expect(ids.has(`tower-${i}`)).toBe(true);
    });
    expect(ids.has("keep-0")).toBe(true);
    expect(ids.has("gate-0l") && ids.has("gate-0r")).toBe(true);
    expect(ids.has("chapel-0")).toBe(true);
    expect(map.castle.gravestones.length).toBeGreaterThan(15);
    expect(castleColliders(map.castle).length).toBe(map.colliders.filter((c) => /^(tower|wall|keep|gate|chapel|grave|deadtree|brazier|cottage|balustrade)-/.test(String(c.id))).length);
  });

  it("are built into five meshes with something in each, within a budget the phones can draw", () => {
    const g = buildCastleGeometries(map.castle);
    let triangles = 0;
    for (const [name, geometry] of Object.entries(g)) {
      const count = geometry.getAttribute("position")?.count ?? 0;
      expect(count, name).toBeGreaterThan(0);
      triangles += count / 3;
    }
    expect(triangles).toBeLessThan(350000);
    // The windows are lit brighter than white (so they bloom), and never lit by the scene.
    const glow = g.glow.getAttribute("color");
    let brightest = 0;
    for (let i = 0; i < glow.count; i++) brightest = Math.max(brightest, glow.getX(i), glow.getY(i), glow.getZ(i));
    expect(brightest).toBeGreaterThan(1.2);
  });

  it("run a wall's stretches around its gap, and a wall's box along x or z", () => {
    expect(wallStretches({ broken: undefined })).toEqual([[0, 1]]);
    expect(wallStretches({ broken: [0.6, 0.4] })).toEqual([[0, 0.4], [0.6, 1]]);
    expect(wallBox({ from: [0, 5], to: [10, 5], thickness: 2 })).toEqual({ x: 5, z: 5, hx: 5, hz: 1 });
    expect(wallBox({ from: [3, 0], to: [3, -8], thickness: 1 })).toEqual({ x: 3, z: -4, hx: 0.5, hz: 4 });
  });

  it("refuse a wall that is neither along x nor along z", () => {
    const bad = structuredClone(gloomwhiskJson) as unknown as Record<string, unknown> & { castle: { walls: { from: number[]; to: number[] }[] } };
    bad.castle.walls[0].to = [bad.castle.walls[0].to[0], bad.castle.walls[0].to[1] + 3];
    const r = mapSchema.safeParse(bad);
    expect(r.success).toBe(false);
  });
});

describe("the art standard: the cottage, the balustrade and the things on the ground", () => {
  it("has a detailed cottage that is solid, on the square, and faces the way the cat comes from", () => {
    expect(map.castle.cottages).toHaveLength(1);
    const c = map.castle.cottages[0];
    expect(c.position[1]).toBeCloseTo(heightAt(map.terrainGrid, c.position[0], c.position[2]), 6);
    const clear = (x: number, z: number) => isClear({ x, z }, RADIUS, map.colliders, map.walkBounds, heightAt(map.terrainGrid, x, z));
    expect(clear(c.position[0], c.position[2])).toBe(false);
    expect(clear(c.position[0], c.position[2] + c.size[1] / 2 + 0.8)).toBe(true);
  });

  it("builds a cottage with many parts in every material (frame, tiles, glass, ironwork, ivy), not a box with a roof", () => {
    const only = { ...map.castle, towers: [], walls: [], keeps: [], gates: [], chapels: [], gravestones: [], gargoyles: [], deadTrees: [], braziers: [], balustrades: [], litter: [] };
    const g = buildCastleGeometries(only);
    const triangles = (name: keyof typeof g) => (g[name].getAttribute("position")?.count ?? 0) / 3;
    for (const name of ["stone", "slate", "wood", "plain", "glow"] as const) expect(triangles(name), name).toBeGreaterThan(name === "glow" ? 40 : 100);
    expect(triangles("slate") + triangles("wood") + triangles("stone")).toBeGreaterThan(1500);
    expect(triangles("slate") + triangles("wood") + triangles("stone")).toBeLessThan(40000);
  });

  it("lays a roof in courses: many rows of tiles of different shades, not one board", () => {
    const only = { ...map.castle, towers: [], walls: [], keeps: [], gates: [], chapels: [], gravestones: [], gargoyles: [], deadTrees: [], braziers: [], balustrades: [], litter: [] };
    const slate = buildCastleGeometries(only).slate;
    const colours = new Set<string>();
    const c = slate.getAttribute("color");
    for (let i = 0; i < c.count; i += 36) colours.add([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(2)).join(","));
    expect(colours.size).toBeGreaterThan(12);
  });

  it("remembers the height of the ground under every part, for the weathering", () => {
    const g = buildCastleGeometries(map.castle).stone;
    const ground = g.getAttribute("ground");
    expect(ground).toBeDefined();
    const seen = new Set<number>();
    for (let i = 0; i < ground.count; i += 7) seen.add(Math.round(ground.getX(i) * 10) / 10);
    // the village (3) and the castle's plateau (7) both appear
    expect(seen.has(3) && seen.has(7)).toBe(true);
    expect(new PartList(false).ground).toBe(0);
  });

  it("spreads small things on the ground the same way every time, on the ground and never in the water", () => {
    expect(map.castle.litter.length).toBeGreaterThan(250);
    for (const t of map.castle.litter) {
      expect(surfaceAt(map.terrainGrid, t.position[0], t.position[2])).not.toBe("water");
      expect(t.position[1]).toBeCloseTo(heightAt(map.terrainGrid, t.position[0], t.position[2]), 6);
    }
    const again = regionMap("gloomwhisk-castle", 1).castle.litter;
    expect(again).toBe(map.castle.litter);
    expect(new Set(map.castle.litter.map((t) => t.kind)).size).toBe(6);
  });

  it("walls the garden beds with a balustrade the cat cannot walk through but can walk round", () => {
    expect(map.castle.balustrades).toHaveLength(2);
    const clear = (x: number, z: number) => isClear({ x, z }, RADIUS, map.colliders, map.walkBounds, heightAt(map.terrainGrid, x, z));
    expect(clear(-26, -67.6)).toBe(false);
    expect(clear(-26, -66.0)).toBe(true);
    expect(clear(-18, -67.6)).toBe(true);
  });
});

describe("the way in and the way back", () => {
  it("leads from the fork in the village road to the foot of the forest road, and back", () => {
    const street = regionMap("market-street");
    const out = street.interactables.find((i) => i.id === "to-gloomwhisk")!;
    expect(out.travel).toMatchObject({ map: "gloomwhisk-castle", x: map.spawn.x, z: map.spawn.z });
    const back = map.interactables.find((i) => i.id === "from-forest")!;
    expect(back.travel).toMatchObject({ map: "market-street" });
    const t = back.travel!;
    expect(isClear({ x: t.x, z: t.z }, RADIUS, street.colliders, street.walkBounds, heightAt(street.terrainGrid, t.x, t.z))).toBe(true);
    expect(isClear({ x: map.spawn.x, z: map.spawn.z }, RADIUS, map.colliders, map.walkBounds, heightAt(map.terrainGrid, map.spawn.x, map.spawn.z))).toBe(true);
  });
});
