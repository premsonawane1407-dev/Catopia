import { describe, expect, it } from "vitest";
import type { BufferGeometry } from "three";
import { buildGateGeometries } from "./gate-geometry";
import { LANDING_HEIGHT, gateLayout } from "./layout";

/** One slate is a box: 24 vertices once merged. */
const BOX_VERTICES = 24;

describe("the castle's outside, built in code", () => {
  const gate = gateLayout([79.4, -26.5], 0, 7);
  const built = buildGateGeometries(gate);
  const { keep } = gate;
  // the keep's roof, by its own rule (gate-geometry.ts): two slopes, a course every half unit up each, a slate every half unit along it
  const rise = keep.ridge - keep.height;
  const slopeW = Math.hypot(keep.x + 0.5, rise);
  const courses = Math.round(slopeW / 0.5);
  const roofLength = keep.zFront - keep.zBack + 0.6;
  const slatesPerCourse = Math.max(1, Math.round(roofLength / 0.5));

  it("is made of finite numbers throughout (one stray NaN blanks a whole merged mesh, and its shadow)", () => {
    for (const [name, geometry] of Object.entries(built) as [string, BufferGeometry][]) {
      for (const [attributeName, attribute] of Object.entries(geometry.attributes)) {
        const values = attribute.array as ArrayLike<number>;
        for (let i = 0; i < values.length; i++) if (!Number.isFinite(values[i])) throw new Error(`${name}'s ${attributeName} has a non-finite value at ${i}`);
      }
      if (geometry.getAttribute("position")) expect(geometry.getAttribute("color"), `${name} carries its colours`).toBeDefined();
    }
  });

  it("is the same every time it is built from the same layout", () => {
    const again = buildGateGeometries(gateLayout([79.4, -26.5], 0, 7));
    for (const name of Object.keys(built) as (keyof typeof built)[]) {
      expect(again[name].getAttribute("position")?.count, name).toBe(built[name].getAttribute("position")?.count);
    }
    const first = (g: BufferGeometry) => Array.from((g.getAttribute("position").array as Float32Array).slice(0, 900));
    expect(first(again.slate)).toEqual(first(built.slate));
  });

  it("roofs the keep with single slates, a row of them in every course, not a few long slabs", () => {
    expect(slatesPerCourse).toBeGreaterThan(10);
    expect(courses).toBeGreaterThan(8);
    const boxes = built.slate.getAttribute("position").count / BOX_VERTICES;
    // (the ridge, its crockets and the towers' spires are slate too, so there are more than the roof's own)
    expect(boxes).toBeGreaterThanOrEqual(2 * courses * slatesPerCourse);
  });

  it("stands four chimney stacks on the slopes, each capped above its own spot on the roof", () => {
    const [gx, ground] = gate.origin;
    const base = ground + LANDING_HEIGHT;
    const ang = Math.atan2(rise, keep.x + 0.5);
    const stone = built.stone.getAttribute("position");
    const hasVertexNear = (x: number, y: number, z: number) => {
      for (let i = 0; i < stone.count; i++) if (Math.abs(stone.getX(i) - x) < 1e-3 && Math.abs(stone.getY(i) - y) < 1e-3 && Math.abs(stone.getZ(i) - z) < 1e-3) return true;
      return false;
    };
    const rzFront = keep.zFront - 0.2;
    for (const [side, along] of [[-1, 0.2], [1, 0.34], [-1, 0.62], [1, 0.82]] as const) {
      const x = gx + side * (keep.x + 0.4 - Math.cos(ang) * (0.58 * slopeW));
      const y = base + keep.height - 0.1 + Math.sin(ang) * (0.58 * slopeW);
      const z = rzFront - roofLength * along;
      // the cap is a 1.2-wide slab 2.4 above the foot of the stack, 0.2 thick: its top corner
      expect(hasVertexNear(x + 0.6, y + 2.5, z + 0.6), `the stack at ${side > 0 ? "east" : "west"}, ${Math.round(along * 100)}% along`).toBe(true);
    }
  });
});
