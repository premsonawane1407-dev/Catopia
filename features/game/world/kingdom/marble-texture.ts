// The hall's floor: slabs of dark polished marble laid in a chequer of two stones, grouted, veined and mottled the way real marble is. Three maps drawn on canvases,
// one tile of 2 x 2 slabs (each slab is `SLAB` world units across): the colour, the roughness (a slab is polished glass, the grout is dull) and the height (the grout is a groove).
import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace } from "three";
import { lcg } from "../part-list";

/** World units across one slab, and across one tile of the texture (2 x 2 slabs). */
export const SLAB = 2.0;
export const MARBLE_TILE = SLAB * 2;
const PX = 1024;
const SLAB_PX = PX / 2;

export interface MarbleTextures {
  color: CanvasTexture;
  roughness: CanvasTexture;
  height: CanvasTexture;
  dispose(): void;
}

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = PX;
  c.height = PX;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas for the marble");
  return [c, ctx];
}

function texture(c: HTMLCanvasElement, srgb: boolean): CanvasTexture {
  const t = new CanvasTexture(c);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** A vein: a wandering line across a slab, drawn as many short segments so its width and brightness can drift. */
function vein(ctx: CanvasRenderingContext2D, rand: () => number, x0: number, y0: number, w: number, h: number, tone: string, alpha: number, width: number): void {
  let x = x0 + rand() * w;
  let y = y0 + rand() * h;
  let a = rand() * Math.PI * 2;
  const steps = 60 + Math.floor(rand() * 60);
  ctx.lineCap = "round";
  for (let i = 0; i < steps; i++) {
    a += (rand() - 0.5) * 0.7;
    const len = 4 + rand() * 7;
    const nx = x + Math.cos(a) * len;
    const ny = y + Math.sin(a) * len;
    ctx.strokeStyle = tone;
    ctx.globalAlpha = alpha * (0.4 + rand() * 0.8);
    ctx.lineWidth = width * (0.5 + rand());
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    // a hairline branch now and then
    if (rand() < 0.07) {
      const b = a + (rand() - 0.5) * 1.8;
      ctx.lineWidth = width * 0.4;
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(nx + Math.cos(b) * len * 3, ny + Math.sin(b) * len * 3);
      ctx.stroke();
    }
    x = nx;
    y = ny;
  }
  ctx.globalAlpha = 1;
}

export function makeMarbleTextures(): MarbleTextures {
  const rand = lcg(4242);
  const [cc, color] = canvas();
  const [rc, rough] = canvas();
  const [hc, height] = canvas();
  color.fillStyle = "#050507";
  color.fillRect(0, 0, PX, PX);
  rough.fillStyle = "rgb(0, 214, 0)";
  rough.fillRect(0, 0, PX, PX);
  height.fillStyle = "rgb(30, 30, 30)";
  height.fillRect(0, 0, PX, PX);
  const GROUT = 5;
  const tones = [
    { base: "#22222d", light: "#3c3c4c", vein: "#a8a4c0" },
    { base: "#2f1d2b", light: "#52364a", vein: "#c498b0" },
    { base: "#1c242b", light: "#37485a", vein: "#98b8c8" },
  ];
  for (let sy = 0; sy < 2; sy++) {
    for (let sx = 0; sx < 2; sx++) {
      const x0 = sx * SLAB_PX + GROUT;
      const y0 = sy * SLAB_PX + GROUT;
      const w = SLAB_PX - GROUT * 2;
      const h = SLAB_PX - GROUT * 2;
      const tone = tones[(sx + sy) % 2 === 0 ? 0 : rand() < 0.5 ? 1 : 2];
      // the slab: a base colour with a soft glow of lighter stone, mottled
      color.fillStyle = tone.base;
      color.fillRect(x0, y0, w, h);
      const g = color.createRadialGradient(x0 + w * (0.3 + rand() * 0.4), y0 + h * (0.3 + rand() * 0.4), 10, x0 + w / 2, y0 + h / 2, w * 0.75);
      g.addColorStop(0, tone.light);
      g.addColorStop(1, "rgba(0,0,0,0)");
      color.globalAlpha = 0.65;
      color.fillStyle = g;
      color.fillRect(x0, y0, w, h);
      color.globalAlpha = 1;
      for (let i = 0; i < 26; i++) {
        const mx = x0 + rand() * w;
        const my = y0 + rand() * h;
        const r = 14 + rand() * 46;
        const mg = color.createRadialGradient(mx, my, 0, mx, my, r);
        mg.addColorStop(0, rand() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.12)");
        mg.addColorStop(1, "rgba(0,0,0,0)");
        color.fillStyle = mg;
        color.fillRect(mx - r, my - r, r * 2, r * 2);
      }
      // veins: a few bold ones, many fine ones; clipped to the slab
      color.save();
      color.beginPath();
      color.rect(x0, y0, w, h);
      color.clip();
      for (let i = 0; i < 3; i++) vein(color, rand, x0, y0, w, h, tone.vein, 0.22, 3.2);
      for (let i = 0; i < 9; i++) vein(color, rand, x0, y0, w, h, tone.vein, 0.12, 1.1);
      for (let i = 0; i < 2; i++) vein(color, rand, x0, y0, w, h, "#06060a", 0.4, 2.0);
      color.restore();
      // the slab is polished; the veins are a touch duller
      rough.fillStyle = "rgb(0, 26, 0)";
      rough.fillRect(x0, y0, w, h);
      rough.save();
      rough.beginPath();
      rough.rect(x0, y0, w, h);
      rough.clip();
      for (let i = 0; i < 3; i++) vein(rough, rand, x0, y0, w, h, "rgb(0, 90, 0)", 0.5, 3);
      for (let i = 0; i < 40; i++) {
        rough.globalAlpha = 0.08 + rand() * 0.1;
        rough.fillStyle = "rgb(0, 80, 0)";
        rough.fillRect(x0 + rand() * w, y0 + rand() * h, 2 + rand() * 24, 1 + rand() * 2);
      }
      rough.restore();
      height.fillStyle = "rgb(205, 205, 205)";
      height.fillRect(x0, y0, w, h);
    }
  }
  // chips at a few slab corners, where the grout has opened
  for (let i = 0; i < 14; i++) {
    const x = (rand() < 0.5 ? 0 : SLAB_PX) + (rand() < 0.5 ? GROUT : SLAB_PX - GROUT - 12) + rand() * 6;
    const y = (rand() < 0.5 ? 0 : SLAB_PX) + (rand() < 0.5 ? GROUT : SLAB_PX - GROUT - 12) + rand() * 6;
    color.fillStyle = "#08080b";
    color.fillRect(x, y, 6 + rand() * 8, 6 + rand() * 8);
    rough.fillStyle = "rgb(0, 230, 0)";
    rough.fillRect(x, y, 10, 10);
  }
  const maps = { color: texture(cc, true), roughness: texture(rc, false), height: texture(hc, false) };
  return {
    ...maps,
    dispose() {
      for (const t of Object.values(maps)) t.dispose();
    },
  };
}
