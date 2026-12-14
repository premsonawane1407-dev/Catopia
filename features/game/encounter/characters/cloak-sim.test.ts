import { describe, expect, it } from "vitest";
import { CapeSim, type Sphere } from "./cloak-sim";

const anchorsAt = (cols: number, x: number, y: number, z: number, width: number): Float32Array => {
  const a = new Float32Array((cols + 1) * 3);
  for (let c = 0; c <= cols; c++) a.set([x + (c / cols - 0.5) * width, y, z], c * 3);
  return a;
};

const run = (sim: CapeSim, seconds: number, anchors: Float32Array, wind: [number, number, number] = [0, 0, 0], spheres: Sphere[] = []) => {
  for (let i = 0; i < seconds * 60; i++) sim.step(1 / 60, anchors, wind, spheres);
};

describe("the cape simulation", () => {
  it("hangs from its pinned top row, below it, without stretching", () => {
    const sim = new CapeSim(5, 6, 0.4, 0.8, 0.7);
    const a = anchorsAt(5, 0, 1.2, -0.1, 0.4);
    sim.reset(a);
    run(sim, 2, a);
    for (let c = 0; c <= 5; c++) expect(sim.pos[c * 3 + 1]).toBeCloseTo(1.2, 5);
    const bottom = sim.pos[(6 * 6 + 2) * 3 + 1];
    expect(bottom).toBeLessThan(1.2 - 0.55);
    expect(sim.maxStretch()).toBeLessThan(0.12);
  });

  it("is pulled along behind a moving anchor and settles back under it", () => {
    const sim = new CapeSim(4, 5, 0.3, 0.6, 0.6);
    let a = anchorsAt(4, 0, 1, 0, 0.3);
    sim.reset(a);
    for (let i = 0; i < 90; i++) {
      a = anchorsAt(4, 0, 1, i * 0.1, 0.3); // 6 units a second, forward
      sim.step(1 / 60, a, [0, 0, -6], []);
    }
    const bottomZ = sim.pos[(5 * 5 + 2) * 3 + 2];
    expect(bottomZ).toBeLessThan(a[2] - 0.15);
    run(sim, 3, a);
    expect(Math.abs(sim.pos[(5 * 5 + 2) * 3 + 2] - a[2])).toBeLessThan(0.2);
  });

  it("is pushed out of a sphere that is in its way, so it drapes over the body", () => {
    const sim = new CapeSim(4, 5, 0.3, 0.5, 0.6);
    const a = anchorsAt(4, 0, 1.2, 0.12, 0.3);
    const ball: Sphere = { x: 0, y: 1, z: 0, r: 0.2 };
    sim.reset(a);
    run(sim, 2, a, [0, 0, 0], [ball]);
    for (let i = 5; i < sim.count; i++) {
      const d = Math.hypot(sim.pos[i * 3] - ball.x, sim.pos[i * 3 + 1] - ball.y, sim.pos[i * 3 + 2] - ball.z);
      expect(d).toBeGreaterThan(ball.r - 0.02);
    }
  });

  it("does not sink below the floor", () => {
    const sim = new CapeSim(4, 6, 0.3, 0.6, 1.4, { floorY: 0.02 });
    const a = anchorsAt(4, 0, 0.8, 0, 0.3);
    sim.reset(a);
    run(sim, 2, a);
    for (let i = 0; i < sim.count; i++) expect(sim.pos[i * 3 + 1]).toBeGreaterThanOrEqual(0.0199);
  });

  it("stays finite and joined through a violent teleport of its anchors", () => {
    const sim = new CapeSim(5, 6, 0.4, 0.8, 0.7);
    sim.reset(anchorsAt(5, 0, 1.2, 0, 0.4));
    for (let i = 0; i < 120; i++) sim.step(1 / 60, anchorsAt(5, i % 2 ? 8 : -8, 1.2, 0, 0.4), [3, 0, 3], []);
    for (const v of sim.pos) expect(Number.isFinite(v)).toBe(true);
    run(sim, 3, anchorsAt(5, 0, 1.2, 0, 0.4));
    expect(sim.maxStretch()).toBeLessThan(0.2);
  });

  it("takes the same steps whatever the frame rate", () => {
    const a = anchorsAt(4, 0, 1, 0, 0.3);
    const slow = new CapeSim(4, 5, 0.3, 0.6, 0.6);
    const fast = new CapeSim(4, 5, 0.3, 0.6, 0.6);
    slow.reset(a);
    fast.reset(a);
    for (let i = 0; i < 30; i++) slow.step(1 / 30, a, [1, 0, 0], []);
    for (let i = 0; i < 60; i++) fast.step(1 / 60, a, [1, 0, 0], []);
    for (let i = 0; i < slow.pos.length; i++) expect(Math.abs(slow.pos[i] - fast.pos[i])).toBeLessThan(2e-3);
  });
});
