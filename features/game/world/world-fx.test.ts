import { describe, expect, it } from "vitest";
import { createWorldFx, easeRide, pointAlong } from "./world-fx";

describe("a route to ride along", () => {
  const route: [number, number][] = [[0, 0], [10, 0], [10, 10]];

  it("starts at the first point and ends at the last", () => {
    expect(pointAlong(route, 0)).toMatchObject({ x: 0, z: 0 });
    expect(pointAlong(route, 1)).toMatchObject({ x: 10, z: 10 });
  });

  it("goes by length: half way is at the corner of an even L, and the heading turns with it", () => {
    const mid = pointAlong(route, 0.5);
    expect(mid.x).toBeCloseTo(10, 9);
    expect(mid.z).toBeCloseTo(0, 9);
    // Along +x the boat faces +x (heading 0); along +z it turns a quarter.
    expect(pointAlong(route, 0.25).heading).toBeCloseTo(0, 9);
    expect(pointAlong(route, 0.75).heading).toBeCloseTo(-Math.PI / 2, 9);
  });

  it("stays on the route for any fraction, and copes with one point or a repeated one", () => {
    expect(pointAlong(route, -3)).toMatchObject({ x: 0, z: 0 });
    expect(pointAlong(route, 9)).toMatchObject({ x: 10, z: 10 });
    expect(pointAlong([[2, 3]], 0.5)).toMatchObject({ x: 2, z: 3 });
    expect(pointAlong([[1, 1], [1, 1], [3, 1]], 0.5).x).toBeCloseTo(2, 9);
  });

  it("eases in and out: slow at both ends, never outside 0 to 1", () => {
    expect(easeRide(0)).toBe(0);
    expect(easeRide(1)).toBe(1);
    expect(easeRide(0.1)).toBeLessThan(0.1);
    expect(easeRide(0.9)).toBeGreaterThan(0.9);
    expect(easeRide(-1)).toBe(0);
    expect(easeRide(2)).toBe(1);
  });
});

describe("the world's effects", () => {
  it("starts with nothing going on", () => {
    expect(createWorldFx()).toMatchObject({ fishing: { active: false, phase: "idle" }, crumbs: null, rideRequest: null, ride: null });
  });
});
