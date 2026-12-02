// Procedurally generated pixel-art textures (no image files), approved in the Phase 0 look test.
// The scenery gets these "detail" maps so flat Kenney colours read as brick, plaster, timber and
// roof tile, with a texel size close to one cat-sprite pixel (the HD-2D look: pixel-art surfaces
// under smooth lighting and blur).
import {
  CanvasTexture,
  DataTexture,
  NearestFilter,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  UnsignedByteType,
} from "three";
import { haloAlpha, poolAlpha } from "./window-light-shapes";

export const TILE_PX = 64;
/** World units per texel is 1 / TEXELS_PER_UNIT: about one cat-sprite pixel at the default camera. */
export const TEXELS_PER_UNIT = 42;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Setter = (x: number, y: number, r: number, g: number, b: number) => void;

export function dataTexture(size: number, seed: number, srgb: boolean, paint: (set: Setter, rand: () => number) => void): DataTexture {
  const data = new Uint8ClampedArray(size * size * 4);
  // Drawn y-down; DataTexture rows start at the bottom, so flip while writing.
  const set: Setter = (x, y, r, g, b) => {
    const xx = ((Math.floor(x) % size) + size) % size;
    const yy = size - 1 - (((Math.floor(y) % size) + size) % size);
    const i = (yy * size + xx) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  };
  paint(set, mulberry32(seed));
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = NearestFilter;
  t.minFilter = NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** The size of the surface detail maps (brick, stone, plaster, wood, roof): 128 texels square, which at 42 texels a unit repeats every three units, so the pattern is hard to spot. */
export const DETAIL_PX = 128;

/** Shades a base colour by `k` (1 leaves it alone), rounding to whole levels so the pixels stay crisp. */
const shade = (c: readonly [number, number, number], k: number): [number, number, number] => [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k)];

/**
 * Courses of blocks, the pattern behind both brick and stone. Each course has its own height and its blocks their own widths (`widthOf`); every
 * block has its own tone, a lit top and left edge and a shaded bottom and right edge, a recessed mortar line, grain, and now and then a chipped
 * corner, a hairline crack, a darker or paler block (a replacement stone), or damp, mossy mortar near the foot of the tile.
 */
function blockDetail(size: number, seed: number, heights: readonly number[], widthOf: (rand: () => number) => number, tint: readonly [number, number, number]): DataTexture {
  return dataTexture(size, seed, false, (set, rand) => {
    let y0 = 0;
    heights.forEach((h, row) => {
      let x0 = Math.floor(rand() * 10) - 10;
      while (x0 < size) {
        const w = Math.min(widthOf(rand), size + 20 - x0);
        const odd = rand();
        // One block in nine is a darker, older stone and one in nine a paler, newer one.
        const tone = (odd < 0.11 ? 92 : odd > 0.89 ? 152 : 124) + (rand() - 0.5) * 30;
        const warm = (rand() - 0.5) * 12;
        const base: [number, number, number] = [tone + warm + tint[0], tone + tint[1], tone - warm + tint[2]];
        const chip = rand() < 0.3;
        const chipAt = [rand() < 0.5 ? 1 : w - 3, rand() < 0.5 ? 1 : h - 3];
        const crackX = rand() < 0.2 ? 3 + Math.floor(rand() * (w - 6)) : -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            let k = 1;
            const mortar = y >= h - 2 || x >= w - 2;
            if (mortar) {
              // The mortar line is dark and recessed, darker still under the block and mossy near the bottom of the tile.
              const m = y >= h - 1 || x >= w - 1 ? 52 : 70;
              const damp = row > heights.length - 3 && rand() < 0.4;
              set(x0 + x, y0 + y, damp ? m * 0.8 : m, damp ? m * 1.05 : m, damp ? m * 0.7 : m);
              continue;
            }
            if (y === 0) k *= 1.2;
            else if (y === 1) k *= 1.1;
            if (x === 0) k *= 1.12;
            if (y === h - 3) k *= 0.9;
            if (x === w - 3) k *= 0.93;
            // The block is a little darker toward its foot, as if water had run down it.
            k *= 1 - 0.1 * (y / h);
            if (rand() < 0.12) k *= 1 + (rand() - 0.5) * 0.24;
            if (chip && x >= chipAt[0] && x < chipAt[0] + 3 && y >= chipAt[1] && y < chipAt[1] + 3) k *= 0.62;
            if (x === crackX && y > 2 && y < h - 4 && rand() < 0.85) k *= 0.55;
            const c = shade(base, k);
            set(x0 + x, y0 + y, c[0], c[1], c[2]);
          }
        }
        x0 += w;
      }
      y0 += h;
    });
  });
}

/** Courses of bricks, 16 by 8 texels each, with the odd dark or pale brick, chips and cracks. */
export function makeBrickDetail(seed = 5): DataTexture {
  return blockDetail(DETAIL_PX, seed, Array.from({ length: DETAIL_PX / 8 }, () => 8), (rand) => 16 - (rand() < 0.15 ? 4 : 0) + (rand() < 0.15 ? 4 : 0), [8, 0, -6]);
}

/** Irregular blocks of dressed stone, in courses of different heights and blocks of different lengths. */
export function makeStoneDetail(seed = 9): DataTexture {
  return blockDetail(DETAIL_PX, seed, [18, 14, 20, 16, 12, 18, 14, 16], (rand) => 22 + Math.floor(rand() * 22), [0, 0, 3]);
}

/**
 * Plaster: a fine speckle, soft blotches of lighter and darker, long streaks and water stains, branching cracks, and a few places where the
 * plaster has come away and the stone under it shows.
 */
export function makePlasterDetail(seed = 3): DataTexture {
  const size = DETAIL_PX;
  const under = makeStoneDetail(seed + 40);
  const underData = under.image.data as Uint8ClampedArray;
  return dataTexture(size, seed, false, (set, rand) => {
    const v = new Float32Array(size * size).fill(128);
    const at = (x: number, y: number) => (((y % size) + size) % size) * size + (((x % size) + size) % size);
    for (let i = 0; i < size * size; i++) if (rand() < 0.16) v[i] += (rand() - 0.5) * 20;
    // Big soft blotches: rounded patches a few texels to a dozen across.
    for (let b = 0; b < 46; b++) {
      const bx = Math.floor(rand() * size);
      const by = Math.floor(rand() * size);
      const r = 2 + Math.floor(rand() * 7);
      const d = (rand() - 0.5) * 24;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) v[at(bx + x, by + y)] += d * (1 - Math.hypot(x, y) / (r + 1));
    }
    // Streaks and water stains running down: darker at the top, fading as they go.
    for (let s = 0; s < 14; s++) {
      const x = Math.floor(rand() * size);
      const y0 = Math.floor(rand() * size);
      const len = 14 + Math.floor(rand() * 40);
      const wide = rand() < 0.4 ? 2 : 1;
      for (let k = 0; k < len; k++) for (let w = 0; w < wide; w++) v[at(x + w, y0 + k)] -= 22 * (1 - k / len);
    }
    // Branching cracks.
    const crack = (x: number, y: number, len: number, depth: number) => {
      for (let k = 0; k < len; k++) {
        v[at(x, y)] = 78;
        x += rand() < 0.4 ? 0 : rand() < 0.5 ? 1 : -1;
        y += 1;
        if (depth < 2 && rand() < 0.07) crack(x, y, Math.floor(len * 0.5), depth + 1);
      }
    };
    for (let c = 0; c < 4; c++) crack(Math.floor(rand() * size), Math.floor(rand() * size), 14 + Math.floor(rand() * 20), 0);
    // Patches where the plaster has fallen away: ragged-edged, with the stone showing through and a lighter lip of plaster round them.
    const patches: { x: number; y: number; w: number; h: number }[] = [];
    for (let p = 0; p < 4; p++) patches.push({ x: Math.floor(rand() * size), y: Math.floor(rand() * size), w: 12 + Math.floor(rand() * 14), h: 8 + Math.floor(rand() * 10) });
    const inPatch = new Set<number>();
    for (const p of patches) {
      for (let y = -2; y <= p.h + 1; y++) {
        for (let x = -2; x <= p.w + 1; x++) {
          const edgeX = Math.min(x, p.w - 1 - x);
          const edgeY = Math.min(y, p.h - 1 - y);
          const e = Math.min(edgeX, edgeY);
          if (e >= 0 && (e > 1 || rand() < 0.65)) inPatch.add(at(p.x + x, p.y + y));
          else if (e >= -1 && e < 0) v[at(p.x + x, p.y + y)] = 150;
        }
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        if (inPatch.has(i)) {
          // The stone under it: read from the stone pattern, a touch darker and cooler.
          const j = ((size - 1 - y) * size + x) * 4;
          set(x, y, underData[j] * 0.82, underData[j + 1] * 0.82, underData[j + 2] * 0.88);
        } else {
          const t = Math.max(60, Math.min(190, v[i]));
          set(x, y, t + 3, t, t - 3);
        }
      }
    }
  });
}

/** Vertical planks with long wavy grain, knots with rings, nail heads, split ends, worn edges and the odd bleached or dark board. */
export function makeWoodDetail(seed = 7): DataTexture {
  const size = DETAIL_PX;
  return dataTexture(size, seed, false, (set, rand) => {
    const pw = 8;
    for (let p = 0; p < size / pw; p++) {
      const odd = rand();
      const tone = (odd < 0.12 ? 98 : odd > 0.88 ? 150 : 128) + (rand() - 0.5) * 26;
      const warm = (rand() - 0.5) * 12;
      const phase = rand() * 6;
      const knots: { y: number; x: number }[] = rand() < 0.5 ? [{ x: 2 + Math.floor(rand() * 4), y: 10 + Math.floor(rand() * (size - 20)) }] : [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < pw; x++) {
          let k = 1;
          // Long wavy grain: lines that bend slowly along the board, darker and lighter bands.
          const wave = Math.sin(y * 0.09 + phase + x * 0.9) + Math.sin(y * 0.031 + x * 1.7 + phase * 2) * 0.6;
          k *= 1 + 0.07 * wave;
          if (x === 0) k *= 0.58;
          else if (x === 1) k *= 1.1;
          else if (x === pw - 1) k *= 0.88;
          // Worn, lighter edges at the ends of the board, and a split in some.
          if (y < 2 || y > size - 3) k *= 0.8;
          for (const kn of knots) {
            const d = Math.hypot(x - kn.x, (y - kn.y) * 0.8);
            if (d < 1.6) k *= 0.45;
            else if (d < 2.6) k *= 0.72;
            else if (d < 3.4 && (Math.round(d * 2) % 2 === 0)) k *= 0.9;
          }
          if (rand() < 0.06) k *= 1 + (rand() - 0.5) * 0.2;
          set(p * pw + x, y, (tone + warm + 8) * k, tone * k, (tone - warm - 12) * k);
        }
      }
      // Nail heads, top, middle and bottom, and a split now and then.
      for (const ny of [3, size / 2, size - 4]) {
        set(p * pw + 3, ny, 62, 60, 66);
        set(p * pw + 4, ny, 62, 60, 66);
        set(p * pw + 3, ny + 1, 90, 86, 92);
      }
      if (rand() < 0.25) {
        const sx = p * pw + 2 + Math.floor(rand() * 4);
        const sy = Math.floor(rand() * (size - 20));
        for (let k = 0; k < 10 + Math.floor(rand() * 10); k++) set(sx, sy + k, 54, 48, 44);
      }
    }
  });
}

/**
 * Rows of roof tiles, 10 by 9 texels, each with a lit upper edge, a shaded and scalloped lower edge and its own tone; some tiles are darker with age,
 * some mossy, some chipped at the corner and a few have slipped to leave a dark gap.
 */
export function makeRoofDetail(seed = 11): DataTexture {
  const size = DETAIL_PX;
  return dataTexture(size, seed, false, (set, rand) => {
    const th = 8;
    for (let row = 0; row < size / th; row++) {
      let x0 = (row % 2) * 5 - 10;
      while (x0 < size) {
        const tw = 10;
        const odd = rand();
        const tone = (odd < 0.14 ? 96 : odd > 0.9 ? 150 : 126) + (rand() - 0.5) * 24;
        const moss = rand() < 0.1;
        const chipX = rand() < 0.14 ? (rand() < 0.5 ? 0 : tw - 3) : -1;
        const slipped = rand() < 0.03;
        for (let y = 0; y < th; y++) {
          for (let x = 0; x < tw; x++) {
            let k = 1;
            if (slipped && y > 1) {
              set(x0 + x, row * th + y, 40, 38, 44);
              continue;
            }
            if (y === 0) k *= 1.22;
            else if (y === 1) k *= 1.08;
            else if (y === th - 3) k *= 0.92;
            else if (y === th - 2) k *= 0.76;
            else if (y === th - 1) k *= 0.46;
            // Scalloped lower corners: the bottom corners of each tile are rounded.
            if (y >= th - 2 && (x === 0 || x === tw - 1)) k *= 0.6;
            if (x === 0) k *= 1.1;
            if (x === tw - 1) k *= 0.62;
            if (chipX >= 0 && x >= chipX && x < chipX + 3 && y >= th - 4) k *= 0.5;
            if (rand() < 0.06) k *= 1 + (rand() - 0.5) * 0.2;
            let r = tone * k;
            let g = tone * k;
            let b = tone * k;
            if (moss && y > 2) { r *= 0.8; g *= 1.06; b *= 0.72; }
            set(x0 + x, row * th + y, r, g, b);
          }
        }
        x0 += tw;
      }
    }
  });
}

/** Pixel-art cobblestones as a lit albedo (not a multiplier): warm, mossy, bevelled stones. */
export function makeCobblePixel(seed = 21): DataTexture {
  const size = 128;
  const cells = 16;
  const cellPx = size / cells;
  return dataTexture(size, seed, true, (set, rand) => {
    const pts: { x: number; y: number; id: number }[] = [];
    for (let cy = 0; cy < cells; cy++) for (let cx = 0; cx < cells; cx++) pts.push({ x: (cx + 0.2 + rand() * 0.6) * cellPx, y: (cy + 0.2 + rand() * 0.6) * cellPx, id: cy * cells + cx });
    const palette = [[141, 127, 116], [154, 139, 125], [125, 112, 104], [162, 147, 131], [134, 121, 111], [148, 134, 122], [176, 159, 140]];
    const mortar = [76, 67, 62];
    const mossy = pts.map(() => rand() < 0.07);
    const tint = pts.map(() => 0.9 + rand() * 0.2);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cx = Math.floor(x / cellPx);
        const cy = Math.floor(y / cellPx);
        let f1 = 1e9;
        let f2 = 1e9;
        let best = pts[0];
        let bdx = 0;
        let bdy = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const gx = (cx + ox + cells) % cells;
            const gy = (cy + oy + cells) % cells;
            const p = pts[gy * cells + gx];
            const dx = x + 0.5 - (p.x + (cx + ox - gx) * cellPx);
            const dy = y + 0.5 - (p.y + (cy + oy - gy) * cellPx);
            const d = Math.hypot(dx, dy);
            if (d < f1) { f2 = f1; f1 = d; best = p; bdx = dx; bdy = dy; }
            else if (d < f2) f2 = d;
          }
        }
        const edge = f2 - f1;
        if (edge < 1.3) { set(x, y, mortar[0], mortar[1], mortar[2]); continue; }
        const base = palette[(best.id * 5 + 2) % palette.length];
        // Top-left bevel highlight, bottom-right shadow.
        const lit = -(bdx + bdy) / (cellPx * 0.9);
        let k = tint[best.id] * (0.9 + 0.12 * lit);
        if (edge < 2.4) k *= lit > 0 ? 1.12 : 0.8;
        let r = base[0] * k;
        let g = base[1] * k;
        let b = base[2] * k;
        if (mossy[best.id] && ((x * 7 + y * 13) % 5 < 3)) { r *= 0.82; g *= 1.0; b *= 0.74; }
        if (rand() < 0.05) { const d = 1 + (rand() - 0.5) * 0.16; r *= d; g *= d; b *= d; }
        set(x, y, r, g, b);
      }
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Windows: a lit pane with mullions, curtains and a silhouette, plus soft light spill textures.

function canvasTexture(canvas: HTMLCanvasElement, nearest = true): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  if (nearest) {
    t.magFilter = NearestFilter;
    t.minFilter = NearestFilter;
    t.generateMipmaps = false;
  }
  t.needsUpdate = true;
  return t;
}

export type PaneKind = "a" | "b" | "s" | "d";

/** Width and height of one pane cell in the atlas, in texels. Narrow panes only use the left 16. */
export const PANE_CELL = { w: 24, h: 24 } as const;
export const paneUsesNarrowCell = (kind: PaneKind) => kind === "s" || kind === "d";

/** Draws one lit window pane at the context's origin. Warm and bright; the material multiplies it to HDR for bloom. */
function drawPane(ctx: CanvasRenderingContext2D, kind: PaneKind, seed: number, withCat: boolean) {
  const rand = mulberry32(seed * 977 + 13);
  const narrow = paneUsesNarrowCell(kind);
  const w = narrow ? 16 : 24;
  const h = 24;

  // Warm interior: brightest low in the room (a lamp or fire), deeper orange at the edges.
  const g = ctx.createRadialGradient(w * 0.5, h * 0.72, 1, w * 0.5, h * 0.62, Math.max(w, h) * 0.78);
  g.addColorStop(0, "#fff0b8");
  g.addColorStop(0.42, "#ffc15c");
  g.addColorStop(1, "#c85a22");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Curtains on one or both sides, with a lighter fold line.
  const curtain = rand();
  const drape = (x0: number, wd: number) => {
    ctx.fillStyle = "rgba(150,50,38,0.9)";
    ctx.fillRect(x0, 0, wd, h);
    ctx.fillStyle = "rgba(210,100,70,0.8)";
    ctx.fillRect(x0 + Math.max(1, Math.floor(wd / 2)), 0, 1, h);
  };
  if (curtain < 0.45) drape(0, Math.max(3, Math.floor(w * 0.18)));
  else if (curtain < 0.8) drape(w - Math.max(3, Math.floor(w * 0.18)), Math.max(3, Math.floor(w * 0.18)));
  else {
    drape(0, 3);
    drape(w - 3, 3);
  }

  // A hanging lamp or a plant silhouette.
  ctx.fillStyle = "#5a2e1c";
  if (rand() < 0.5) {
    ctx.fillRect(Math.floor(w / 2) - 1, 0, 1, 4);
    ctx.fillRect(Math.floor(w / 2) - 2, 4, 4, 2);
  } else {
    ctx.fillRect(Math.floor(w * 0.62), h - 7, 4, 7);
    ctx.fillRect(Math.floor(w * 0.62) - 1, h - 9, 2, 3);
    ctx.fillRect(Math.floor(w * 0.62) + 3, h - 10, 2, 4);
  }

  // A cat watching the street, for one window.
  if (withCat) {
    ctx.fillStyle = "#3a1c14";
    const cx = Math.floor(w * 0.5);
    const cy = h - 7;
    ctx.fillRect(cx - 3, cy, 7, 6);
    ctx.fillRect(cx - 2, cy - 3, 5, 4);
    ctx.fillRect(cx - 2, cy - 5, 1, 2);
    ctx.fillRect(cx + 2, cy - 5, 1, 2);
    ctx.fillRect(cx + 4, cy + 2, 3, 2);
    ctx.fillRect(cx + 6, cy, 1, 3);
  }

  // Mullions.
  ctx.fillStyle = "#3f2214";
  if (kind === "a") {
    ctx.fillRect(Math.floor(w / 3) - 1, 0, 1, h);
    ctx.fillRect(Math.floor((w * 2) / 3), 0, 1, h);
    ctx.fillRect(0, Math.floor(h * 0.48), w, 1);
  } else if (kind === "b") {
    ctx.fillRect(Math.floor(w / 2) - 1, 0, 2, h);
    ctx.fillRect(0, Math.floor(h * 0.46), w, 2);
  } else if (kind === "s") {
    ctx.fillRect(Math.floor(w / 2) - 1, 0, 1, h);
    ctx.fillRect(0, Math.floor(h * 0.4), w, 1);
  } else {
    // Arched door window: a single vertical bar.
    ctx.fillRect(Math.floor(w / 2) - 1, 0, 1, h);
  }

  // A thin darker frame so the pane reads against the wall.
  ctx.fillStyle = "#5d2f18";
  ctx.fillRect(0, 0, w, 1);
  ctx.fillRect(0, h - 1, w, 1);
  ctx.fillRect(0, 0, 1, h);
  ctx.fillRect(w - 1, 0, 1, h);
}

/**
 * A row of window-pane variants for one window kind, so every pane of that kind can be drawn in a
 * single call. Variant `variants - 1` can be given a cat silhouette.
 */
export function makePaneAtlas(kind: PaneKind, variants: number, catVariant?: number): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = PANE_CELL.w * variants;
  c.height = PANE_CELL.h;
  const ctx = c.getContext("2d")!;
  for (let i = 0; i < variants; i++) {
    ctx.save();
    ctx.translate(i * PANE_CELL.w, 0);
    drawPane(ctx, kind, i + 1, i === catVariant);
    ctx.restore();
  }
  return canvasTexture(c, true);
}

function alphaTexture(w: number, h: number, alpha: (u: number, v: number) => number): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, alpha((x + 0.5) / w, (y + 0.5) / h))));
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(c, false);
}

/** A soft warm halo around a lit window that melts away before the quad's edge, so it never shows a box outline. */
export function makeWindowHaloTexture(): CanvasTexture {
  return alphaTexture(64, 64, haloAlpha);
}

/** A pool of window light on the cobbles that widens, blurs and fades as it travels away from the wall. */
export function makeGroundSpillTexture(): CanvasTexture {
  return alphaTexture(96, 96, poolAlpha);
}

/** A paw-print shop sign. */
export type SignKind = "paw" | "cup" | "bread";

export function makeSignTexture(kind: SignKind = "paw"): CanvasTexture {
  const w = 48;
  const h = 32;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = kind === "paw" ? "#2f5d4a" : "#6b4228";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#e9d8a8";
  ctx.fillRect(1, 1, w - 2, 2);
  ctx.fillRect(1, h - 3, w - 2, 2);
  ctx.fillRect(1, 1, 2, h - 2);
  ctx.fillRect(w - 3, 1, 2, h - 2);
  ctx.fillStyle = "#f4e6b8";
  if (kind === "paw") {
    // Pad and four toes.
    ctx.fillRect(18, 17, 12, 8);
    ctx.fillRect(16, 19, 2, 4);
    ctx.fillRect(30, 19, 2, 4);
    for (const [x, y] of [[13, 12], [19, 8], [27, 8], [33, 12]]) ctx.fillRect(x, y, 3, 4);
  } else if (kind === "cup") {
    // A coffee cup on its saucer with a curl of steam.
    ctx.fillRect(15, 14, 16, 10);
    ctx.fillRect(17, 24, 12, 2);
    ctx.fillRect(12, 26, 22, 2);
    ctx.fillRect(31, 16, 4, 2);
    ctx.fillRect(34, 16, 2, 6);
    ctx.fillRect(31, 20, 4, 2);
    ctx.fillStyle = "#c98a4a";
    ctx.fillRect(17, 15, 12, 2);
    ctx.fillStyle = "#f4e6b8";
    for (const [x, y] of [[19, 11], [20, 9], [19, 7], [25, 11], [26, 9], [25, 7]]) ctx.fillRect(x, y, 2, 2);
  } else {
    // A loaf with three cuts.
    ctx.fillRect(12, 14, 24, 10);
    ctx.fillRect(14, 12, 20, 2);
    ctx.fillRect(16, 10, 16, 2);
    ctx.fillStyle = "#6b4228";
    for (const x of [18, 23, 28]) ctx.fillRect(x, 13, 2, 5);
  }
  return canvasTexture(c, true);
}

/** A small paper notice pinned to a wall. */
export function makePosterTexture(seed: number): CanvasTexture {
  const rand = mulberry32(seed * 313 + 5);
  const w = 24;
  const h = 32;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#e8dcc0";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#cdbf9c";
  ctx.fillRect(0, h - 3, w, 3);
  const inks = ["#b0412c", "#2f5d4a", "#3a3a5a"];
  ctx.fillStyle = inks[Math.floor(rand() * inks.length)];
  ctx.fillRect(3, 3, w - 6, 4);
  ctx.fillStyle = "#5a5040";
  for (let y = 10; y < h - 6; y += 3) ctx.fillRect(3, y, 6 + Math.floor(rand() * (w - 10)), 1);
  ctx.fillStyle = "#c9a03a";
  ctx.fillRect(w - 8, h - 12, 5, 5);
  return canvasTexture(c, true);
}
