import { describe, expect, it } from "vitest";
import { ClothSim, UNSEEN_GRACE_FRAMES, isWatched } from "./cloth-sim";

const hang = (sim: ClothSim, seconds: number, wind = { x: 0, z: 0 }, balls: { x: number; y: number; z: number; r: number }[] = []) => {
  for (let i = 0, n = Math.round(seconds * 60); i < n; i++) sim.advance(1 / 60, wind, balls);
};

describe("cloth", () => {
  it("hangs from its rod: the top row stays put, the hem comes to rest straight below it, the length is kept", () => {
    const sim = new ClothSim(8, 20, 1.2, 4, { iterations: 4 });
    hang(sim, 6);
    for (let c = 0; c <= 8; c++) {
      const i = c * 3;
      expect(sim.pos[i + 1]).toBeCloseTo(0, 6);
    }
    const hem = (20 * 9 + 4) * 3;
    expect(sim.pos[hem + 1]).toBeLessThan(-3.7);
    expect(sim.pos[hem + 1]).toBeGreaterThan(-4.15);
    expect(sim.hemSwing()).toBeLessThan(0.08);
  });

  it("is blown out by a draught, more by a stronger one, and never goes behind the wall", () => {
    const gentle = new ClothSim(8, 20, 1.2, 4);
    const strong = new ClothSim(8, 20, 1.2, 4);
    hang(gentle, 4, { x: 0, z: 0.6 });
    hang(strong, 4, { x: 0, z: 2.4 });
    expect(strong.hemSwing()).toBeGreaterThan(gentle.hemSwing());
    expect(strong.hemSwing()).toBeGreaterThan(0.15);
    for (let i = 0; i < strong.count; i++) expect(strong.pos[i * 3 + 2]).toBeGreaterThanOrEqual(0.02 - 1e-6);
    const behind = new ClothSim(8, 20, 1.2, 4);
    hang(behind, 4, { x: 0, z: -3 });
    for (let i = 0; i < behind.count; i++) expect(behind.pos[i * 3 + 2]).toBeGreaterThanOrEqual(0.02 - 1e-6);
  });

  it("is pushed aside by a ball, and swings back when it has gone", () => {
    const sim = new ClothSim(10, 16, 1.6, 3.2);
    const ball = { x: 0, y: -2.9, z: 0.1, r: 0.4 };
    hang(sim, 3, { x: 0, z: 0 }, [ball]);
    for (let i = 0; i < sim.count; i++) {
      const d = Math.hypot(sim.pos[i * 3] - ball.x, sim.pos[i * 3 + 1] - ball.y, sim.pos[i * 3 + 2] - ball.z);
      expect(d).toBeGreaterThan(ball.r - 0.06);
    }
    expect(sim.hemSwing()).toBeGreaterThan(0.1);
    hang(sim, 8);
    expect(sim.hemSwing()).toBeLessThan(0.1);
  });

  it("is the same every time, and the normals face out of the wall when it hangs", () => {
    const a = new ClothSim(6, 10, 1, 2);
    const b = new ClothSim(6, 10, 1, 2);
    hang(a, 2, { x: 0.3, z: 0.8 });
    hang(b, 2, { x: 0.3, z: 0.8 });
    expect(Array.from(a.pos)).toEqual(Array.from(b.pos));
    const calm = new ClothSim(6, 10, 1, 2);
    hang(calm, 3);
    const n = new Float32Array(calm.count * 3);
    calm.normals(n);
    for (let i = 0; i < calm.count; i++) {
      expect(n[i * 3 + 2]).toBeGreaterThan(0.9);
      expect(Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2])).toBeCloseTo(1, 4);
    }
  });
});

describe("which cloth is worth simulating", () => {
  it("simulates a cloth that was drawn this frame or a few frames ago, and stops once it has been out of sight for longer than the grace", () => {
    expect(isWatched(100, 100)).toBe(true);
    expect(isWatched(100, 100 + UNSEEN_GRACE_FRAMES)).toBe(true);
    expect(isWatched(100, 100 + UNSEEN_GRACE_FRAMES + 1)).toBe(false);
    expect(isWatched(100, 5000)).toBe(false);
  });

  it("treats a cloth that has never been drawn as watched for the first frames, so every cloth is simulated while the scene is still starting", () => {
    expect(isWatched(0, 1)).toBe(true);
    expect(isWatched(0, UNSEEN_GRACE_FRAMES)).toBe(true);
    expect(isWatched(0, UNSEEN_GRACE_FRAMES + 1)).toBe(false);
  });

  it("follows a cloth that leaves the view and comes back: simulated while seen and for the grace after, idle in between, simulated again from the frame it is drawn", () => {
    let drawn = 0;
    const simulated: number[] = [];
    for (let frame = 1; frame <= 120; frame++) {
      if (frame <= 10 || frame >= 100) drawn = frame; // in view for the first ten frames, out of it, and back in from frame 100
      if (isWatched(drawn, frame)) simulated.push(frame);
    }
    const first = Array.from({ length: 10 + UNSEEN_GRACE_FRAMES }, (_, i) => i + 1);
    const again = Array.from({ length: 21 }, (_, i) => 100 + i);
    expect(simulated).toEqual([...first, ...again]);
  });
});
