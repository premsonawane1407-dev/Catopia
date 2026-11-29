import { describe, expect, it } from "vitest";
import { presetAtHour } from "./day-clock";
import { applyMood } from "./time-presets";
import { makePlanksTexture } from "./ground-textures";

describe("how a closed place is lit", () => {
  it("leaves the open air to the time of day", () => {
    const look = presetAtHour(13);
    const copy = structuredClone(look);
    applyMood(look, "outdoor");
    expect(look).toEqual(copy);
  });

  it("gives a room the same warm lamplight at noon and at midnight", () => {
    const noon = presetAtHour(12);
    const midnight = presetAtHour(0);
    applyMood(noon, "indoor");
    applyMood(midnight, "indoor");
    // Everything but the name of the hour (the label is left as it was).
    expect({ ...noon, label: "" }).toEqual({ ...midnight, label: "" });
    // Warm and dim: a brown-dark background, a strong lamp, a weak sun, no fireflies.
    expect(noon.background).toBe("#2a1c15");
    expect(noon.lanternIntensity).toBeGreaterThan(4);
    expect(noon.sunIntensity).toBeLessThan(1);
    expect(noon.fireflies).toBe(0);
  });

  it("gives a cave a blue gloom with glowing things, and fireflies", () => {
    const look = presetAtHour(12);
    applyMood(look, "cave");
    expect(look.background).toBe("#091022");
    expect(look.sunIntensity).toBeLessThan(0.2);
    expect(look.fireflies).toBe(1);
    expect(look.lanternColor).toBe("#8fe8ff");
  });

  it("can be undone by the next frame's time of day (the look is rewritten each frame, so nothing sticks)", () => {
    const look = presetAtHour(12);
    applyMood(look, "cave");
    Object.assign(look, presetAtHour(12));
    expect(look).toEqual(presetAtHour(12));
  });
});

describe("the floorboards texture", () => {
  it("is a tile of honey-brown boards with dark gaps, all the same every time", () => {
    const a = makePlanksTexture();
    const b = makePlanksTexture();
    const pixels = (a.image as { data: Uint8ClampedArray }).data;
    expect(pixels.length).toBe(128 * 128 * 4);
    expect(Array.from(pixels)).toEqual(Array.from((b.image as { data: Uint8ClampedArray }).data));
    let dark = 0;
    let warm = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] < 90) dark++;
      if (pixels[i] > 120 && pixels[i] > pixels[i + 2] + 40) warm++;
    }
    expect(dark).toBeGreaterThan(300);
    expect(warm).toBeGreaterThan(8000);
  });
});
