import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCarpet } from "./cloth";
import { flameBases, localFlames } from "./fire-points";
import { flicker, sourcesFrom } from "./fire-sources";
import { nextGust, nextStrikeGap, strikeEnvelope } from "./hall-atmosphere";
import { regionMap } from "../map/regions";
import { DOOR_Z, HALL, LANDING_HEIGHT, STAIR_HALF, STAIR_RUN, WINDOW_INSET, gateLayout, hallLayout } from "./layout";
import { BACK, FRONT, WING_OUTER } from "./plan";

const lcg = (seed: number) => {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
};

describe("the castle site shared by the map scripts and the layout", () => {
  const site = readFileSync("scripts/map/kingdom-site.mjs", "utf8");
  const number = (name: string) => Number(new RegExp(`export const ${name} = (-?[0-9.]+);`).exec(site)?.[1]);

  it("agrees with layout.ts on the stair and the doors (the script cannot import the layout, so a test keeps them honest)", () => {
    expect(number("STAIR_RUN")).toBe(STAIR_RUN);
    expect(number("LANDING_HEIGHT")).toBe(LANDING_HEIGHT);
    expect(number("STAIR_HALF")).toBe(STAIR_HALF);
    expect(number("DOOR_DISTANCE")).toBe(-DOOR_Z);
  });

  it("agrees with plan.ts on the castle's size and on the dais the map script paints its steps for", () => {
    expect(number("HALL_FRONT")).toBe(FRONT);
    expect(number("HALL_BACK")).toBe(BACK);
    expect(number("WING_OUTER")).toBe(WING_OUTER);
    const dais = /export const DAIS = \{([^}]*)\};/.exec(site)?.[1] ?? "";
    const field = (name: string) => Number(new RegExp(`${name}: (-?[0-9.]+)`).exec(dais)?.[1]);
    expect(field("foot")).toBe(HALL.daisFoot);
    expect(field("top")).toBe(HALL.daisTop);
    expect(field("north")).toBe(HALL.north);
    expect(field("height")).toBe(HALL.daisHeight);
    expect(field("half")).toBe(HALL.halfWidth);
    // the painted steps fit between the balustrades down either side of them
    const cheek = hallLayout(7).colliders.find((c) => c.id === "dais-cheek-1");
    expect(cheek?.kind).toBe("box");
    if (cheek?.kind === "box") expect(field("stairHalf")).toBeLessThanOrEqual(cheek.x - cheek.hx + 1e-9);
  });

  it("stands the hall in the world map where the site puts it: the facade's outer face at the doors' threshold, in line with the gate, on the landing's floor", () => {
    const pair = /export const GATE_POSITION = \[(-?[0-9.]+), (-?[0-9.]+)\];/.exec(site);
    const gate: [number, number] = [Number(pair?.[1]), Number(pair?.[2])];
    const data = JSON.parse(readFileSync("features/game/world/map/maps/pawsfield.json", "utf8")) as { kingdom: { gate: { position: number[] }; hall: { position: number[] } } };
    expect(data.kingdom.gate.position).toEqual(gate);
    expect(data.kingdom.hall.position[0]).toBeCloseTo(gate[0], 6);
    expect(data.kingdom.hall.position[1]).toBeCloseTo(gate[1] - number("DOOR_DISTANCE") - number("HALL_FRONT"), 6);
    // and in the loaded world: the front wall's outer face is exactly at the threshold (the colliders are placed from those numbers)
    const front = regionMap("pawsfield").colliders.find((c) => c.id === "front-w");
    expect(front?.kind).toBe("box");
    if (front?.kind === "box") {
      expect(front.z + front.hz).toBeCloseTo(gate[1] - number("DOOR_DISTANCE"), 6);
      expect(front.height).toBeGreaterThan(LANDING_HEIGHT + 5);
    }
  });
});

describe("the throne hall's layout", () => {
  const hall = hallLayout(7);

  it("is the same every time it is made from the same seed", () => {
    expect(hallLayout(7)).toEqual(hall);
  });

  it("has exactly two knights, flanking the doorway, facing in", () => {
    const knights = hall.statues.filter((s) => s.kind === "knight");
    expect(knights).toHaveLength(2);
    expect(knights[0].position[0]).toBeCloseTo(-knights[1].position[0], 6);
    for (const k of knights) {
      expect(Math.abs(k.position[0])).toBeGreaterThan(2);
      expect(k.position[2]).toBeGreaterThan(HALL.south - 4);
    }
  });

  it("puts the throne in the middle of the dais, up the steps from the hall", () => {
    expect(hall.throne.position[0]).toBe(0);
    expect(hall.throne.position[1]).toBe(HALL.daisHeight);
    expect(hall.throne.position[2]).toBeLessThan(HALL.daisFoot);
    expect(hall.throne.position[2]).toBeGreaterThan(HALL.north);
  });

  it("keeps every window, flame, banner and chandelier inside the hall", () => {
    for (const w of hall.windows) {
      expect(Math.abs(w.position[0])).toBeLessThanOrEqual(HALL.halfWidth + WINDOW_INSET + 0.01);
      expect(w.position[2]).toBeGreaterThanOrEqual(HALL.north - WINDOW_INSET - 0.01);
      expect(w.position[2]).toBeLessThanOrEqual(HALL.south);
    }
    for (const f of hall.fires) {
      expect(Math.abs(f.position[0])).toBeLessThan(HALL.halfWidth);
      expect(f.position[2]).toBeGreaterThan(HALL.north);
      expect(f.position[2]).toBeLessThan(HALL.south);
    }
    for (const b of hall.banners) expect(b.position[1]).toBeLessThanOrEqual(HALL.wallHeight);
    for (const c of hall.chandeliers) expect(c.position[1]).toBeLessThan(HALL.wallHeight);
  });

  it("lets the carpet's line down the middle stay clear of solid shapes up to the dais", () => {
    for (const c of hall.colliders) {
      if (c.kind !== "box") continue;
      if (c.id === "throne" || c.id.startsWith("dais-")) continue;
      const crosses = Math.abs(c.x) - c.hx < 0.5 && c.z + c.hz > HALL.daisFoot && c.z - c.hz < HALL.south;
      expect(crosses, c.id).toBe(false);
    }
  });
});

describe("the castle gate's layout", () => {
  it("is made the same every time, with torches or braziers either side of the stair", () => {
    const a = gateLayout([79.4, -26.5], 0, 7);
    expect(gateLayout([79.4, -26.5], 0, 7)).toEqual(a);
    const xs = a.fires.map((f) => f.position[0] - 79.4);
    expect(xs.some((x) => x < -1)).toBe(true);
    expect(xs.some((x) => x > 1)).toBe(true);
  });
});

describe("the fires", () => {
  it("put every flame above the thing that holds it", () => {
    for (const kind of ["torch", "sconce", "brazier", "candle"] as const) {
      const fire = { id: "t", kind, position: [1, 2, 3] as [number, number, number], facing: 0, scale: 1, light: false, seed: 1 };
      const flames = flameBases(fire);
      expect(flames.length, kind).toBeGreaterThan(0);
      expect(flames.length, kind).toBe(localFlames(fire).length);
      for (const f of flames) expect(f[1], kind).toBeGreaterThan(fire.position[1]);
    }
  });

  it("make one source per flame and give the bigger fires embers and smoke", () => {
    const fires = hallLayout(7).fires;
    const sources = sourcesFrom(fires);
    expect(sources.length).toBeGreaterThanOrEqual(fires.length);
    expect(sources.some((s) => s.embers > 0 && s.smoke)).toBe(true);
    for (const s of sources) {
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(s.width);
    }
  });

  it("flicker stays near 1 and never sits still", () => {
    const values: number[] = [];
    for (let t = 0; t < 20; t += 0.05) values.push(flicker(t, 0.3));
    expect(Math.min(...values)).toBeGreaterThan(0.6);
    expect(Math.max(...values)).toBeLessThan(1.15);
    expect(new Set(values.map((v) => v.toFixed(2))).size).toBeGreaterThan(10);
  });
});

describe("the hall's weather", () => {
  it("lightning flashes twice, with a dark gap, then fades to nothing", () => {
    expect(strikeEnvelope(-1)).toBe(0);
    expect(strikeEnvelope(0.03)).toBe(1);
    expect(strikeEnvelope(0.1)).toBeLessThan(0.2);
    expect(strikeEnvelope(0.2)).toBeGreaterThan(0.5);
    expect(strikeEnvelope(2.2)).toBeLessThan(0.01);
    for (let t = 0; t < 3; t += 0.01) expect(strikeEnvelope(t)).toBeGreaterThanOrEqual(0);
  });

  it("waits longer between later strikes than before the first, and always some seconds", () => {
    const r = lcg(3);
    for (let i = 0; i < 50; i++) {
      expect(nextStrikeGap(r, true)).toBeGreaterThanOrEqual(7);
      expect(nextStrikeGap(r, false)).toBeGreaterThanOrEqual(22);
    }
  });

  it("is mostly a breath of draught, with a real gust now and then, never beyond 1.05", () => {
    const r = lcg(11);
    let gusts = 0;
    for (let i = 0; i < 400; i++) {
      const g = nextGust(r);
      expect(g.target).toBeGreaterThan(0);
      expect(g.target).toBeLessThanOrEqual(1.05);
      expect(g.hold).toBeGreaterThan(1);
      if (g.target > 0.75) gusts++;
    }
    expect(gusts).toBeGreaterThan(5);
    expect(gusts).toBeLessThan(100);
  });
});

describe("the carpet", () => {
  // a floor with a stair of 0.15-high, 0.6-deep steps going up to the north, like the dais
  const floor = (_x: number, z: number) => (z > -12 ? 0 : z < -16.8 ? 1.2 : 1.2 - Math.floor((z + 16.8) / 0.6 + 1) * 0.15);

  it("lies on the floor, drops down each step in a riser, and stays a continuous strip", () => {
    const g = buildCarpet(floor, 12.9, -14.8);
    const pos = g.getAttribute("position");
    const index = g.getIndex()!;
    expect(index.count % 3).toBe(0);
    expect(pos.count).toBeGreaterThan(100);
    let maxY = 0;
    for (let i = 0; i < pos.count; i++) {
      expect(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i))).toBe(true);
      maxY = Math.max(maxY, pos.getY(i));
      expect(Math.abs(pos.getX(i))).toBeLessThanOrEqual(1.56);
    }
    // it climbs to about the height of the steps it reaches (-14.8 is on the sixth step)
    expect(maxY).toBeGreaterThan(0.5);
    expect(maxY).toBeLessThan(1.3);
    g.dispose();
  });
});
