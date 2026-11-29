import { describe, expect, it } from "vitest";
import { ITEMS } from "../progress/items";
import { CATCH_LOOK, reelPath } from "./fishing-gear";
import { REEL_SECONDS } from "./world-fx";

const float = { x: 22, z: -25 };
const cat = { x: 22, y: 0.16, z: -21.3 };

describe("reeling a catch in", () => {
  it("starts at the float, on the water", () => {
    const p = reelPath(0, float, cat);
    expect(p.x).toBeCloseTo(float.x, 6);
    expect(p.z).toBeCloseTo(float.z, 6);
    expect(p.y).toBeCloseTo(0.05, 6);
  });

  it("leaps out of the water first, then swings toward the cat, rising over an arc", () => {
    const leap = reelPath(0.4, float, cat);
    expect(leap.y).toBeGreaterThan(0.3);
    // Still mostly over the water at the top of the leap.
    expect(Math.abs(leap.z - float.z)).toBeLessThan(Math.abs(cat.z - float.z) * 0.2);
    const mid = reelPath(0.85, float, cat);
    expect(mid.z).toBeGreaterThan(float.z);
    expect(mid.z).toBeLessThan(cat.z);
    // Higher half way than at either end of the swing: it flies over, it does not slide.
    expect(mid.y).toBeGreaterThan(reelPath(0.3, float, cat).y * 0.9);
    expect(mid.y).toBeGreaterThan(0.5);
  });

  it("ends hanging above the cat's head, and the line is taut only while it is hauled in", () => {
    const end = reelPath(REEL_SECONDS - 0.05, float, cat);
    expect(end.x).toBeCloseTo(cat.x, 2);
    expect(end.z).toBeCloseTo(cat.z, 2);
    expect(end.y).toBeCloseTo(cat.y + 1.15, 2);
    expect(reelPath(0.5, float, cat).taut).toBe(true);
    expect(reelPath(1.6, float, cat).taut).toBe(false);
  });

  it("never goes below the water or into the sky out of reach, whatever the moment", () => {
    for (let age = 0; age <= REEL_SECONDS + 0.5; age += 0.05) {
      const p = reelPath(age, float, cat);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(cat.y + 2.4);
      expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    }
  });

  it("has a look for every fish and the old boot, a rare glowing one, and sizes that make a bass bigger than a sardine", () => {
    for (const i of ITEMS.filter((x) => x.kind === "fish" || x.kind === "junk")) expect(CATCH_LOOK[i.id], i.id).toBeDefined();
    expect(CATCH_LOOK.moonfish.glow).toBe(true);
    expect(CATCH_LOOK["old-boot"].boot).toBe(true);
    expect(CATCH_LOOK["sea-bass"].size).toBeGreaterThan(CATCH_LOOK.sardine.size);
  });
});
