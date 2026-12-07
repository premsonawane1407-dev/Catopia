// The pictures in the stained glass: drawn on a canvas, once per window. Diamond quarries of coloured glass (a few shades of each palette, lighter in
// the middle of each piece as real glass is), held by dark lead came, with a leaded medallion for each pane: a cat's face in gold, a crown, a star, a rosette.
// The same picture is used on the glass itself and on the patches of coloured light it throws on the floor.
import { CanvasTexture, Color, LinearMipmapLinearFilter, SRGBColorSpace } from "three";
import type { GlassWindow } from "./layout";
import { panesOf } from "./windows";
import { archRise } from "./kit";
import { lcg } from "../part-list";
import { bakeGlass } from "./glass-bake";

/** Four palettes (deep, mid, bright, glow, dark, accent, pale): moonlit blues, amber and gold, crimson and rose, emerald and teal. */
export const GLASS_PALETTES: readonly (readonly string[])[] = [
  ["#17367f", "#2a5fc4", "#5e9ae6", "#9ccaff", "#1c2a63", "#46399a", "#d9ebff"],
  ["#8f4c0d", "#d28a1c", "#f0bd45", "#ffe08a", "#6b330a", "#bf5a18", "#fff0c4"],
  ["#6e0c19", "#ad1d2d", "#d8475a", "#f58a98", "#430916", "#8c2858", "#ffd2d8"],
  ["#0d5236", "#1c8456", "#48ba84", "#9aeec4", "#0b3a45", "#187482", "#d6fff0"],
];

/** The average colour of a palette (the tint of its shaft of light). */
export function paletteTint(index: number): Color {
  const c = new Color(0, 0, 0);
  const p = GLASS_PALETTES[((index % 4) + 4) % 4];
  for (const hex of [p[1], p[2], p[3]]) c.add(new Color(hex));
  return c.multiplyScalar(1 / 3);
}

const LEAD = "#0b0a0e";

export function drawCat(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, dark: string): void {
  ctx.fillStyle = fill;
  // ears
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * r * 0.95, cy - r * 0.2);
    ctx.lineTo(cx + s * r * 0.78, cy - r * 1.15);
    ctx.lineTo(cx + s * r * 0.2, cy - r * 0.78);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 1.0, r * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dark;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + s * r * 0.38, cy - r * 0.08, r * 0.13, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.1, cy + r * 0.2);
  ctx.lineTo(cx + r * 0.1, cy + r * 0.2);
  ctx.lineTo(cx, cy + r * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1, r * 0.04);
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + s * r * 0.3, cy + r * 0.3 + i * r * 0.07);
    ctx.lineTo(cx + s * r * 0.88, cy + r * 0.28 + i * r * 0.2);
    ctx.stroke();
  }
}

function crown(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy + r * 0.5);
  ctx.lineTo(cx - r, cy - r * 0.3);
  ctx.lineTo(cx - r * 0.5, cy + r * 0.1);
  ctx.lineTo(cx, cy - r * 0.7);
  ctx.lineTo(cx + r * 0.5, cy + r * 0.1);
  ctx.lineTo(cx + r, cy - r * 0.3);
  ctx.lineTo(cx + r, cy + r * 0.5);
  ctx.closePath();
  ctx.fill();
}

/** A medallion: a ring of lead round a coloured disc with spokes, and a figure in it. */
function medallion(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, pal: readonly string[], figure: number, rand: () => number): void {
  const disc = ctx.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r);
  disc.addColorStop(0, pal[2]);
  disc.addColorStop(1, pal[0]);
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  // an outer ring of small coloured lozenges
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.fillStyle = pal[(i + (rand() < 0.3 ? 1 : 0)) % 2 === 0 ? 4 : 5];
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  if (figure === 0) drawCat(ctx, cx, cy + r * 0.06, r * 0.5, pal[3], pal[4]);
  else if (figure === 1) crown(ctx, cx, cy, r * 0.5, pal[3]);
  else {
    ctx.fillStyle = pal[3];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a - 0.2) * r * 0.2, cy + Math.sin(a - 0.2) * r * 0.2);
      ctx.lineTo(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62);
      ctx.lineTo(cx + Math.cos(a + 0.2) * r * 0.2, cy + Math.sin(a + 0.2) * r * 0.2);
      ctx.closePath();
      ctx.fill();
    }
  }
  // lead: the ring, the figure's outline is left to the glass, spokes
  ctx.strokeStyle = LEAD;
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.5, r * 0.04);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
  ctx.stroke();
}

/** Cells of the glass: the size of a typical piece, in world units. Real stained glass is cut in pieces of a hand's breadth or less. */
const PIECE = 0.34;

function rgbOf(hex: string): [number, number, number] {
  const c = new Color(hex);
  return [c.r * 255, c.g * 255, c.b * 255];
}

/**
 * Draws a window's picture, in the manner of the old glaziers: the pane is cut into irregular pieces (Voronoi cells with a jitter, each a different size), every piece
 * is its own glass (a shade from the window's palette, drifting from deep to bright across the pane, lighter at its heart as real glass is, with rolled-glass ripples
 * in it), and the pieces are held by dark lead came. A small leaded medallion marks the middle of each pane. `pxPerUnit` is how many pixels a world unit of glass gets.
 */
export function makeGlassTexture(win: Pick<GlassWindow, "kind" | "width" | "height" | "palette" | "seed">, pxPerUnit = 150): CanvasTexture {
  const rand = lcg(win.seed * 7 + 3);
  const W = Math.min(1024, Math.max(96, Math.round(win.width * pxPerUnit)));
  const H = Math.min(1280, Math.max(96, Math.round(win.height * pxPerUnit)));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas for the glass");
  const pal = GLASS_PALETTES[((win.palette % 4) + 4) % 4];
  const accentPal = GLASS_PALETTES[(((win.palette + 1 + (win.seed % 3)) % 4) + 4) % 4];
  const ramp = [rgbOf(pal[4]), rgbOf(pal[0]), rgbOf(pal[1]), rgbOf(pal[2]), rgbOf(pal[3])];
  const accent = [rgbOf(accentPal[1]), rgbOf(accentPal[2])];
  const lead = rgbOf(LEAD);
  const seed = win.seed * 13 + 5;
  const cell = Math.max(18, Math.round(PIECE * pxPerUnit));
  ctx.putImageData(new ImageData(bakeGlass({ width: W, height: H, cell, seed, ramp, accent, lead }), W, H), 0, 0);

  // A leaded medallion in the middle of each pane: a ring of lead round a coloured disc, and a figure in it.
  for (const p of panesOf({ kind: win.kind, width: win.width, height: win.height })) {
    const px = (win.width / 2 + p.x) * (W / win.width);
    if (p.kind === "arch") {
      const rise = archRise(p.w, p.spring);
      const r = p.w * 0.25 * (W / win.width);
      medallion(ctx, px, H - (p.y + rise * 0.62) * (H / win.height), r, pal, 0, rand);
    } else {
      const r = (p.w / 2) * (W / win.width);
      medallion(ctx, px, H - (p.y + p.w / 2) * (H / win.height), r, pal, 2, rand);
    }
  }
  ctx.strokeStyle = LEAD;
  ctx.lineWidth = Math.max(4, cell * 0.16);
  ctx.strokeRect(0, 0, W, H);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
