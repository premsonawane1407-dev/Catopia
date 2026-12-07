import { describe, expect, it } from "vitest";
import { EMBER, FlameSim, SMOKE, SPARK, type Emitter } from "./flame-sim";

const brazier: Emitter = { x: 2, y: 1, z: -3, width: 0.34, height: 0.95, embers: 8, sparks: 3, smoke: true, seed: 0.37, floorY: 0 };
const candle: Emitter = { x: 0, y: 1.6, z: 0, width: 0.04, height: 0.13, embers: 0, sparks: 0, smoke: false, seed: 0.5, floorY: 0 };
// whole steps, so two runs of the same length are the same number of steps (a float counter would sometimes take one more)
const run = (sim: FlameSim, seconds: number, wind = { x: 0, z: 0 }) => {
  for (let i = 0, n = Math.round(seconds * 60); i < n; i++) sim.advance(1 / 60, wind);
};

describe("flame physics", () => {
  it("makes embers, sparks and smoke for a brazier and none for a candle", () => {
    const sim = new FlameSim([brazier, candle], 1, 3);
    expect(sim.blazing).toBe(11);
    expect(sim.count).toBe(14);
    expect(new FlameSim([candle], 1, 3).count).toBe(0);
    // the cheaper tiers draw fewer
    expect(new FlameSim([brazier], 0.25, 3).count).toBeLessThan(sim.count);
  });

  it("is the same every time from the same seed", () => {
    const a = new FlameSim([brazier], 1, 9);
    const b = new FlameSim([brazier], 1, 9);
    run(a, 3, { x: 0.2, z: 0.1 });
    run(b, 3, { x: 0.2, z: 0.1 });
    expect(Array.from(a.pos)).toEqual(Array.from(b.pos));
    expect(Array.from(a.lean)).toEqual(Array.from(b.lean));
  });

  it("lifts the embers and spreads the smoke up from the fire", () => {
    const sim = new FlameSim([brazier], 1, 5);
    run(sim, 2);
    let rising = 0;
    let embers = 0;
    for (let i = 0; i < sim.blazing; i++) {
      if (sim.state[i * 3 + 2] !== EMBER) continue;
      embers++;
      if (sim.vel[i * 3 + 1] > 0) rising++;
    }
    expect(embers).toBe(8);
    expect(rising).toBeGreaterThanOrEqual(6);
    for (let i = sim.blazing; i < sim.count; i++) {
      expect(sim.pos[i * 3 + 1]).toBeGreaterThan(brazier.y);
      expect(sim.state[i * 3 + 1]).toBeGreaterThan(0.1);
      expect(sim.state[i * 3]).toBeGreaterThanOrEqual(0);
      expect(sim.state[i * 3]).toBeLessThanOrEqual(1);
    }
  });

  it("throws sparks out, lets them fall, and bounces them on the floor without ever letting them through it", () => {
    const sim = new FlameSim([{ ...brazier, embers: 0, sparks: 6, smoke: false }], 1, 11);
    let lowest = Infinity;
    let highest = -Infinity;
    for (let t = 0; t < 8; t += 1 / 60) {
      sim.advance(1 / 60, { x: 0, z: 0 });
      for (let i = 0; i < sim.blazing; i++) {
        expect(sim.state[i * 3 + 2]).toBe(SPARK);
        lowest = Math.min(lowest, sim.pos[i * 3 + 1]);
        highest = Math.max(highest, sim.pos[i * 3 + 1]);
      }
    }
    expect(lowest).toBeGreaterThanOrEqual(brazier.floorY);
    expect(highest).toBeGreaterThan(brazier.y + 0.3);
  });

  it("leans the flame over in a draught, by the spring's own steady lean and toward the side the wind blows, and stands it up again when the air is still", () => {
    // (the flame's own turbulence is the same in every run from one seed, so the draught's share is what differs from a calm run)
    const leanIn = (wind: { x: number; z: number }, seconds = 3) => {
      const sim = new FlameSim([brazier], 1, 1);
      run(sim, seconds, wind);
      return Array.from(sim.lean);
    };
    const calm = leanIn({ x: 0, z: 0 });
    const east = leanIn({ x: 1.2, z: 0 });
    const west = leanIn({ x: -1.2, z: 0 });
    const south = leanIn({ x: 0, z: 1.2 });
    const steady = (3.2 * 1.2) / 34; // push 3.2 per unit of wind against a spring of stiffness 34
    expect(east[0] - calm[0]).toBeCloseTo(steady, 2);
    expect(west[0] - calm[0]).toBeCloseTo(-steady, 2);
    expect(east[1] - calm[1]).toBeCloseTo(0, 6);
    expect(south[1] - calm[1]).toBeCloseTo(steady, 2);
    expect(south[0] - calm[0]).toBeCloseTo(0, 6);
    // a stronger draught leans it further
    expect(leanIn({ x: 2.4, z: 0 })[0] - calm[0]).toBeGreaterThan(east[0] - calm[0] + 0.05);

    // when the wind drops it comes upright again (a few seconds on it is where a calm flame would be)
    const gust = new FlameSim([brazier], 1, 1);
    run(gust, 2, { x: 1.2, z: 0 });
    run(gust, 3);
    expect(gust.lean[0]).toBeCloseTo(leanIn({ x: 0, z: 0 }, 5)[0], 3);
  });

  it("never leans past its limit, however hard the wind blows", () => {
    const sim = new FlameSim([brazier], 1, 1);
    for (let t = 0; t < 4; t += 1 / 60) {
      sim.advance(1 / 60, { x: 40, z: -40 });
      expect(Math.abs(sim.lean[0])).toBeLessThanOrEqual(0.65);
      expect(Math.abs(sim.lean[1])).toBeLessThanOrEqual(0.65);
    }
    expect(sim.lean[0]).toBeCloseTo(0.65, 6);
    expect(sim.lean[1]).toBeCloseTo(-0.65, 6);
  });

  it("pulses faster the smaller the flame is, and the pulse stays bounded", () => {
    const big = new FlameSim([{ ...brazier, width: 0.4 }], 1, 2);
    const small = new FlameSim([{ ...brazier, width: 0.04 }], 1, 2);
    const crossings = (sim: FlameSim) => {
      let n = 0;
      let last = 0;
      for (let t = 0; t < 12; t += 1 / 60) {
        sim.advance(1 / 60, { x: 0, z: 0 });
        expect(Math.abs(sim.puff[0])).toBeLessThanOrEqual(0.5);
        if (last * sim.puff[0] < 0) n++;
        last = sim.puff[0] || last;
      }
      return n;
    };
    expect(crossings(small)).toBeGreaterThan(crossings(big));
    const out = new Float32Array(3);
    big.flameState(out);
    expect(Number.isFinite(out[0] + out[1] + out[2])).toBe(true);
  });

  it("makes smoke as wide as the flame is, gives each wisp its own seed, and starts a wisp over once it has thinned to nothing", () => {
    const big = new FlameSim([brazier], 1, 4);
    const small = new FlameSim([{ ...brazier, width: 0.05 }], 1, 4);
    // longer than any wisp lives (4.4 s), so every one has been started over at least once
    run(big, 6);
    run(small, 6);
    for (let i = big.blazing; i < big.count; i++) {
      const seed = big.state[i * 3 + 2];
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThan(1);
      expect(big.state[i * 3]).toBeGreaterThanOrEqual(0);
      expect(big.state[i * 3]).toBeLessThan(1);
      expect(big.state[i * 3 + 1]).toBeCloseTo(brazier.width * 1.5, 6);
      expect(small.state[i * 3 + 1]).toBeCloseTo(0.16, 6);
    }
    const seeds = new Set(Array.from({ length: big.count - big.blazing }, (_, k) => big.state[(big.blazing + k) * 3 + 2]));
    expect(seeds.size).toBe(big.count - big.blazing);
    expect(EMBER).not.toBe(SPARK);
    expect(SMOKE).not.toBe(SPARK);
  });
});
