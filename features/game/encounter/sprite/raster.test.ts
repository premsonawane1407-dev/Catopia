import { describe, expect, it } from "vitest";
import { mixColor, PixelBuffer } from "./raster";

describe("the pixel painter", () => {
  it("fills a square polygon exactly, by pixel centres", () => {
    const b = new PixelBuffer(16, 16);
    b.beginPart();
    b.polygon([4, 4, 10, 4, 10, 8, 4, 8]);
    b.endPart({ base: 0xff0000, line: null });
    let count = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (b.solid(x, y)) count++;
    expect(count).toBe(6 * 4);
    expect(b.solid(4, 4)).toBe(true);
    expect(b.solid(9, 7)).toBe(true);
    expect(b.solid(10, 7)).toBe(false);
  });

  it("draws a one pixel dark outline just outside a part, over what is beneath", () => {
    const b = new PixelBuffer(16, 16);
    b.beginPart();
    b.polygon([4, 4, 10, 4, 10, 10, 4, 10]);
    b.endPart({ base: 0xffffff, line: 0x000010 });
    expect(b.solid(3, 6)).toBe(true);
    expect(b.data[(6 * 16 + 3) * 4 + 2]).toBe(0x10);
    expect(b.solid(2, 6)).toBe(false);
  });

  it("shades a lit edge upper left and a shaded edge lower right", () => {
    const b = new PixelBuffer(24, 24);
    b.beginPart();
    b.polygon([4, 4, 16, 4, 16, 16, 4, 16]);
    b.endPart({ base: 0x808080, light: 0xffffff, shade: 0x202020, line: null });
    const px = (x: number, y: number) => b.data[(y * 24 + x) * 4];
    expect(px(4, 8)).toBe(0xff);
    expect(px(8, 4)).toBe(0xff);
    expect(px(15, 8)).toBe(0x20);
    expect(px(8, 15)).toBe(0x20);
    expect(px(9, 9)).toBe(0x80);
  });

  it("a capsule covers both ends and the span between and nothing far away", () => {
    const b = new PixelBuffer(40, 20);
    b.beginPart();
    b.capsule(6, 10, 30, 10, 3, 3);
    b.endPart({ base: 0xaaaaaa, line: null });
    for (const x of [4, 6, 18, 30, 32]) expect(b.solid(x, 10), `x ${x}`).toBe(true);
    expect(b.solid(18, 4)).toBe(false);
    expect(b.solid(36, 10)).toBe(false);
  });

  it("an ellipse and a rotated ellipse are filled and different", () => {
    const a = new PixelBuffer(30, 30);
    a.beginPart();
    a.ellipse(15, 15, 10, 3);
    a.endPart({ base: 0xffffff, line: null });
    const c = new PixelBuffer(30, 30);
    c.beginPart();
    c.ellipse(15, 15, 10, 3, Math.PI / 2);
    c.endPart({ base: 0xffffff, line: null });
    expect(a.solid(23, 15)).toBe(true);
    expect(a.solid(15, 22)).toBe(false);
    expect(c.solid(15, 22)).toBe(true);
    expect(c.solid(23, 15)).toBe(false);
  });

  it("is deterministic and clears completely", () => {
    const draw = (b: PixelBuffer) => {
      b.beginPart();
      b.polygon([2, 2, 20, 5, 12, 18]);
      b.capsule(5, 25, 25, 5, 2, 4);
      b.endPart({ base: 0x445566, light: 0x99aacc, shade: 0x112233, depth: 2 });
      b.silhouette(0x000000);
    };
    const a = new PixelBuffer(32, 32);
    const c = new PixelBuffer(32, 32);
    draw(a);
    draw(c);
    expect(Array.from(a.data)).toEqual(Array.from(c.data));
    a.clear();
    expect(a.bounds()).toBeNull();
  });

  it("finds the bounds of what was painted and mixes colours", () => {
    const b = new PixelBuffer(20, 20);
    b.pixel(3, 4, 0xffffff);
    b.pixel(12, 9, 0xffffff);
    expect(b.bounds()).toEqual({ x0: 3, y0: 4, x1: 12, y1: 9 });
    expect(mixColor(0x000000, 0xffffff, 0.5)).toBe(0x808080);
  });
});
