// The pixels of a stained-glass window's picture: diamond quarries of coloured glass held by dark lead came. Pure arithmetic on arrays (no canvas), so it can be tested and timed
// on its own; glass-texture.ts puts the result on a canvas and draws the medallions over it. Thirty windows are baked at load, the biggest a thousand pixels across, so it has
// to be quick: nothing is allocated per pixel, the pieces are found by squared distance, and the slowly drifting colour field is not rebuilt for every pixel.
export type Rgb = readonly [number, number, number];

export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, 0 to 1, for the slow drift of colour across a pane. The corners of the lattice cell it is in are kept, so stepping along a row costs almost nothing. */
export function makeNoise(seed: number): (x: number, y: number) => number {
  let cx = Number.NaN;
  let cy = Number.NaN;
  let a = 0;
  let b = 0;
  let c = 0;
  let d = 0;
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (xi !== cx || yi !== cy) {
      cx = xi;
      cy = yi;
      a = hash2(xi, yi, seed);
      b = hash2(xi + 1, yi, seed);
      c = hash2(xi, yi + 1, seed);
      d = hash2(xi + 1, yi + 1, seed);
    }
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

export interface GlassBakeSpec {
  /** Pixels across and down. */
  width: number;
  height: number;
  /** The size of a typical piece of glass, in pixels. */
  cell: number;
  seed: number;
  /** The glass's colours from dark to bright (the colour field drifts along them), and the two accent colours a few pieces take. */
  ramp: readonly Rgb[];
  accent: readonly Rgb[];
  lead: Rgb;
}

/**
 * Draws a window's picture, in the manner of the old glaziers: the pane is cut into irregular pieces (Voronoi cells with a jitter, each a different size), every piece
 * is its own glass (a shade from the window's palette, drifting from deep to bright across the pane, lighter at its heart as real glass is, with rolled-glass ripples
 * in it), and the pieces are held by dark lead came. Returns RGBA bytes, row by row from the top.
 */
export function bakeGlass({ width: W, height: H, cell, seed, ramp, accent, lead }: GlassBakeSpec): Uint8ClampedArray<ArrayBuffer> {
  const cols = Math.ceil(W / cell) + 2;
  const rows = Math.ceil(H / cell) + 2;
  // a jittered grid of seeds: each piece's heart (pixels) and a random size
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
  const out = new Uint8ClampedArray(W * H * 4);
  const leadW = Math.max(1.6, cell * 0.075);
  const leadBorder = leadW * 2.1;
  const wide = W / H > 0.5 ? 1 : 0.7;
  const slow = makeNoise(seed);
  const fine = makeNoise(seed + 9);
  const last = ramp.length - 1;
  const total = sx.length;
  const cellOfX = new Int32Array(W);
  for (let x = 0; x < W; x++) cellOfX[x] = Math.floor(x / cell) + 1;
  for (let y = 0; y < H; y++) {
    const cj = Math.floor(y / cell) + 1;
    const v = y / H;
    const sinV = Math.sin(v * Math.PI);
    for (let x = 0; x < W; x++) {
      const ci = cellOfX[x];
      // the nearest two piece-hearts, by squared distance (the root is taken only for those two)
      let d1s = 1e18;
      let d2s = 1e18;
      let best = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const k = (cj + dj) * cols + (ci + di);
          if (k < 0 || k >= total) continue;
          const dx = x - sx[k];
          const dy = y - sy[k];
          const ds = dx * dx + dy * dy;
          if (ds < d1s) {
            d2s = d1s;
            d1s = ds;
            best = k;
          } else if (ds < d2s) d2s = ds;
        }
      }
      const d1 = Math.sqrt(d1s);
      const edge = (Math.sqrt(d2s) - d1) * 0.5;
      const o = (y * W + x) * 4;
      // lead came between the pieces, with a faint bevelled highlight on its upper edge
      const border = Math.min(x, y, W - 1 - x, H - 1 - y);
      if (edge < leadW || border < leadBorder) {
        const hi = edge < leadW * 0.45 && ((x + y) & 1) === 0 ? 14 : 0;
        out[o] = lead[0] + hi;
        out[o + 1] = lead[1] + hi;
        out[o + 2] = lead[2] + hi + 2;
        out[o + 3] = 255;
        continue;
      }
      // the colour field drifts slowly across the pane, brighter toward its middle; each piece is nudged off it
      const u = x / W;
      const drift = slow(u * 3.2 * wide, v * 3.2 * 1.6) * 0.6 + fine(u * 7.1, v * 7.1 * 1.5) * 0.25;
      const heart = Math.max(0, 1 - Math.abs(u - 0.5) * 2.1) * (0.55 + 0.45 * sinV);
      const tint = sv[best];
      let f = 0.18 + drift * 0.9 + heart * 0.28 + (tint - 0.5) * 0.46;
      f = Math.min(0.999, Math.max(0, f));
      let cr: number;
      let cg: number;
      let cb: number;
      if (tint > 0.9) {
        const a = accent[tint > 0.95 ? 0 : 1];
        cr = a[0];
        cg = a[1];
        cb = a[2];
      } else {
        const t = f * last;
        const i0 = Math.floor(t);
        const frac = t - i0;
        const a = ramp[i0];
        const b = ramp[i0 + 1];
        cr = a[0] + (b[0] - a[0]) * frac;
        cg = a[1] + (b[1] - a[1]) * frac;
        cb = a[2] + (b[2] - a[2]) * frac;
      }
      // lighter at the piece's heart, darker toward its edges; rolled-glass ripples and a few bubbles
      const rim = Math.min(1, d1 / (cell * 0.55));
      const shade = 1.18 - 0.4 * rim * rim;
      const ripple = 1 + 0.09 * Math.sin((x * 0.21 + y * 0.13 + tint * 40) * 1.0) * Math.sin(y * 0.17 - x * 0.09 + tint * 17);
      const grain = 0.94 + hash2(x, y, seed + 3) * 0.12;
      const k = shade * ripple * grain;
      out[o] = Math.min(255, cr * k);
      out[o + 1] = Math.min(255, cg * k);
      out[o + 2] = Math.min(255, cb * k);
      out[o + 3] = 255;
    }
  }
  return out;
}
