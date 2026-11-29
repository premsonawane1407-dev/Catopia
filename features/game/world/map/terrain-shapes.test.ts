import { describe, expect, it } from "vitest";
import { mapSchema } from "./map-schema";
import { noise2, pathSamples, smoothCurve, strokeShape } from "./terrain-shapes";

const stroke = (shape: Record<string, unknown>) => mapSchema.shape.terrain.parse({ size: [10, 10], surface: "grass", repeat: 3, cell: 0.5, paint: [{ surface: "water", ...shape }] }).paint[0];

describe("smooth curves", () => {
  it("pass through every control point and interpolate the width too", () => {
    const points = [[0, 0, 2], [4, 0, 4], [8, 3, 6]];
    const samples = smoothCurve(points, false, 10);
    expect(samples[0]).toEqual([0, 0, 2]);
    expect(samples[10][0]).toBeCloseTo(4, 9);
    expect(samples[10][2]).toBeCloseTo(4, 9);
    expect(samples[samples.length - 1]).toEqual([8, 3, 6]);
    // The width never leaves the range of its control points on this gentle curve.
    for (const s of samples) {
      expect(s[2]).toBeGreaterThanOrEqual(1.9);
      expect(s[2]).toBeLessThanOrEqual(6.1);
    }
  });

  it("close up into a loop when asked", () => {
    const loop = smoothCurve([[0, 0], [4, 0], [4, 4], [0, 4]], true, 8);
    expect(loop).toHaveLength(32);
    // A closed curve through the corners of a square stays near it.
    for (const [x, z] of loop) {
      expect(x).toBeGreaterThan(-1);
      expect(x).toBeLessThan(5);
      expect(z).toBeGreaterThan(-1);
      expect(z).toBeLessThan(5);
    }
  });
});

describe("the edge noise", () => {
  it("is repeatable and stays between -1 and 1", () => {
    let lowest = Infinity;
    let highest = -Infinity;
    for (let i = 0; i < 4000; i++) {
      const x = ((i * 37) % 200) / 7 - 14;
      const z = ((i * 91) % 300) / 11 - 14;
      const v = noise2(x, z);
      expect(noise2(x, z)).toBe(v);
      lowest = Math.min(lowest, v);
      highest = Math.max(highest, v);
    }
    expect(lowest).toBeGreaterThanOrEqual(-1);
    expect(highest).toBeLessThanOrEqual(1);
    // It really varies.
    expect(highest - lowest).toBeGreaterThan(0.8);
  });
});

describe("path strokes (a canal that widens)", () => {
  const canal = stroke({ path: { points: [[0, -4, 2], [0, 0, 2], [0, 4, 4]], wobble: 0 } });
  const shape = strokeShape(canal);

  it("cover the strip along the curve, wider where it is wider", () => {
    expect(shape.has(0, -2)).toBe(true);
    expect(shape.has(0.9, -2)).toBe(true);
    expect(shape.has(1.3, -2)).toBe(false);
    // At the wide end the strip is four wide.
    expect(shape.has(1.8, 4)).toBe(true);
    expect(shape.has(2.5, 4)).toBe(false);
    expect(shape.has(0, 8)).toBe(false);
  });

  it("know their bounding box, which holds everything they cover", () => {
    for (let x = shape.minX - 1; x <= shape.maxX + 1; x += 0.25) {
      for (let z = shape.minZ - 1; z <= shape.maxZ + 1; z += 0.25) {
        if (shape.has(x, z)) {
          expect(x).toBeGreaterThanOrEqual(shape.minX);
          expect(x).toBeLessThanOrEqual(shape.maxX);
          expect(z).toBeGreaterThanOrEqual(shape.minZ);
          expect(z).toBeLessThanOrEqual(shape.maxZ);
        }
      }
    }
  });

  it("wobble the edge a little, never the middle, and the same way every time", () => {
    const wobbly = strokeShape(stroke({ path: { points: [[0, -6, 4], [0, 6, 4]], wobble: 0.4 } }));
    let wiggle = 0;
    for (let z = -5; z <= 5; z += 0.25) {
      // 1.4 from the middle of a strip 4 wide (2 each side): inside even with the edge pushed 0.4. 2.6: outside.
      expect(wobbly.has(1.4, z)).toBe(true);
      expect(wobbly.has(-1.4, z)).toBe(true);
      expect(wobbly.has(2.6, z)).toBe(false);
      expect(wobbly.has(0, z)).toBe(true);
      // Somewhere along the edge the shore is not where a straight strip would have it.
      if (wobbly.has(2.15, z) || !wobbly.has(1.85, z)) wiggle++;
    }
    expect(wiggle).toBeGreaterThan(2);
    const again = strokeShape(stroke({ path: { points: [[0, -6, 4], [0, 6, 4]], wobble: 0.4 } }));
    for (let z = -5; z <= 5; z += 0.5) expect(again.has(2, z)).toBe(wobbly.has(2, z));
  });

  it("sample a curve whose ends are its first and last points", () => {
    const samples = pathSamples([[0, 0, 1], [3, 3, 2]]);
    expect(samples[0]).toEqual([0, 0, 1]);
    expect(samples[samples.length - 1]).toEqual([3, 3, 2]);
  });
});

describe("blob strokes (a lawn, a landing)", () => {
  const lawn = strokeShape(stroke({ blob: { points: [[-3, -3], [3, -3], [3, 3], [-3, 3]], wobble: 0 } }));

  it("cover the inside of the smooth outline, with rounded corners", () => {
    expect(lawn.has(0, 0)).toBe(true);
    expect(lawn.has(2.5, 0)).toBe(true);
    expect(lawn.has(4, 0)).toBe(false);
    // The corner of a smooth outline through four points is cut off a little.
    expect(lawn.has(3.05, 3.05)).toBe(false);
    expect(lawn.minX).toBeLessThanOrEqual(-3);
    expect(lawn.maxX).toBeGreaterThanOrEqual(3);
  });
});

describe("the schema", () => {
  it("accepts a path or a blob as a shape, and still refuses a stroke with none", () => {
    expect(() => stroke({ path: { points: [[0, 0, 1], [1, 1, 1]] } })).not.toThrow();
    expect(() => stroke({ blob: { points: [[0, 0], [1, 0], [0, 1]] } })).not.toThrow();
    expect(() => stroke({})).toThrow();
    expect(() => stroke({ path: { points: [[0, 0, 1]] } })).toThrow();
  });
});
