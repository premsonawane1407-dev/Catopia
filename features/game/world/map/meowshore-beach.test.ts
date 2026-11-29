import { describe, expect, it } from "vitest";
import { COAT_PRESETS } from "../../cat/coat";
import { RUN_SPEED_PX, WALK_SPEED_PX } from "../../cat/clips";
import { STEP_UP, isClear, supportHeight } from "../../player/colliders";
import { createPlayer, stepPlayer, type SimEnv, type SimInput } from "../../player/player-sim";
import data from "./maps/meowshore-beach.json";
import { regionMap } from "./regions";
import { heightAt, surfaceAt } from "./terrain";

const M = regionMap("meowshore-beach");
const village = regionMap("market-street");
const G = M.terrainGrid;
const UPP = 0.0155;
const env: SimEnv = { unitsPerPx: UPP, motion: true, params: { walkSpeed: WALK_SPEED_PX * UPP, runSpeed: RUN_SPEED_PX * UPP, radius: 8 * UPP }, colliders: M.colliders, bounds: M.walkBounds, interactables: M.interactables };
const floorAt = (x: number, z: number) => heightAt(G, x, z);

describe("Meowshore Beach: the map", () => {
  it("is a seaside map on the same camera as the village, with the sea at the top of the screen", () => {
    expect(M.id).toBe("meowshore-beach");
    expect(M.terrain.sea).toBe(true);
    expect(M.camera.fov).toBe(village.camera.fov);
    expect(M.camera.pitch).toBe(village.camera.pitch);
    expect(M.camera.distance).toBe(village.camera.distance);
    expect(surfaceAt(G, 0, -14)).toBe("water");
    expect(surfaceAt(G, 0, 0)).toBe("sand");
  });

  it("has a fine ground grid, so the shore and the cliffs are smooth", () => {
    expect(G.cell).toBeLessThanOrEqual(0.06);
  });

  it("has a curved bay: the shore is not a straight line across the beach", () => {
    // Find the shore (the first water going north from the sand) along the beach: it bends by several units.
    const shoreZ = (x: number) => {
      for (let z = 0; z > -20; z -= 0.1) if (surfaceAt(G, x, z) === "water") return z;
      return -20;
    };
    const zs = [-16, -12, -8, -4, 0, 4, 8, 12, 14].map(shoreZ);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(3);
  });

  it("has a wide sandy beach, a meadow behind it, a rocky headland and a tropical garden of flower beds and a pond", () => {
    expect(surfaceAt(G, -10, 2)).toBe("sand");
    expect(surfaceAt(G, 8, 9)).toBe("grass");
    expect(heightAt(G, -30, -8)).toBeCloseTo(1.5, 6);
    expect(surfaceAt(G, -22, -12)).toBe("rock");
    expect(surfaceAt(G, -7, 13)).toBe("water");
    expect(surfaceAt(G, -11, 12)).toBe("bed");
    // The sand is about nine units deep at the middle of the beach.
    let sand = 0;
    for (let z = -6; z < 8; z += 0.1) if (surfaceAt(G, 0, z) === "sand") sand += 0.1;
    expect(sand).toBeGreaterThan(7);
  });

  it("rises to the headland by two flights of steps, none of them taller than a cat can climb", () => {
    const ramp = (from: [number, number], to: [number, number]) => {
      let prev = floorAt(...from);
      for (let t = 0; t <= 1; t += 0.005) {
        const h = floorAt(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
        expect(Math.abs(h - prev)).toBeLessThanOrEqual(STEP_UP);
        prev = h;
      }
      return prev;
    };
    expect(ramp([-23, -4.4], [-28, -4.4])).toBeCloseTo(1.5, 1);
    expect(ramp([-30.2, 16], [-30.2, 10.6])).toBeCloseTo(1.5, 1);
  });

  it("has the harbour on the shore in the north-east: a paved quay, piers that stand over the water, a breakwater", () => {
    expect(surfaceAt(G, 22, -9)).toBe("paving");
    expect(heightAt(G, 36, -16)).toBeCloseTo(0.5, 6);
    for (const d of M.coast.docks.slice(0, 3)) expect(d.position[1], "a pier over water stands at the water's level").toBe(0);
    expect(M.coast.docks[0].height).toBeLessThanOrEqual(STEP_UP);
  });

  it("puts every pier's planks where the cat can walk: no water wall over them, a floor under the cat's feet", () => {
    M.coast.docks.forEach((d, i) => {
      const dock = M.colliders.find((c) => c.id === `dock-${i}`);
      expect(dock, `dock-${i}`).toBeDefined();
      const [x, , z] = d.position;
      expect(M.colliders.some((c) => c.id.startsWith("water-") && c.kind === "box" && Math.abs(x - c.x) <= c.hx && Math.abs(z - c.z) <= c.hz), `dock ${i} is not walled in by water`).toBe(false);
      expect(supportHeight({ x, z }, env.params.radius, M.colliders, d.position[1])).toBeCloseTo(d.position[1] + d.height, 6);
    });
  });

  it("stands the lighthouse on the headland, solid, with its lantern glowing at the top", () => {
    const l = M.coast.lighthouses[0];
    expect(l.position[1]).toBeCloseTo(1.5, 6);
    expect(M.colliders.some((c) => c.id === "lighthouse-0" && c.kind === "circle")).toBe(true);
    expect(M.glows.some((g) => g.kind === "far" && Math.hypot(g.position[0] - l.position[0], g.position[2] - l.position[2]) < 0.5)).toBe(true);
  });
});

describe("Meowshore Beach: the places and the things in them", () => {
  it("has a fishing village of a dozen or more houses with different roofs, all on dry ground", () => {
    const houses = data.houses;
    expect(houses.length).toBeGreaterThanOrEqual(12);
    expect(new Set(houses.map((h) => h.roofColor)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(houses.map((h) => `${h.cols}x${h.floors.length}`)).size).toBeGreaterThanOrEqual(4);
    for (const h of houses) expect(surfaceAt(G, h.x0 + h.cols / 2, h.zFront - 0.5), `house at ${h.x0}`).not.toBe("water");
  });

  it("puts palms on the land, away from the water and the paving", () => {
    expect(M.coast.palms.length).toBeGreaterThanOrEqual(20);
    for (const p of M.coast.palms) expect(["sand", "grass"], `${p.position}`).toContain(surfaceAt(G, p.position[0], p.position[2]));
  });

  it("scatters the beach: every kind of decoration, none in the water except what floats", () => {
    const kinds = new Set<string>(M.coast.decor.map((d) => d.kind));
    for (const k of ["lounger", "towel", "sandcastle", "bucket", "shell", "starfish", "driftwood", "buoy", "net", "basket", "crabpot", "footprints", "rowboat", "ringbuoy", "anchor", "seaweed", "pebbles", "tidepool", "fishrack", "beachgrass"]) expect(kinds.has(k), k).toBe(true);
    // The cave mouth is in the cliff, and the furnishings are inside: the beach has the first only.
    expect(kinds.has("cavemouth")).toBe(true);
    for (const d of M.coast.decor) if (!["buoy", "ringbuoy", "basket", "tidepool"].includes(d.kind)) expect(surfaceAt(G, d.position[0], d.position[2]), `${d.kind} at ${d.position}`).not.toBe("water");
    // Not in rows: the umbrellas stand at different depths on the sand.
    const umbrellas = M.worldProps.umbrellas.map((u) => u.position[2]);
    expect(Math.max(...umbrellas) - Math.min(...umbrellas)).toBeGreaterThan(1);
  });

  it("floats the boats on water, of three kinds", () => {
    expect(new Set(M.coast.boats.map((b) => b.kind))).toEqual(new Set(["fishing", "sail", "row"]));
    for (const b of M.coast.boats) expect(surfaceAt(G, b.position[0], b.position[2]), `${b.kind} at ${b.position}`).toBe("water");
  });

  it("has gulls, crabs and butterflies, the crabs on the sand", () => {
    const kinds = new Set(M.coast.creatures.map((c) => c.kind));
    expect(kinds).toEqual(new Set(["gull", "crab", "butterfly"]));
    for (const c of M.coast.creatures.filter((c) => c.kind === "crab")) expect(surfaceAt(G, c.position[0], c.position[2])).not.toBe("water");
  });

  it("has four character cats outside (Marlin is in her shop), each in a coat of the cat maker, each with a place to talk to them", () => {
    expect(M.coast.npcs).toHaveLength(4);
    const coats = new Set(COAT_PRESETS.map((c) => c.id));
    for (const n of M.coast.npcs) {
      expect(coats.has(n.coat), n.name).toBe(true);
      // On the land, or on a pier over the water.
      const onPier = M.coast.docks.some((d) => Math.abs(n.position[0] - d.position[0]) <= (d.axis === "x" ? d.length : d.width) / 2 && Math.abs(n.position[2] - d.position[2]) <= (d.axis === "x" ? d.width : d.length) / 2);
      expect(onPier || surfaceAt(G, n.position[0], n.position[2]) !== "water", n.name).toBe(true);
      const first = n.name.split(" ")[0];
      const talk = M.interactables.find((i) => i.action?.kind === "talk" && i.label.includes(first));
      expect(talk, `a way to talk to ${n.name}`).toBeDefined();
      const lines = talk!.action?.kind === "talk" ? talk!.action.dialogue : [];
      expect(lines.length, n.name).toBeGreaterThan(0);
      for (const line of lines) expect(line.text, n.name).toContain(first);
      // The last line has no condition, so there is always something to say.
      expect(lines.some((l) => !l.when), n.name).toBe(true);
      expect(M.colliders.some((c) => c.id.startsWith("npc-") && Math.hypot(c.x - n.position[0], c.z - n.position[2]) < 0.01), `${n.name} is solid`).toBe(true);
    }
  });

  it("has things to do: benches to sit on, a lounger to nap on, a chest, a bottle, a lookout, the harbour", () => {
    const ids = M.interactables.map((i) => i.id);
    for (const id of ["bench-promenade-middle", "pier-end", "sun-lounger", "collect-chest-1", "collect-bottle-1", "lookout", "tide-pool", "fish-pier", "fish-rocks", "row-out", "feed-gulls-beach", "enter-shop", "enter-lighthouse", "enter-cave", "lighthouse"]) expect(ids, id).toContain(id);
    expect(M.interactables.filter((i) => i.verb === "sit").length).toBeGreaterThanOrEqual(5);
  });

  it("leads to Little Errand by the path in the east, and starts the cat there", () => {
    const way = M.interactables.find((i) => i.id === "to-little-errand");
    expect(way?.travel?.map).toBe("market-street");
    expect(M.spawn.x).toBeGreaterThan(30);
    expect(surfaceAt(G, M.spawn.x, M.spawn.z)).toBe("paving");
  });
});

describe("Meowshore Beach: walking about", () => {
  it("starts the cat on clear ground", () => {
    expect(isClear(M.spawn, env.params.radius, M.colliders, M.walkBounds, floorAt(M.spawn.x, M.spawn.z))).toBe(true);
  });

  it("puts every interaction spot on clear ground inside the walkable area", () => {
    for (const i of M.interactables) {
      const base = floorAt(i.approach.x, i.approach.z);
      const floor = Math.max(base, supportHeight(i.approach, env.params.radius, M.colliders, base));
      expect(isClear(i.approach, env.params.radius, M.colliders, M.walkBounds, floor), i.id).toBe(true);
    }
  });

  it("lets the cat walk from the start to every place: the beach, the village, the garden, both flights to the headland, the lighthouse, the lookout, the piers", () => {
    const step = 0.15;
    const radius = env.params.radius;
    const key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
    const startY = floorAt(M.spawn.x, M.spawn.z);
    const seen = new Map<string, number>([[key(M.spawn.x, M.spawn.z), startY]]);
    const queue: [number, number, number][] = [[M.spawn.x, M.spawn.z, startY]];
    while (queue.length) {
      const [x, z, y] = queue.pop() as [number, number, number];
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const nx = x + dx;
        const nz = z + dz;
        const k = key(nx, nz);
        if (seen.has(k)) continue;
        const there = Math.max(floorAt(nx, nz), supportHeight({ x: nx, z: nz }, radius, M.colliders, y));
        if (Math.abs(there - y) > STEP_UP || !isClear({ x: nx, z: nz }, radius, M.colliders, M.walkBounds, there)) continue;
        seen.set(k, there);
        queue.push([nx, nz, there]);
      }
    }
    for (const i of M.interactables) expect(seen.has(key(i.approach.x, i.approach.z)), i.id).toBe(true);
    expect(seen.has(key(0, 0)), "the beach").toBe(true);
    expect(seen.has(key(21, 13.4)), "the village square").toBe(true);
    expect(seen.has(key(-9, 14)), "the garden").toBe(true);
    expect(seen.has(key(-6.6, 13.1)), "the bridge over the pond").toBe(true);
    expect(seen.has(key(-33, -9)), "the headland").toBe(true);
    expect(seen.has(key(-27.5, -14)), "the lighthouse path").toBe(true);
    expect(seen.has(key(-35.7, 4.1)), "the lookout").toBe(true);
    expect(seen.has(key(22, -20)), "the end of the pier").toBe(true);
    expect(seen.has(key(29, -14.6)), "the second pier").toBe(true);
    expect(seen.has(key(-22.2, -12)), "the rocky flats").toBe(true);
    // The sea is not walkable, nor is the lighthouse.
    expect(seen.has(key(0, -10)), "the sea").toBe(false);
    expect(seen.has(key(-29, -19.5)), "the lighthouse").toBe(false);
  });

  it("does not trap a cat that wanders for five minutes (a bot that steers somewhere else after 0.4 s of getting nowhere)", () => {
    let a = 20261129;
    const rand = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const p = createPlayer(M.spawn.x, M.spawn.z, M.spawn.direction, floorAt(M.spawn.x, M.spawn.z));
    let move: SimInput["move"] = null;
    let nextChange = 0;
    let stillFor = 0;
    let longest = 0;
    let t = 0;
    let prev = { x: p.motion.x, z: p.motion.z };
    for (let i = 0; i < 60 * 300; i++) {
      t += 1 / 60;
      let target: SimInput["target"] = null;
      if (t >= nextChange || (move && stillFor > 0.4)) {
        const r = rand();
        if (r < 0.15) move = null;
        else if (r < 0.2) {
          move = null;
          target = { x: M.walkBounds.minX + rand() * (M.walkBounds.maxX - M.walkBounds.minX), z: M.walkBounds.minZ + rand() * (M.walkBounds.maxZ - M.walkBounds.minZ) };
        } else {
          const ang = rand() * Math.PI * 2;
          move = { x: Math.sin(ang), z: Math.cos(ang), gait: rand() < 0.4 ? "run" : "walk" };
        }
        nextChange = t + 0.4 + rand() * 2.2;
      }
      // The bot never presses the way out: it would leave the map.
      const out = stepPlayer(p, { dt: 1 / 60, move, target, interact: false }, env);
      if (!isClear({ x: out.x, z: out.z }, env.params.radius, M.colliders, M.walkBounds, out.lift)) throw new Error(`inside a collider at ${out.x}, ${out.z}, t=${t}`);
      const jump = Math.hypot(out.x - prev.x, out.z - prev.z);
      if (move && out.mode !== "sit" && out.mode !== "sleep") {
        if (jump < 0.0005) {
          stillFor += 1 / 60;
          longest = Math.max(longest, stillFor);
        } else stillFor = 0;
      } else stillFor = 0;
      prev = { x: out.x, z: out.z };
    }
    expect(longest).toBeLessThan(0.9);
  });
});
