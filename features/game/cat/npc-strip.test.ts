import { describe, expect, it } from "vitest";
import { CAT_FRAME_H, CAT_FRAME_W, CLIPS } from "./clips";
import { drawStripPixels, stripFrame } from "./npc-strip";

const opaque = (rgba: Uint8ClampedArray, frame: number, width: number) => {
  let n = 0;
  for (let y = 0; y < CAT_FRAME_H; y++) for (let x = 0; x < CAT_FRAME_W; x++) if (rgba[(y * width + frame * CAT_FRAME_W + x) * 4 + 3] > 0) n++;
  return n;
};

describe("a character cat's strip of frames", () => {
  const strip = drawStripPixels("storm", 2, "sit");

  it("holds every frame of the sitting loop side by side, each with a cat in it", () => {
    expect(strip.frames).toBe(CLIPS.sit.frames);
    const width = strip.frames * CAT_FRAME_W;
    expect(strip.color.length).toBe(width * CAT_FRAME_H * 4);
    expect(strip.normal.length).toBe(strip.color.length);
    for (let f = 0; f < strip.frames; f++) expect(opaque(strip.color, f, width), `frame ${f}`).toBeGreaterThan(300);
  });

  it("is drawn the same way every time, and differently for another coat", () => {
    expect(drawStripPixels("storm", 2, "sit").color).toEqual(strip.color);
    expect(drawStripPixels("tuxedo", 2, "sit").color).not.toEqual(strip.color);
  });

  it("plays the breathing loop with a blink now and then, never past the last frame", () => {
    const seen = new Set<number>();
    for (let t = 0; t < 12; t += 0.05) seen.add(stripFrame(t, 1.3, strip.frames));
    expect([...seen].every((f) => f >= 0 && f < strip.frames)).toBe(true);
    expect(seen.size).toBeGreaterThan(2);
  });
});
