// The player no longer makes nearby scenery dither away. Keep the old helper inert while its call sites are removed over time.
import { MeshStandardMaterial } from "three";
import { describe, expect, it } from "vitest";
import { seeThroughCat } from "./see-through";

const OPTIONS = { near: 0.9, far: 2.4, amount: 0.92, key: "test-see-through" } as const;

describe("seeThroughCat", () => {
  it("leaves a scenery material fully opaque and its shader unchanged", () => {
    const material = new MeshStandardMaterial();
    const compileBefore = material.onBeforeCompile;
    const keyBefore = material.customProgramCacheKey();
    seeThroughCat(material, [0, 0, 0], OPTIONS);
    expect(material.onBeforeCompile).toBe(compileBefore);
    expect(material.customProgramCacheKey()).toBe(keyBefore);
  });
});
