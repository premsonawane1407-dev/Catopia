// The look of the Forgotten Kingdom (first drawn for the Gloomwhisk Castle it replaced): its own set of surface textures, drawn in code, smooth and realistic where the village's are chunky pixel
// art. Each one is built the way a texture artist builds one: a height map (blocks, slabs, pebbles, strata, grain), lit from the top left to
// give it relief, then coloured from a palette with large, medium and fine variation, stains, lichen, moss, chips and cracks. They are 256
// texels square, seamless, and filtered smoothly (no nearest-neighbour blocks), so they hold up close.
//
// Two kinds: lit albedo colours for the ground (grass, earth, paving, cobbles and so on) and detail multipliers for the stone, plaster, timber
// and roof of the buildings (mid-grey leaves a colour unchanged), the same roles the pixel textures have.
import { DataTexture, LinearFilter } from "three";
import { dataTexture } from "./pixel-textures";
import type { GroundTextures } from "./ground-material";
import type { SurfaceTextures } from "./surface-material";

export const GLOOM_PX = 256;
/** World units per texel for these textures: a 256-texel tile spans about 5.1 world units at 50 texels a unit. */
export const GLOOM_TEXELS_PER_UNIT = 50;

type RGB = readonly [number, number, number];
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A smooth filter and no mipmaps: the textures are drawn at about the size they are seen. */
function soften(t: DataTexture): DataTexture {
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Seamless value noise: a lattice of `freq` squares across the tile that wraps, smoothly interpolated. */
function lattice(freq: number, rand: () => number): (x: number, y: number) => number {
  const g = new Float32Array(freq * freq);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return (x, y) => {
    const fx = x * freq;
    const fy = y * freq;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const at = (i: number, j: number) => g[(((j % freq) + freq) % freq) * freq + (((i % freq) + freq) % freq)];
    return at(x0, y0) * (1 - sx) * (1 - sy) + at(x0 + 1, y0) * sx * (1 - sy) + at(x0, y0 + 1) * (1 - sx) * sy + at(x0 + 1, y0 + 1) * sx * sy;
  };
}

/** Fractal noise, 0 to 1: octaves of seamless value noise from `base` squares across, each twice as fine and `gain` as strong. */
function fbm(base: number, octaves: number, rand: () => number, gain = 0.5): (u: number, v: number) => number {
  const layers = Array.from({ length: octaves }, (_, i) => lattice(base * 2 ** i, rand));
  let total = 0;
  for (let i = 0; i < octaves; i++) total += gain ** i;
  return (u, v) => {
    let sum = 0;
    for (let i = 0; i < octaves; i++) sum += layers[i](u, v) * gain ** i;
    return sum / total;
  };
}

/** Seamless Voronoi cells: `n` by `n` jittered seeds. Gives, per texel, the nearest seed, the distance to it and to the second nearest. */
function voronoi(n: number, size: number, rand: () => number, jitter = 0.7) {
  const cell = size / n;
  const pts = Array.from({ length: n * n }, (_, i) => ({ x: ((i % n) + 0.5 + (rand() - 0.5) * jitter) * cell, y: (Math.floor(i / n) + 0.5 + (rand() - 0.5) * jitter) * cell, id: i, tone: rand(), tone2: rand() }));
  return (px: number, py: number) => {
    const cx = Math.floor(px / cell);
    const cy = Math.floor(py / cell);
    let f1 = 1e9;
    let f2 = 1e9;
    let best = pts[0];
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const gx = cx + ox;
        const gy = cy + oy;
        const p = pts[(((gy % n) + n) % n) * n + (((gx % n) + n) % n)];
        const dx = px - (p.x + (gx - (((gx % n) + n) % n)) * cell);
        const dy = py - (p.y + (gy - (((gy % n) + n) % n)) * cell);
        const d = Math.hypot(dx, dy);
        if (d < f1) {
          f2 = f1;
          f1 = d;
          best = p;
        } else if (d < f2) f2 = d;
      }
    }
    return { f1, f2, best, edge: f2 - f1 };
  };
}

/** The relief of a height map under a light from the top left: 0.5 where flat, brighter facing the light, darker facing away. */
function relief(h: Float32Array, size: number, strength: number): Float32Array {
  const out = new Float32Array(size * size);
  const at = (x: number, y: number) => h[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = at(x - 1, y) - at(x + 1, y);
      const dy = at(x, y - 1) - at(x, y + 1);
      out[y * size + x] = 0.5 + (dx * 0.6 + dy * 0.8) * strength;
    }
  }
  return out;
}

/** Hairline cracks: random walks added to a height map as narrow grooves. */
function cracks(h: Float32Array, size: number, rand: () => number, count: number, length: number, depth: number): void {
  for (let c = 0; c < count; c++) {
    let x = rand() * size;
    let y = rand() * size;
    let a = rand() * Math.PI * 2;
    const len = length * (0.5 + rand());
    for (let k = 0; k < len; k++) {
      const i = (((Math.floor(y) % size) + size) % size) * size + (((Math.floor(x) % size) + size) % size);
      h[i] -= depth;
      x += Math.cos(a);
      y += Math.sin(a);
      a += (rand() - 0.5) * 0.7;
    }
  }
}

/** Ashlar: courses of cut stone blocks, bevelled, with a lit top edge, recessed mortar, stains running down, lichen and chipped corners. A multiplier map. */
export function makeAshlar(seed = 101): DataTexture {
  const size = GLOOM_PX;
  return soften(
    dataTexture(size, seed, false, (set, rand) => {
      const heights = [40, 34, 46, 36, 42, 30, 28];
      const h = new Float32Array(size * size);
      const tone = new Float32Array(size * size);
      const warm = new Float32Array(size * size);
      const grain = fbm(8, 4, rand);
      const blotch = fbm(3, 3, rand);
      let y0 = 0;
      for (const bh of heights) {
        // Blocks across the course, widths summing to the tile.
        const widths: number[] = [];
        let sum = 0;
        while (sum < size - 50) {
          const w = 56 + Math.floor(rand() * 54);
          widths.push(w);
          sum += w;
        }
        widths.push(size - sum);
        let x0 = 0;
        for (const bw of widths) {
          const t = 1 + (rand() - 0.5) * 0.34 + (rand() < 0.1 ? -0.2 : rand() > 0.92 ? 0.16 : 0);
          const w2 = (rand() - 0.5) * 0.1;
          const tilt = (rand() - 0.5) * 0.12;
          const chip = rand() < 0.35 ? { x: rand() < 0.5 ? 0 : bw - 12, y: rand() < 0.5 ? 0 : bh - 10, w: 6 + rand() * 8, h: 5 + rand() * 6 } : null;
          for (let y = 0; y < bh; y++) {
            for (let x = 0; x < bw; x++) {
              const px = (x0 + x) % size;
              const py = (y0 + y) % size;
              const i = py * size + px;
              const edge = Math.min(x, y, bw - 1 - x, bh - 1 - y);
              // The block rises from the joint over about four texels to a face that is slightly pitted.
              let hv = smooth(0, 4.5, edge) * 0.9 + (grain(px / size, py / size) - 0.5) * 0.35 + (x / bw - 0.5) * tilt;
              if (chip && x >= chip.x && x < chip.x + chip.w && y >= chip.y && y < chip.y + chip.h) hv -= 0.45;
              h[i] = hv;
              tone[i] = t;
              warm[i] = w2;
            }
          }
          x0 += bw;
        }
        y0 += bh;
      }
      cracks(h, size, rand, 5, 40, 0.5);
      const lit = relief(h, size, 1.5);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = y * size + x;
          const u = x / size;
          const v = y / size;
          const joint = 1 - smooth(0.02, 0.4, h[i]);
          let k = tone[i] * (0.9 + 0.2 * blotch(u, v)) * (0.55 + 0.9 * lit[i]);
          k *= 1 - 0.55 * joint;
          // Stains running down the face, darker toward the bottom of each stain.
          k *= 1 - 0.18 * smooth(0.55, 0.85, grain(u * 3.1 + 0.3, v * 0.35)) * (0.5 + 0.5 * v);
          let r = 128 * k * (1 + warm[i]);
          let g = 128 * k;
          let b = 128 * k * (1 - warm[i] * 0.6) * 1.02;
          // Lichen: a pale green-grey crust in patches.
          const lichen = smooth(0.66, 0.8, blotch(u * 2.3 + 0.5, v * 2.3 + 0.1)) * smooth(0.45, 0.6, grain(u * 5, v * 5));
          r *= 1 - 0.1 * lichen;
          g *= 1 + 0.04 * lichen;
          b *= 1 - 0.16 * lichen;
          const n = 1 + (rand() - 0.5) * 0.06;
          set(x, y, clamp(r * n, 0, 255), clamp(g * n, 0, 255), clamp(b * n, 0, 255));
        }
      }
    }),
  );
}

/** Slate roof: long slates in staggered courses, each overlapping the one below with a shadow under its lower edge, tones from blue-black to grey-violet, a few mossy. A multiplier map. */
export function makeSlate(seed = 102): DataTexture {
  const size = GLOOM_PX;
  return soften(
    dataTexture(size, seed, false, (set, rand) => {
      const rows = 16;
      const rh = size / rows;
      const grain = fbm(12, 3, rand);
      const blotch = fbm(4, 2, rand);
      for (let row = 0; row < rows; row++) {
        let x0 = -Math.floor(rand() * 20) - (row % 2) * 14;
        while (x0 < size) {
          const sw = 28 + Math.floor(rand() * 18);
          const odd = rand();
          const t = (odd < 0.12 ? 0.74 : odd > 0.9 ? 1.18 : 1) * (0.92 + rand() * 0.16);
          const cool = (rand() - 0.5) * 0.08;
          const moss = rand() < 0.07;
          const split = rand() < 0.05 ? 3 + Math.floor(rand() * (sw - 6)) : -1;
          for (let y = 0; y < rh; y++) {
            for (let x = 0; x < sw; x++) {
              const px = (((x0 + x) % size) + size) % size;
              const py = row * rh + y;
              const f = y / rh;
              // Each slate is thin at the top (under the course above) and thick at its lower edge, which catches the light, with a shadow just below it.
              let k = t * (0.78 + 0.34 * f);
              if (y >= rh - 2) k *= 1.32;
              if (y >= rh - 1) k *= 0.55;
              if (y < 3) k *= 0.62 + 0.12 * y;
              if (x === 0) k *= 0.72;
              if (x === sw - 1) k *= 0.86;
              if (x === split) k *= 0.5;
              k *= 0.9 + 0.2 * grain(px / size, py / size) + 0.05 * (blotch(px / size, py / size) - 0.5);
              let r = 128 * k * (1 - cool);
              let g = 128 * k;
              let b = 128 * k * (1 + cool + 0.04);
              if (moss && f > 0.25) {
                r *= 0.78;
                g *= 1.08;
                b *= 0.7;
              }
              const n = 1 + (rand() - 0.5) * 0.05;
              set(px, py, clamp(r * n, 0, 255), clamp(g * n, 0, 255), clamp(b * n, 0, 255));
            }
          }
          x0 += sw;
        }
      }
    }),
  );
}

/** Lime plaster: mottled, with a fine grain, soft stains, long water streaks and hairline cracks. A multiplier map. */
export function makePlasterSmooth(seed = 103): DataTexture {
  const size = GLOOM_PX;
  return soften(
    dataTexture(size, seed, false, (set, rand) => {
      const big = fbm(3, 4, rand);
      const mid = fbm(9, 3, rand);
      const streak = fbm(10, 3, rand);
      const h = new Float32Array(size * size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = (mid(x / size, y / size) - 0.5) * 0.4;
      cracks(h, size, rand, 7, 60, 0.35);
      const lit = relief(h, size, 1.2);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const v = y / size;
          const i = y * size + x;
          let k = (0.88 + 0.26 * big(u, v)) * (0.84 + 0.32 * lit[i]);
          // Water streaks run down from above: tall, narrow, soft.
          k *= 1 - 0.22 * smooth(0.52, 0.8, streak(u * 2.4, v * 0.28)) * (0.4 + 0.6 * v);
          const n = 1 + (rand() - 0.5) * 0.07;
          set(x, y, clamp(128 * k * n * 1.02, 0, 255), clamp(128 * k * n, 0, 255), clamp(128 * k * n * 0.97, 0, 255));
        }
      }
    }),
  );
}

/** Old oak: boards with long flowing grain, knots, dark joints, worn edges, and a silvery weathering. A multiplier map. */
export function makeOak(seed = 104): DataTexture {
  const size = GLOOM_PX;
  return soften(
    dataTexture(size, seed, false, (set, rand) => {
      const pw = 32;
      const flow = fbm(4, 3, rand);
      const fine = fbm(24, 3, rand);
      for (let p = 0; p < size / pw; p++) {
        const odd = rand();
        const t = (odd < 0.14 ? 0.74 : odd > 0.86 ? 1.2 : 1) * (0.9 + rand() * 0.2);
        const phase = rand() * 10;
        const knot = rand() < 0.5 ? { x: 8 + rand() * 16, y: 20 + rand() * (size - 40) } : null;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < pw; x++) {
            const px = p * pw + x;
            const u = px / size;
            const v = y / size;
            // Rings: stripes that bend with a slow noise along the board and bulge round a knot.
            let bend = (flow(u * 0.6, v * 1.3) - 0.5) * 9 + Math.sin(v * 5 + phase) * 1.2;
            if (knot) {
              const d = Math.hypot(x - knot.x, (y - knot.y) * 0.45);
              bend += 6 * Math.exp(-d * d / 160);
              if (d < 3.5) bend += 40;
            }
            const ring = 0.5 + 0.5 * Math.sin((x + bend) * 0.9 + phase);
            let k = t * (0.82 + 0.18 * ring) * (0.9 + 0.2 * fine(u * 1.0, v * 4.0));
            if (x < 2) k *= 0.45;
            else if (x < 4) k *= 1.12;
            else if (x > pw - 3) k *= 0.82;
            if (y < 2 || y > size - 3) k *= 0.8;
            if (knot && Math.hypot(x - knot.x, (y - knot.y) * 0.45) < 4) k *= 0.5;
            const silver = smooth(0.5, 0.75, fine(u * 0.7 + 0.2, v * 2.0));
            const n = 1 + (rand() - 0.5) * 0.05;
            set(px, y, clamp(128 * k * n * (1 + 0.05 - 0.06 * silver), 0, 255), clamp(128 * k * n, 0, 255), clamp(128 * k * n * (0.9 + 0.1 * silver), 0, 255));
          }
        }
      }
    }),
  );
}

/** The ground textures are lit albedos: this paints one from a height map's relief and a colour per texel. */
function paintAlbedo(seed: number, paint: (rand: () => number, size: number) => { h: Float32Array; colour: (i: number, u: number, v: number, lit: number) => RGB; relief?: number }): DataTexture {
  const size = GLOOM_PX;
  return soften(
    dataTexture(size, seed, true, (set, rand) => {
      const p = paint(rand, size);
      const lit = relief(p.h, size, p.relief ?? 1.4);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = y * size + x;
          const [r, g, b] = p.colour(i, x / size, y / size, lit[i]);
          const n = 1 + (rand() - 0.5) * 0.05;
          set(x, y, clamp(r * n, 0, 255), clamp(g * n, 0, 255), clamp(b * n, 0, 255));
        }
      }
    }),
  );
}

/** Flagstones: big cut slabs of cool grey-violet stone, bevelled, some darker with damp, moss in the joints, grit and hairline cracks. */
export function makeFlagstone(seed = 111): DataTexture {
  return paintAlbedo(seed, (rand, size) => {
    const cells = voronoi(4, size, rand, 0.75);
    const grain = fbm(10, 4, rand);
    const blotch = fbm(3, 3, rand);
    const h = new Float32Array(size * size);
    const info: { edge: number; tone: number; damp: number }[] = new Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const c = cells(x + 0.5, y + 0.5);
        h[y * size + x] = smooth(0, 5, c.edge) * 0.85 + (grain(x / size, y / size) - 0.5) * 0.3 + (c.best.tone - 0.5) * 0.1;
        info[y * size + x] = { edge: c.edge, tone: c.best.tone, damp: c.best.tone2 };
      }
    }
    cracks(h, size, rand, 4, 50, 0.35);
    const pal: RGB = [128, 126, 138];
    return {
      h,
      relief: 1.6,
      colour: (i, u, v, lit) => {
        const f = info[i];
        let c = mix(pal, [104, 108, 124], f.damp);
        let k = (0.86 + 0.28 * f.tone) * (0.9 + 0.2 * blotch(u, v)) * (0.6 + 0.8 * lit);
        if (f.damp > 0.7) k *= 0.82;
        const joint = 1 - smooth(0.4, 1.7, f.edge);
        c = mix(c, [44, 42, 50], joint * 0.9);
        // Moss and grit in the joints.
        const moss = smooth(0.5, 0.7, grain(u * 4 + 0.4, v * 4)) * joint;
        c = mix(c, [60, 88, 54], moss * 0.8);
        return [c[0] * k, c[1] * k, c[2] * k];
      },
    };
  });
}

/** Old cobbles: rounded stones in warm and cool greys, each domed so it catches the light on one side, dark earth between. */
export function makeCobbles(seed = 112): DataTexture {
  return paintAlbedo(seed, (rand, size) => {
    const cells = voronoi(12, size, rand, 0.8);
    const grain = fbm(14, 3, rand);
    const blotch = fbm(4, 3, rand);
    const h = new Float32Array(size * size);
    const info: { dome: number; tone: number; warm: number }[] = new Array(size * size);
    const cellPx = size / 12;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const c = cells(x + 0.5, y + 0.5);
        const dome = clamp(1 - c.f1 / (cellPx * 0.62));
        h[y * size + x] = Math.sqrt(dome) * 0.9 * smooth(0, 2.2, c.edge) + (grain(x / size, y / size) - 0.5) * 0.18;
        info[y * size + x] = { dome, tone: c.best.tone, warm: c.best.tone2 };
      }
    }
    return {
      h,
      relief: 2.2,
      colour: (i, u, v, lit) => {
        const f = info[i];
        const stone = mix([112, 108, 104], [138, 128, 112], f.warm);
        let k = (0.78 + 0.4 * f.tone) * (0.9 + 0.2 * blotch(u, v)) * (0.55 + 0.9 * lit);
        const earth: RGB = [48, 42, 38];
        let c = mix(earth, stone, smooth(0.0, 0.18, f.dome));
        // Moss on some stones and between them.
        const moss = smooth(0.58, 0.76, blotch(u * 3 + 0.2, v * 3)) * (1 - f.dome * 0.5);
        c = mix(c, [64, 92, 52], moss * 0.65);
        k *= 0.7 + 0.3 * smooth(0, 0.3, f.dome);
        return [c[0] * k, c[1] * k, c[2] * k];
      },
    };
  });
}

/** A gravel track: pebbles of every size in grey, tan and white, pressed into dark packed earth. */
export function makeGravel(seed = 113): DataTexture {
  return paintAlbedo(seed, (rand, size) => {
    const big = voronoi(18, size, rand, 0.9);
    const small = voronoi(36, size, rand, 0.9);
    const blotch = fbm(3, 3, rand);
    const grain = fbm(20, 3, rand);
    const h = new Float32Array(size * size);
    const info: { tone: number; warm: number; dome: number }[] = new Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const a = big(x + 0.5, y + 0.5);
        const b = small(x + 0.5, y + 0.5);
        const useBig = a.best.tone > 0.45;
        const c = useBig ? a : b;
        const r = useBig ? size / 18 : size / 36;
        const dome = clamp(1 - c.f1 / (r * 0.55));
        h[y * size + x] = Math.sqrt(dome) * 0.8 * smooth(0, 1.6, c.edge) + (grain(x / size, y / size) - 0.5) * 0.2;
        info[y * size + x] = { tone: c.best.tone, warm: c.best.tone2, dome };
      }
    }
    return {
      h,
      relief: 2.4,
      colour: (i, u, v, lit) => {
        const f = info[i];
        const pebble = mix(mix([128, 124, 120], [168, 156, 138], f.warm), [200, 196, 188], f.tone > 0.85 ? 0.7 : 0);
        const earth: RGB = [62, 50, 42];
        const k = (0.7 + 0.5 * f.tone) * (0.88 + 0.24 * blotch(u, v)) * (0.5 + 0.95 * lit);
        const c = mix(earth, pebble, smooth(0.04, 0.3, f.dome));
        return [c[0] * k, c[1] * k, c[2] * k];
      },
    };
  });
}

/** Forest floor: dark moss and grass in several greens, mottled, with fallen leaves in browns and dull gold, a few pale blades and small stones. */
export function makeForestFloor(seed = 114): DataTexture {
  return paintAlbedo(seed, (rand, size) => {
    const big = fbm(3, 4, rand);
    const mid = fbm(10, 4, rand);
    const fine = fbm(34, 2, rand);
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = (mid(x / size, y / size) - 0.5) * 0.5 + (fine(x / size, y / size) - 0.5) * 0.3;
    // Fallen leaves: small tilted ovals in autumn colours, each a little raised.
    const leaf: { x: number; y: number; a: number; len: number; c: RGB }[] = [];
    const palette: RGB[] = [[96, 70, 40], [112, 84, 44], [80, 60, 38], [92, 84, 52], [76, 58, 62], [104, 62, 40]];
    for (let i = 0; i < 70; i++) leaf.push({ x: rand() * size, y: rand() * size, a: rand() * Math.PI, len: 3 + rand() * 5, c: palette[Math.floor(rand() * palette.length)] });
    const leafColour = new Map<number, RGB>();
    for (const l of leaf) {
      for (let t = -l.len; t <= l.len; t += 0.5) {
        const w = (1 - Math.abs(t) / l.len) * 2.2;
        for (let s = -w; s <= w; s += 0.6) {
          const px = Math.floor(l.x + Math.cos(l.a) * t - Math.sin(l.a) * s);
          const py = Math.floor(l.y + Math.sin(l.a) * t + Math.cos(l.a) * s);
          const i = (((py % size) + size) % size) * size + (((px % size) + size) % size);
          leafColour.set(i, l.c);
          h[i] += 0.12;
        }
      }
    }
    return {
      h,
      relief: 1.2,
      colour: (i, u, v, lit) => {
        const dark: RGB = [34, 56, 34];
        const light: RGB = [66, 100, 48];
        const moss: RGB = [58, 96, 52];
        let c = mix(dark, light, smooth(0.3, 0.75, big(u, v)));
        c = mix(c, moss, smooth(0.55, 0.75, mid(u + 0.3, v + 0.1)) * 0.5);
        const l = leafColour.get(i);
        if (l) c = mix(c, l, 0.65);
        const k = (0.8 + 0.4 * mid(u, v)) * (0.7 + 0.6 * lit);
        return [c[0] * k, c[1] * k, c[2] * k];
      },
    };
  });
}

/** Packed earth: brown, damp-dark in patches, with small stones, roots and fine grit. */
export function makeEarth(seed = 115): DataTexture {
  return paintAlbedo(seed, (rand, size) => {
    const big = fbm(3, 4, rand);
    const mid = fbm(11, 4, rand);
    const stones = voronoi(24, size, rand, 0.95);
    const h = new Float32Array(size * size);
    const stone = new Float32Array(size * size);
    const cellPx = size / 24;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const c = stones(x + 0.5, y + 0.5);
        const isStone = c.best.tone > 0.8;
        const dome = isStone ? clamp(1 - c.f1 / (cellPx * 0.3)) : 0;
        stone[y * size + x] = dome;
        h[y * size + x] = (mid(x / size, y / size) - 0.5) * 0.7 + Math.sqrt(dome) * 0.7;
      }
    }
    cracks(h, size, rand, 6, 36, 0.3);
    return {
      h,
      relief: 1.5,
      colour: (i, u, v, lit) => {
        let c = mix([76, 58, 44], [104, 82, 62], smooth(0.3, 0.7, big(u, v)));
        c = mix(c, [58, 44, 36], smooth(0.55, 0.75, mid(u * 0.5 + 0.2, v * 0.5)) * 0.6);
        c = mix(c, [128, 118, 106], smooth(0.1, 0.5, stone[i]) * 0.9);
        const k = (0.82 + 0.3 * mid(u, v)) * (0.6 + 0.8 * lit);
        return [c[0] * k, c[1] * k, c[2] * k];
      },
    };
  });
}

/** Dark garden loam: crumbly, with leaf mould and small stones. */
export function makeLoam(seed = 116): DataTexture {
  return paintAlbedo(seed, (rand, size) => {
    const big = fbm(3, 3, rand);
    const mid = fbm(14, 4, rand);
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = (mid(x / size, y / size) - 0.5) * 0.8;
    return {
      h,
      relief: 1.8,
      colour: (_i, u, v, lit) => {
        const c = mix([40, 32, 28], [70, 54, 42], smooth(0.35, 0.7, big(u, v)));
        const k = (0.8 + 0.4 * mid(u, v)) * (0.6 + 0.8 * lit);
        return [c[0] * k, c[1] * k, c[2] * k];
      },
    };
  });
}

/** Cliff rock: layers of grey-violet stone in strata, broken by cracks and darker crevices, with lighter weathered plates. */
export function makeCliff(seed = 117): DataTexture {
  return paintAlbedo(seed, (rand, size) => {
    const warp = fbm(3, 3, rand);
    const mid = fbm(9, 4, rand);
    const fine = fbm(28, 3, rand);
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        // Strata: horizontal bands that wander, each with a step at its upper edge.
        const band = v * 9 + (warp(u, v) - 0.5) * 2.2;
        const f = band - Math.floor(band);
        h[y * size + x] = f * 0.7 + (mid(u, v) - 0.5) * 0.5 + (fine(u, v) - 0.5) * 0.2;
      }
    }
    cracks(h, size, rand, 9, 60, 0.7);
    return {
      h,
      relief: 1.5,
      colour: (_i, u, v, lit) => {
        const c = mix([88, 84, 98], [128, 120, 130], smooth(0.3, 0.8, mid(u * 1.3, v * 1.3)));
        const k = (0.78 + 0.34 * fine(u, v)) * (0.55 + 0.9 * lit);
        return [c[0] * k, c[1] * k, c[2] * k];
      },
    };
  });
}

/** The ground textures of the Forgotten Kingdom, in the slots the ground shader reads: cobbles, road (gravel), paving (flagstone), grass (forest floor), dirt, bed (loam), sand and planks (reused earth and gravel as they are not used here), rock (cliff). */
export function createGloomGroundTextures(old: GroundTextures): GroundTextures {
  const cobbles = makeCobbles();
  const road = makeGravel();
  const paving = makeFlagstone();
  const grass = makeForestFloor();
  const dirt = makeEarth();
  const bed = makeLoam();
  const rock = makeCliff();
  const set = { cobbles, road, paving, grass, dirt, bed, rock };
  return {
    ...set,
    sand: old.sand,
    planks: old.planks,
    dispose: () => {
      old.dispose();
      Object.values(set).forEach((t) => t.dispose());
    },
  };
}

/** The surface detail maps of the castle's buildings: ashlar for stone and brick, slate for roofs, smooth plaster, old oak. */
export function createGloomSurfaceTextures(): SurfaceTextures {
  const stone = makeAshlar();
  const brick = stone;
  const roof = makeSlate();
  const plaster = makePlasterSmooth();
  const wood = makeOak();
  return { brick, stone, plaster, wood, roof, texelScale: GLOOM_TEXELS_PER_UNIT / GLOOM_PX, dispose: () => [stone, roof, plaster, wood].forEach((t) => t.dispose()) };
}
