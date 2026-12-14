import { describe, expect, it } from "vitest";
import { bakeGlass, hash2, makeNoise, type GlassBakeSpec, type Rgb } from "./glass-bake";

// The straightforward version the bake was made quick from (the first one written, kept here as the reference): a distance with a root for each of nine neighbours, a
// colour array made for every pixel, and the value noise rebuilt from four hashes each time it is asked. The quick version has to draw exactly the same picture.
function noise2(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function reference({ width: W, height: H, cell, seed, ramp, accent, lead }: GlassBakeSpec): Uint8ClampedArray {
  const cols = Math.ceil(W / cell) + 2;
  const rows = Math.ceil(H / cell) + 2;
  const sx = new Float32Array(cols * rows);
  const sy = new Float32Array(cols * rows);
  const sv = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      sx[k] = (i - 1 + 0.12 + hash2(i, j, seed) * 0.76) * cell;
      sy[k] = (j - 1 + 0.12 + hash2(i, j, seed + 1) * 0.76) * cell;
      sv[k] = hash2(i, j, seed + 2);
    }
  }
  const d = new Uint8ClampedArray(W * H * 4);
  const leadW = Math.max(1.6, cell * 0.075);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ci = Math.floor(x / cell) + 1;
      const cj = Math.floor(y / cell) + 1;
      let d1 = 1e9;
      let d2 = 1e9;
      let best = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const k = (cj + dj) * cols + (ci + di);
          if (k < 0 || k >= sx.length) continue;
          const dx = x - sx[k];
          const dy = y - sy[k];
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            best = k;
          } else if (dist < d2) d2 = dist;
        }
      }
      const edge = (d2 - d1) * 0.5;
      const o = (y * W + x) * 4;
      const border = Math.min(x, y, W - 1 - x, H - 1 - y);
      const inLead = edge < leadW || border < leadW * 2.1;
      if (inLead) {
        const hi = edge < leadW * 0.45 && ((x + y) & 1) === 0 ? 14 : 0;
        d[o] = lead[0] + hi;
        d[o + 1] = lead[1] + hi;
        d[o + 2] = lead[2] + hi + 2;
        d[o + 3] = 255;
        continue;
      }
      const u = x / W;
      const v = y / H;
      const drift = noise2(u * 3.2 * (W / H > 0.5 ? 1 : 0.7), v * 3.2 * 1.6, seed) * 0.6 + noise2(u * 7.1, v * 7.1 * 1.5, seed + 9) * 0.25;
      const heart = Math.max(0, 1 - Math.abs(u - 0.5) * 2.1) * (0.55 + 0.45 * Math.sin(v * Math.PI));
      let f = 0.18 + drift * 0.9 + heart * 0.28 + (sv[best] - 0.5) * 0.46;
      f = Math.min(0.999, Math.max(0, f));
      let c: [number, number, number];
      if (sv[best] > 0.9) c = [...accent[sv[best] > 0.95 ? 0 : 1]] as [number, number, number];
      else {
        const t = f * (ramp.length - 1);
        const i0 = Math.floor(t);
        const frac = t - i0;
        const a = ramp[i0];
        const b = ramp[i0 + 1];
        c = [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, a[2] + (b[2] - a[2]) * frac];
      }
      const rim = Math.min(1, d1 / (cell * 0.55));
      const shade = 1.18 - 0.4 * rim * rim;
      const ripple = 1 + 0.09 * Math.sin((x * 0.21 + y * 0.13 + sv[best] * 40) * 1.0) * Math.sin(y * 0.17 - x * 0.09 + sv[best] * 17);
      const grain = 0.94 + hash2(x, y, seed + 3) * 0.12;
      const k = shade * ripple * grain;
      d[o] = Math.min(255, c[0] * k);
      d[o + 1] = Math.min(255, c[1] * k);
      d[o + 2] = Math.min(255, c[2] * k);
      d[o + 3] = 255;
    }
  }
  return d;
}

const RAMP: Rgb[] = [
  [23, 42, 99],
  [42, 95, 196],
  [94, 154, 230],
  [156, 202, 255],
  [217, 235, 255],
];
const ACCENT: Rgb[] = [
  [210, 138, 28],
  [190, 90, 24],
];
const LEAD: Rgb = [11, 10, 14];

const spec = (width: number, height: number, seed: number, cell: number): GlassBakeSpec => ({ width, height, cell, seed, ramp: RAMP, accent: ACCENT, lead: LEAD });

describe("the stained glass's pixels", () => {
  // a tall lancet (narrower than half its height, the case the colour field is squeezed for), a wide pane, and one the size of the great window
  for (const [name, s] of [
    ["a tall lancet", spec(150, 455, 3 * 13 + 5, 44)],
    ["a wide pane", spec(400, 300, 7 * 13 + 5, 44)],
    ["the great window's size", spec(700, 900, 11 * 13 + 5, 44)],
    ["a small gate slit at the lowest cell size", spec(96, 330, 5, 18)],
  ] as const) {
    it(`draws ${name} exactly as the straightforward version does`, () => {
      const fast = bakeGlass(s);
      const slow = reference(s);
      expect(fast.length).toBe(s.width * s.height * 4);
      let different = 0;
      for (let i = 0; i < slow.length; i++) if (fast[i] !== slow[i]) different++;
      expect(different).toBe(0);
    });
  }

  it("is the same picture every time (no randomness beyond the seed) and a different one for another seed", () => {
    const s = spec(120, 300, 99, 30);
    expect(Array.from(bakeGlass(s))).toEqual(Array.from(bakeGlass(s)));
    const other = bakeGlass({ ...s, seed: 100 });
    expect(Array.from(other)).not.toEqual(Array.from(bakeGlass(s)));
  });

  it("is lead all round the edge, and every pixel is opaque", () => {
    const s = spec(150, 300, 41, 40);
    const out = bakeGlass(s);
    for (let i = 3; i < out.length; i += 4) expect(out[i]).toBe(255);
    // the outermost ring: dark lead (a few levels brighter at most, for the bevelled highlight)
    for (let x = 0; x < s.width; x++) for (const y of [0, s.height - 1]) expect(out[(y * s.width + x) * 4]).toBeLessThan(30);
    for (let y = 0; y < s.height; y++) for (const x of [0, s.width - 1]) expect(out[(y * s.width + x) * 4]).toBeLessThan(30);
  });

  it("has glass of every colour in it, not only lead: the middle of the pane is bright, coloured glass", () => {
    const s = spec(200, 400, 17, 44);
    const out = bakeGlass(s);
    let lit = 0;
    for (let i = 0; i < out.length; i += 4) if (out[i] + out[i + 1] + out[i + 2] > 150) lit++;
    expect(lit / (s.width * s.height)).toBeGreaterThan(0.5);
  });

  it("makes value noise that stays within 0 to 1, and gives the same value whether or not the lattice cell was just visited", () => {
    const n = makeNoise(7);
    const m = makeNoise(7);
    for (let i = 0; i < 400; i++) {
      const x = i * 0.137;
      const y = (i % 23) * 0.311;
      const v = n(x, y);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      // the fresh one has never seen this cell; the other has been walking along
      expect(makeNoise(7)(x, y)).toBe(v);
      expect(m(x, y)).toBe(v);
    }
  });
});
