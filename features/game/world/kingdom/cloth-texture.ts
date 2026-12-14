// The pictures on the hall's cloth, drawn on canvases: the crimson carpet with its gold borders and a cat medallion; the heavy crimson banners with the gold
// cat insignia, a pole sleeve and a gold-fringed swallowtail end (the cut-out is the canvas's own transparency); the burgundy curtains with their deep pleats.
import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from "three";
import { lcg } from "../part-list";
import { drawCat } from "./glass-texture";

const GOLD = "#c9a23d";
const GOLD_DARK = "#8a6a22";

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas for the cloth");
  return [canvas, ctx];
}

function finish(canvas: HTMLCanvasElement, repeatV = false): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  if (repeatV) t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** A fine weave: faint crossing threads over the whole cloth. */
function weave(ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number, strength = 0.07): void {
  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = `rgba(0,0,0,${strength * (0.4 + rand() * 0.6)})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 2) {
    ctx.fillStyle = `rgba(255,200,200,${strength * 0.35 * rand()})`;
    ctx.fillRect(x, 0, 1, h);
  }
}

/** A wear of stains: darker blotches and a few pale scuffs. */
function wear(ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number, count: number): void {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 6 + rand() * 40;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rand() < 0.75 ? "rgba(10,0,4,0.22)" : "rgba(170,120,110,0.1)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** The carpet: 3.1 wide by 6.2 long per tile (it repeats along its length). */
export function makeCarpetTexture(): CanvasTexture {
  const rand = lcg(4211);
  const W = 256;
  const H = 512;
  const [canvas, ctx] = canvasOf(W, H);
  const base = ctx.createLinearGradient(0, 0, W, 0);
  base.addColorStop(0, "#5d0c19");
  base.addColorStop(0.5, "#7c1322");
  base.addColorStop(1, "#5d0c19");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  weave(ctx, W, H, rand, 0.1);
  // a lattice of lozenges in the field
  ctx.strokeStyle = "rgba(60,5,14,0.65)";
  ctx.lineWidth = 2;
  for (let y = -64; y < H + 64; y += 64) {
    for (let x = -64; x < W + 64; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x + 32, y);
      ctx.lineTo(x + 64, y + 32);
      ctx.lineTo(x + 32, y + 64);
      ctx.lineTo(x, y + 32);
      ctx.closePath();
      ctx.stroke();
    }
  }
  for (let y = 0; y < H; y += 64) {
    for (let x = 0; x < W; x += 64) {
      ctx.fillStyle = "rgba(201,162,61,0.16)";
      ctx.beginPath();
      ctx.arc(x + 32, y + 32, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // the medallion at the middle of the tile: a gold ring round a dark disc with a gold cat
  const cx = W / 2;
  const cy = H / 2;
  ctx.fillStyle = "#3c0710";
  ctx.beginPath();
  ctx.arc(cx, cy, 64, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = GOLD_DARK;
  ctx.beginPath();
  ctx.arc(cx, cy, 53, 0, Math.PI * 2);
  ctx.stroke();
  drawCat(ctx, cx, cy + 4, 32, GOLD, "#3c0710");
  // borders: a gold band, a dark band, a gold line, along both edges
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : W;
    const dir = side === 0 ? 1 : -1;
    const band = (off: number, width: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x0 + dir * off - (dir < 0 ? width : 0), 0, width, H);
    };
    band(0, 22, "#43080f");
    band(7, 3, GOLD);
    band(13, 2, GOLD_DARK);
    band(26, 6, GOLD);
    band(35, 2, GOLD_DARK);
    // a running pattern of small gold studs between the lines
    for (let y = 8; y < H; y += 32) {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(x0 + dir * 19, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  wear(ctx, W, H, rand, 26);
  return finish(canvas, true);
}

/** A hanging banner: crimson velvet, a pole sleeve at the top, a gold border, the gold cat insignia in a shield, and a swallowtail end with a gold fringe. */
export function makeBannerTexture(variant = 0): CanvasTexture {
  const rand = lcg(910 + variant * 17);
  const W = 192;
  const H = 704;
  const [canvas, ctx] = canvasOf(W, H);
  ctx.clearRect(0, 0, W, H);
  // the cut shape: straight sides and a swallowtail end
  const notch = H * 0.9;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, H - 6);
  ctx.lineTo(W / 2, notch);
  ctx.lineTo(0, H - 6);
  ctx.closePath();
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#7a1424");
  g.addColorStop(0.55, "#6a1020");
  g.addColorStop(1, "#4d0a16");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  weave(ctx, W, H, rand, 0.1);
  // pole sleeve
  ctx.fillStyle = "#4a0a15";
  ctx.fillRect(0, 0, W, 46);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 44, W, 4);
  // border
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(14, 52);
  ctx.lineTo(14, H - 40);
  ctx.lineTo(W / 2, notch - 28);
  ctx.lineTo(W - 14, H - 40);
  ctx.lineTo(W - 14, 52);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, 58);
  ctx.lineTo(22, H - 48);
  ctx.lineTo(W / 2, notch - 38);
  ctx.lineTo(W - 22, H - 48);
  ctx.lineTo(W - 22, 58);
  ctx.closePath();
  ctx.stroke();
  // the shield with the cat, and a crown above, a star below
  const cx = W / 2;
  ctx.fillStyle = "#3a0710";
  ctx.beginPath();
  ctx.moveTo(cx - 62, 150);
  ctx.lineTo(cx + 62, 150);
  ctx.lineTo(cx + 62, 300);
  ctx.quadraticCurveTo(cx + 62, 372, cx, 396);
  ctx.quadraticCurveTo(cx - 62, 372, cx - 62, 300);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 5;
  ctx.stroke();
  drawCat(ctx, cx, 262, 40, GOLD, "#3a0710");
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(cx - 34, 124);
  ctx.lineTo(cx - 34, 92);
  ctx.lineTo(cx - 17, 108);
  ctx.lineTo(cx, 84);
  ctx.lineTo(cx + 17, 108);
  ctx.lineTo(cx + 34, 92);
  ctx.lineTo(cx + 34, 124);
  ctx.closePath();
  ctx.fill();
  for (const [sx, sy, r] of [[cx, 470, 13], [cx - 34, 520, 8], [cx + 34, 520, 8]] as const) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.45;
      ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }
  // age: stains and a water-streaked foot
  wear(ctx, W, H, rand, 22);
  const streak = ctx.createLinearGradient(0, H * 0.6, 0, H);
  streak.addColorStop(0, "rgba(0,0,0,0)");
  streak.addColorStop(1, "rgba(0,0,0,0.3)");
  ctx.fillStyle = streak;
  ctx.fillRect(0, H * 0.6, W, H * 0.4);
  ctx.restore();
  // gold fringe along the swallowtail
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const left = t < 0.5;
    const u = left ? t * 2 : (t - 0.5) * 2;
    const x = left ? u * (W / 2) : W / 2 + u * (W / 2);
    const y = left ? H - 6 - u * (H - 6 - notch) : notch + u * (H - 6 - notch);
    ctx.beginPath();
    ctx.moveTo(x, y - 1);
    ctx.lineTo(x + (rand() - 0.5) * 2, Math.min(H - 1, y + 9));
    ctx.stroke();
  }
  return finish(canvas);
}

/** A heavy curtain: burgundy with deep vertical pleats painted in, a gold tie-back band and gold hem. */
export function makeCurtainTexture(): CanvasTexture {
  const rand = lcg(1313);
  const W = 128;
  const H = 768;
  const [canvas, ctx] = canvasOf(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#5a1022");
  g.addColorStop(1, "#3a0a16");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x++) {
    const pleat = Math.sin((x / W) * Math.PI * 2 * 4);
    ctx.fillStyle = pleat > 0 ? `rgba(255,150,160,${0.07 * pleat})` : `rgba(0,0,0,${-0.2 * pleat})`;
    ctx.fillRect(x, 0, 1, H);
  }
  weave(ctx, W, H, rand, 0.08);
  ctx.fillStyle = "#4a0a15";
  ctx.fillRect(0, 0, W, 40);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 38, W, 3);
  ctx.fillRect(0, H - 22, W, 4);
  ctx.fillStyle = GOLD_DARK;
  ctx.fillRect(0, H * 0.58, W, 14);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, H * 0.58 + 3, W, 3);
  wear(ctx, W, H, rand, 16);
  return finish(canvas);
}

/** The tapestry hung over the hidden door: a woven picture, faded with age: a crowned cat under an arch of leaves between two columns, in rust, teal and old gold on a deep red ground. */
export function makeTapestryTexture(): CanvasTexture {
  const rand = lcg(808);
  const W = 256;
  const H = 432;
  const [canvas, ctx] = canvasOf(W, H);
  const ground = ctx.createLinearGradient(0, 0, 0, H);
  ground.addColorStop(0, "#5a1c24");
  ground.addColorStop(1, "#431218");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, W, H);
  // borders: gold bands and a row of small diamonds
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.fillStyle = GOLD;
  for (let i = 0; i < 12; i++) {
    for (const y of [26, H - 26]) {
      ctx.beginPath();
      ctx.moveTo(28 + i * 18, y - 5);
      ctx.lineTo(28 + i * 18 + 5, y);
      ctx.lineTo(28 + i * 18, y + 5);
      ctx.lineTo(28 + i * 18 - 5, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  // two columns and an arch of leaves
  for (const x of [52, W - 52]) {
    ctx.fillStyle = "#2a5a58";
    ctx.fillRect(x - 10, 70, 20, H - 130);
    ctx.fillStyle = GOLD_DARK;
    ctx.fillRect(x - 15, 62, 30, 12);
    ctx.fillRect(x - 15, H - 64, 30, 10);
  }
  ctx.strokeStyle = "#3f7a5a";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(W / 2, 140, 76, Math.PI, 0);
  ctx.stroke();
  for (let i = 0; i < 18; i++) {
    const a = Math.PI + (i / 17) * Math.PI;
    ctx.fillStyle = i % 2 ? "#4f9a68" : "#2f6a4a";
    ctx.beginPath();
    ctx.ellipse(W / 2 + Math.cos(a) * 76, 140 + Math.sin(a) * 76, 9, 4, a + Math.PI / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // the cat, gold on a teal disc, with a crown
  ctx.fillStyle = "#1f4a52";
  ctx.beginPath();
  ctx.arc(W / 2, 200, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.stroke();
  drawCat(ctx, W / 2, 206, 44, GOLD, "#3a2a10");
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 24, 160);
  ctx.lineTo(W / 2 - 24, 136);
  ctx.lineTo(W / 2 - 12, 150);
  ctx.lineTo(W / 2, 128);
  ctx.lineTo(W / 2 + 12, 150);
  ctx.lineTo(W / 2 + 24, 136);
  ctx.lineTo(W / 2 + 24, 160);
  ctx.closePath();
  ctx.fill();
  // stars and a sea of small threads below
  ctx.fillStyle = "#c9a23d";
  for (let i = 0; i < 26; i++) {
    const x = 36 + rand() * (W - 72);
    const y = 290 + rand() * (H - 340);
    ctx.fillRect(x, y, 3, 3);
  }
  ctx.strokeStyle = "rgba(201,162,61,0.35)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(30, 300 + i * 18);
    ctx.bezierCurveTo(90, 280 + i * 18, 160, 320 + i * 18, W - 30, 300 + i * 18);
    ctx.stroke();
  }
  weave(ctx, W, H, rand, 0.1);
  wear(ctx, W, H, rand, 26);
  // fringe along the hem
  ctx.fillStyle = GOLD_DARK;
  for (let x = 6; x < W - 4; x += 5) ctx.fillRect(x, H - 8, 2, 8);
  return finish(canvas);
}
