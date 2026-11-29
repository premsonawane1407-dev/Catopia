import { describe, expect, it } from "vitest";
import { SPARKLE_HEIGHT, buildCollectible } from "./collectible-geometry";
import { collectibleSchema } from "./map/map-schema";

const KINDS = collectibleSchema.shape.kind.options;

describe("things lying about to pick up", () => {
  for (const kind of KINDS) {
    it(`draws a ${kind}: small, resting on the ground, with its glint just above it`, () => {
      const { wood, plain } = buildCollectible({ kind, seed: 3, rotationY: 0.4 });
      const parts = [wood, plain].filter((g) => g.getAttribute("position"));
      expect(parts.length, kind).toBeGreaterThan(0);
      let top = 0;
      for (const g of parts) {
        g.computeBoundingBox();
        expect(g.boundingBox!.min.y, kind).toBeGreaterThan(-0.06);
        expect(Math.max(g.boundingBox!.max.x - g.boundingBox!.min.x, g.boundingBox!.max.z - g.boundingBox!.min.z), kind).toBeLessThan(1);
        top = Math.max(top, g.boundingBox!.max.y);
      }
      // The glint floats a little above the thing, so it is seen and does not hide it.
      expect(SPARKLE_HEIGHT[kind], kind).toBeGreaterThanOrEqual(top);
      expect(SPARKLE_HEIGHT[kind] - top, kind).toBeLessThan(0.4);
    });
  }
});
