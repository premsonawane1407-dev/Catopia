/* eslint-disable react-hooks/immutability -- the kitten's breathing and blinking are driven in place every frame */

// The kitten on the throne: a small white pixel-art cat with a flat little face, big dark eyes, a tiny pink nose, small ears, and a pink ribbon on one ear.
// She sleeps curled up on the dark red cushion, breathing slowly, with a few little z's
// drifting up; when she is whispered to, she stirs, yawns, stretches and sits up, paws together, and blinks. She is a painted sprite (drawn on canvases, once),
// lit by the hall's light and every flame near her.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, Color, MeshBasicMaterial, MeshStandardMaterial, NearestFilter, NearestMipmapNearestFilter, PlaneGeometry, SRGBColorSpace, type Mesh, type PointLight } from "three";
import type { TierSpec } from "../../quality/tiers";
import { withFlameLights } from "../../render/flame-lights";
import { flicker } from "./fire-sources";
import { lcg } from "../part-list";
import type { WorldFx } from "../world-fx";

const W = 512;
const H = 640;

type Ctx = CanvasRenderingContext2D;

/** Short soft strokes of fur along an ellipse's rim and across its body, so the edge is fluffy rather than a clean oval. */
function fur(ctx: Ctx, rand: () => number, cx: number, cy: number, rx: number, ry: number, count: number, length: number, tones: readonly string[]): void {
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const inner = 0.72 + rand() * 0.34;
    const x = cx + Math.cos(a) * rx * inner;
    const y = cy + Math.sin(a) * ry * inner;
    // strokes lean outward and a little downward (the fur's lie)
    const dir = a + (rand() - 0.5) * 0.7;
    const len = length * (0.5 + rand());
    ctx.strokeStyle = tones[Math.floor(rand() * tones.length)];
    ctx.lineWidth = 2 + rand() * 3.4;
    ctx.globalAlpha = 0.45 + rand() * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(dir) * len * 0.6, y + Math.sin(dir) * len * 0.6 + len * 0.1, x + Math.cos(dir) * len, y + Math.sin(dir) * len + len * 0.22);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function ellipse(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

function radial(ctx: Ctx, cx: number, cy: number, r: number, stops: readonly [number, string][]): CanvasGradient {
  const g = ctx.createRadialGradient(cx, cy - r * 0.25, r * 0.05, cx, cy, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

const WHITE_FUR = ["#fffefa", "#f5f5f0", "#ecece5", "#ffffff", "#e3e4e1"];

/** The pink satin bow: two loops, a knot and the short tails, with folds and a highlight. Drawn about (0,0), tilted by the caller. */
function bow(ctx: Ctx): void {
  const loop = (side: number) => {
    ctx.save();
    ctx.scale(side, 1);
    const g = ctx.createLinearGradient(0, -34, 70, 30);
    g.addColorStop(0, "#f7b6cf");
    g.addColorStop(0.5, "#e98db0");
    g.addColorStop(1, "#c76690");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.bezierCurveTo(22, -46, 70, -52, 82, -26);
    ctx.bezierCurveTo(90, -4, 76, 38, 52, 44);
    ctx.bezierCurveTo(30, 48, 14, 22, 6, 0);
    ctx.fill();
    // satin folds and the sheen
    ctx.strokeStyle = "rgba(160,60,100,0.5)";
    ctx.lineWidth = 2;
    for (const [a, b] of [[20, -4], [34, 6], [48, 14]]) {
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.quadraticCurveTo(a + 18, b - 24, a + 40, b - 8);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,236,244,0.8)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(26, -30);
    ctx.quadraticCurveTo(52, -42, 72, -22);
    ctx.stroke();
    ctx.restore();
  };
  // tails first (behind the loops)
  ctx.fillStyle = "#d7739b";
  ctx.beginPath();
  ctx.moveTo(-4, 6);
  ctx.lineTo(-30, 62);
  ctx.lineTo(-12, 56);
  ctx.lineTo(0, 70);
  ctx.lineTo(8, 8);
  ctx.fill();
  loop(1);
  loop(-1);
  // the knot
  const k = ctx.createRadialGradient(-3, -6, 2, 0, 0, 20);
  k.addColorStop(0, "#fbc7da");
  k.addColorStop(1, "#cf6f97");
  ctx.fillStyle = k;
  ctx.beginPath();
  ctx.ellipse(0, 2, 15, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,50,90,0.55)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.quadraticCurveTo(0, 2, -6, 14);
  ctx.moveTo(8, -8);
  ctx.quadraticCurveTo(2, 2, 7, 14);
  ctx.stroke();
}

export type KittenMode = "open" | "closed" | "yawn";

/** Paints the kitten sitting up. `mode` is her eyes and mouth: open, closed (a blink), or squeezed shut in a wide yawn. The sprite's feet rest at the bottom of the canvas. */
export function drawKitten(ctx: Ctx, mode: KittenMode): void {
  const closed = mode !== "open";
  const rand = lcg(77);
  ctx.clearRect(0, 0, W, H);

  // ---- the soft body: a round, fluffy loaf
  const body = radial(ctx, 256, 480, 170, [
    [0, "#ffffff"],
    [0.65, "#f3f3ee"],
    [1, "#d8d9d5"],
  ]);
  ellipse(ctx, 256, 478, 158, 112, body);
  fur(ctx, rand, 256, 478, 158, 112, 260, 26, WHITE_FUR);
  // the chest, a lighter patch under the chin
  ellipse(ctx, 256, 440, 78, 62, radial(ctx, 256, 440, 80, [[0, "rgba(255,246,234,0.9)"], [1, "rgba(255,246,234,0)"]]));

  // ---- ears (behind the head): small, rounded, pink inside
  for (const s of [-1, 1]) {
    const x = 256 + s * 112;
    ctx.save();
    ctx.translate(x, 206);
    ctx.rotate(s * 0.34);
    const g = ctx.createLinearGradient(0, -60, 0, 36);
    g.addColorStop(0, "#fffefa");
    g.addColorStop(1, "#d9dad6");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-42, 34);
    ctx.quadraticCurveTo(-44, -30, -4, -62);
    ctx.quadraticCurveTo(40, -34, 44, 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(236,160,160,0.75)";
    ctx.beginPath();
    ctx.moveTo(-22, 26);
    ctx.quadraticCurveTo(-24, -14, -2, -36);
    ctx.quadraticCurveTo(22, -16, 24, 26);
    ctx.closePath();
    ctx.fill();
    // tufts in the ear
    ctx.strokeStyle = "rgba(255,246,232,0.9)";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(-10 + i * 4, 28);
      ctx.quadraticCurveTo(-8 + i * 4, 4, -4 + i * 4, -12);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- the head: broad and round, fuller at the cheeks
  const head = radial(ctx, 256, 300, 150, [
    [0, "#ffffff"],
    [0.7, "#f5f5f1"],
    [1, "#d9dad6"],
  ]);
  ellipse(ctx, 256, 296, 138, 118, head);
  ellipse(ctx, 160, 340, 70, 56, "rgba(244,226,204,0.8)");
  ellipse(ctx, 352, 340, 70, 56, "rgba(244,226,204,0.8)");
  fur(ctx, rand, 256, 296, 138, 118, 230, 24, WHITE_FUR);
  // a soft shade under the brow and the chin, a blush on the cheeks
  ellipse(ctx, 256, 410, 96, 22, "rgba(190,150,115,0.22)");
  ellipse(ctx, 186, 350, 36, 20, "rgba(238,170,160,0.25)");
  ellipse(ctx, 326, 350, 36, 20, "rgba(238,170,160,0.25)");

  // ---- the eyes: big, dark and round, with a ring of lighter brown and bright catchlights
  for (const s of [-1, 1]) {
    const ex = 256 + s * 52;
    const ey = 304;
    // the soft lids and the shadow round the eye
    ellipse(ctx, ex, ey + 2, 40, 38, "rgba(176,132,98,0.28)");
    if (closed) {
      ctx.strokeStyle = "#5a4034";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - 24, ey + 2);
      ctx.quadraticCurveTo(ex, ey + 18, ex + 24, ey + 2);
      ctx.stroke();
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(ex + i * 12, ey + 10);
        ctx.lineTo(ex + i * 15, ey + 18);
        ctx.stroke();
      }
    } else {
      ellipse(ctx, ex, ey, 32, 33, radial(ctx, ex, ey, 34, [[0, "#3b2a22"], [0.6, "#241813"], [1, "#150e0b"]]));
      // a faint warm ring near the rim, as in the photograph
      ctx.strokeStyle = "rgba(120,78,50,0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 27, 28, 0, 0, Math.PI * 2);
      ctx.stroke();
      // catchlights: a big one up and in, a small one down and out
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.ellipse(ex - s * 10 + 4 * s, ey - 12, 8.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.ellipse(ex + s * 12, ey + 13, 4, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      // the upper lid line
      ctx.strokeStyle = "rgba(70,48,38,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ex, ey + 2, 34, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  }

  // ---- nose, mouth and whiskers
  const nose = ctx.createLinearGradient(0, 336, 0, 358);
  nose.addColorStop(0, "#f2a9a6");
  nose.addColorStop(1, "#d97f86");
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(240, 342);
  ctx.quadraticCurveTo(256, 334, 272, 342);
  ctx.quadraticCurveTo(268, 356, 256, 362);
  ctx.quadraticCurveTo(244, 356, 240, 342);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,72,64,0.7)";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  if (mode === "yawn") {
    // a wide yawn: an open mouth, dark and pink inside, a curled tongue, two tiny fangs
    ctx.fillStyle = "#6a2432";
    ctx.beginPath();
    ctx.ellipse(256, 392, 31, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e07a8c";
    ctx.beginPath();
    ctx.ellipse(256, 410, 21, 17, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = "#fff8ee";
    for (const x of [243, 269]) {
      ctx.beginPath();
      ctx.moveTo(x - 4, 366);
      ctx.lineTo(x + 4, 366);
      ctx.lineTo(x, 380);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(256, 362);
    ctx.lineTo(256, 366);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(256, 362);
    ctx.lineTo(256, 372);
    ctx.moveTo(256, 372);
    ctx.quadraticCurveTo(246, 386, 232, 378);
    ctx.moveTo(256, 372);
    ctx.quadraticCurveTo(266, 386, 280, 378);
    ctx.stroke();
  }
  // pale whiskers, a few
  ctx.strokeStyle = "rgba(255,250,242,0.75)";
  ctx.lineWidth = 1.6;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(256 + s * 46, 366 + i * 5);
      ctx.quadraticCurveTo(256 + s * 100, 368 + i * 14 - 6, 256 + s * (146 + i * 6), 366 + i * 22);
      ctx.stroke();
    }
  }
  // the dark specks of whisker pores
  ctx.fillStyle = "rgba(120,80,60,0.45)";
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) ctx.fillRect(256 + s * (36 + (i % 3) * 8), 368 + Math.floor(i / 3) * 8, 2, 2);

  // ---- the front paws together on the cushion
  for (const s of [-1, 1]) {
    const px = 256 + s * 44;
    ellipse(ctx, px, 552, 46, 40, radial(ctx, px, 552, 48, [[0, "#ffffff"], [1, "#d9dad6"]]));
    fur(ctx, rand, px, 552, 46, 40, 40, 14, WHITE_FUR);
    ctx.strokeStyle = "rgba(150,105,80,0.55)";
    ctx.lineWidth = 2;
    for (const t of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(px + t * 14, 566);
      ctx.lineTo(px + t * 14, 582);
      ctx.stroke();
    }
  }
  // the crease where the chin meets the chest
  ctx.strokeStyle = "rgba(180,140,110,0.3)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(190, 408);
  ctx.quadraticCurveTo(256, 430, 322, 408);
  ctx.stroke();

  // ---- the bow, on the viewer's left ear
  ctx.save();
  ctx.translate(162, 168);
  ctx.rotate(-0.34);
  ctx.scale(0.95, 0.95);
  bow(ctx);
  ctx.restore();
}

/** The kitten curled up asleep: a round loaf on the cushion, her chin on her paws, her tail round the front, her eyes shut, the bow on her ear. */
export function drawSleeping(ctx: Ctx): void {
  const rand = lcg(31);
  ctx.clearRect(0, 0, W, H);
  // a hollow in the cushion under her
  ellipse(ctx, 262, 600, 215, 24, "rgba(35,8,10,0.45)");
  // body: a wide soft loaf, with the haunch rising at the back
  const body = radial(ctx, 285, 505, 200, [[0, "#ffffff"], [0.62, "#f2f2ee"], [1, "#d5d6d2"]]);
  ellipse(ctx, 290, 520, 190, 92, body);
  fur(ctx, rand, 290, 520, 190, 92, 300, 26, WHITE_FUR);
  ellipse(ctx, 395, 535, 98, 68, radial(ctx, 395, 535, 100, [[0, "#ffffff"], [1, "#d7d8d4"]]));
  fur(ctx, rand, 395, 535, 98, 68, 110, 20, WHITE_FUR);
  // the tail, curled round the front, thick and fluffy
  ctx.lineCap = "round";
  for (const [lw, col] of [[46, "#dedfdb"], [38, "#f0f0ec"], [24, "#ffffff"]] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(452, 560);
    ctx.bezierCurveTo(470, 606, 380, 618, 300, 606);
    ctx.stroke();
  }
  fur(ctx, rand, 380, 600, 80, 16, 40, 16, WHITE_FUR);
  // ears, small and round
  for (const [x, y, rot] of [[125, 420, -0.5], [286, 410, 0.3]] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    const g = ctx.createLinearGradient(0, -52, 0, 30);
    g.addColorStop(0, "#fffefa");
    g.addColorStop(1, "#d9dad6");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-38, 30);
    ctx.quadraticCurveTo(-40, -26, -4, -54);
    ctx.quadraticCurveTo(36, -30, 40, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(236,160,160,0.7)";
    ctx.beginPath();
    ctx.moveTo(-20, 24);
    ctx.quadraticCurveTo(-22, -12, -2, -32);
    ctx.quadraticCurveTo(20, -14, 22, 24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // the head, resting on her paws a little to the left
  ellipse(ctx, 205, 492, 116, 94, radial(ctx, 205, 492, 130, [[0, "#ffffff"], [0.7, "#f4f4ef"], [1, "#d9dad6"]]));
  ellipse(ctx, 130, 520, 56, 44, "rgba(235,236,231,0.8)");
  ellipse(ctx, 282, 520, 56, 44, "rgba(235,236,231,0.8)");
  fur(ctx, rand, 205, 492, 116, 94, 200, 22, WHITE_FUR);
  ellipse(ctx, 160, 538, 30, 17, "rgba(238,170,160,0.25)");
  ellipse(ctx, 252, 538, 30, 17, "rgba(238,170,160,0.25)");
  // closed eyes: two soft curves with a few lashes
  ctx.strokeStyle = "#5a4034";
  ctx.lineCap = "round";
  for (const x of [162, 246]) {
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 26, 500);
    ctx.quadraticCurveTo(x, 522, x + 26, 500);
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 13, 511);
      ctx.lineTo(x + i * 16, 520);
      ctx.stroke();
    }
  }
  // nose and mouth
  ctx.fillStyle = "#e48f94";
  ctx.beginPath();
  ctx.moveTo(192, 535);
  ctx.quadraticCurveTo(206, 528, 220, 535);
  ctx.quadraticCurveTo(216, 548, 206, 553);
  ctx.quadraticCurveTo(196, 548, 192, 535);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,72,64,0.65)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(206, 553);
  ctx.lineTo(206, 560);
  ctx.moveTo(206, 560);
  ctx.quadraticCurveTo(197, 570, 186, 564);
  ctx.moveTo(206, 560);
  ctx.quadraticCurveTo(215, 570, 226, 564);
  ctx.stroke();
  // whiskers, a few, lying along the cushion
  ctx.strokeStyle = "rgba(255,250,242,0.7)";
  ctx.lineWidth = 1.5;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(206 + s * 38, 552 + i * 5);
      ctx.quadraticCurveTo(206 + s * 86, 556 + i * 12, 206 + s * (118 + i * 6), 560 + i * 16);
      ctx.stroke();
    }
  }
  // the paws, tucked under her chin
  for (const px of [152, 240]) {
    ellipse(ctx, px, 585, 40, 30, radial(ctx, px, 585, 42, [[0, "#ffffff"], [1, "#d9dad6"]]));
    fur(ctx, rand, px, 585, 40, 30, 24, 12, WHITE_FUR);
    ctx.strokeStyle = "rgba(150,105,80,0.5)";
    ctx.lineWidth = 2;
    for (const t of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(px + t * 12, 596);
      ctx.lineTo(px + t * 12, 608);
      ctx.stroke();
    }
  }
  // the bow, on the ear on the viewer's left
  ctx.save();
  ctx.translate(130, 392);
  ctx.rotate(-0.5);
  ctx.scale(0.85, 0.85);
  bow(ctx);
  ctx.restore();
}

/** A little z, to drift up from a sleeper: pale blue-white with a dark outline. */
function drawZ(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas for the z");
  ctx.font = "italic bold 96px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 9;
  ctx.strokeStyle = "rgba(30,24,70,0.85)";
  ctx.strokeText("z", 64, 70);
  ctx.fillStyle = "#e9f0ff";
  ctx.fillText("z", 64, 70);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const PIXEL_W = 96;
const PIXEL_H = 120;

function makeKittenTexture(draw: (ctx: Ctx) => void): CanvasTexture {
  const source = document.createElement("canvas");
  source.width = W;
  source.height = H;
  const ctx = source.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas for the kitten");
  draw(ctx);

  // Paint at full detail, then bake to a small nearest-neighbour sprite so each pose reads as crisp pixel art.
  const canvas = document.createElement("canvas");
  canvas.width = PIXEL_W;
  canvas.height = PIXEL_H;
  const pixelCtx = canvas.getContext("2d");
  if (!pixelCtx) throw new Error("no 2d canvas for the kitten sprite");
  pixelCtx.imageSmoothingEnabled = false;
  pixelCtx.drawImage(source, 0, 0, PIXEL_W, PIXEL_H);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = NearestMipmapNearestFilter;
  texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

/** How tall the kitten's picture is, the canvas's whole height (a small, round kitten: about the size of the reference against its throne). */
export const KITTEN_HEIGHT = 1.4;
/** The flag that is set when she has been woken (see the interaction in the map's data). */
export const KITTEN_AWAKE_FLAG = "kitten-awake";
/** Set when Act I: Rebirth has been played to its end: the throne is empty from then on, so the kitten is gone. */
export const ACT1_COMPLETE_FLAG = "act1-rebirth-complete";

export interface KittenProps {
  /** Where her feet rest: the middle of the cushion's top. */
  position: [number, number, number];
  motion: boolean;
  /** The world's shared effects: the story flags say whether she has been woken. */
  fx: WorldFx;
}

/** The waking, in seconds: she twitches, yawns (stretching up), shuts her eyes, then opens them and sits. */
const WAKE = { twitchEnd: 0.55, yawnEnd: 1.7, closedEnd: 2.05 };

type Pose = "asleep" | "yawn" | "closed" | "open";

export function Kitten({ position, motion, fx }: KittenProps) {
  const mesh = useRef<Mesh>(null);
  const zs = useRef<(Mesh | null)[]>([]);
  const textures = useMemo(
    () => ({ asleep: makeKittenTexture(drawSleeping), yawn: makeKittenTexture((c) => drawKitten(c, "yawn")), closed: makeKittenTexture((c) => drawKitten(c, "closed")), open: makeKittenTexture((c) => drawKitten(c, "open")), z: drawZ() }),
    [],
  );
  const material = useMemo(() => {
    const m = new MeshStandardMaterial({
      map: textures.asleep,
      // a little of her own glow, so the pale coat stays readable in the dark and never goes grey
      emissive: new Color("#fff6ea"),
      emissiveMap: textures.asleep,
      emissiveIntensity: 0.5,
      roughness: 1,
      metalness: 0,
      transparent: true,
      alphaTest: 0.04,
    });
    withFlameLights(m);
    return m;
  }, [textures]);
  const zMaterial = useMemo(() => new MeshBasicMaterial({ map: textures.z, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }), [textures]);
  const geometry = useMemo(() => {
    const g = new PlaneGeometry((KITTEN_HEIGHT * W) / H, KITTEN_HEIGHT);
    g.translate(0, KITTEN_HEIGHT / 2, 0);
    return g;
  }, []);
  const zGeometry = useMemo(() => new PlaneGeometry(0.3, 0.3), []);
  const sim = useRef({ phase: "asleep" as "asleep" | "waking" | "awake", started: false, wokeAt: 0, pose: "asleep" as Pose, wanted: "asleep" as Pose, fade: 1, nextBlink: 3, blinkEnd: -1, rng: 4242 });
  useEffect(
    () => () => {
      Object.values(textures).forEach((t) => t.dispose());
      material.dispose();
      zMaterial.dispose();
      geometry.dispose();
      zGeometry.dispose();
    },
    [textures, material, zMaterial, geometry, zGeometry],
  );

  useFrame(({ clock }, delta) => {
    const m = mesh.current;
    if (!m) return;
    // after the act the throne is empty (the kitten was the Sovereign, and the Sovereign is gone)
    const gone = fx.flags.has(ACT1_COMPLETE_FLAG);
    m.visible = !gone;
    if (gone) {
      for (const z of zs.current) if (z) z.visible = false;
      return;
    }
    const s = sim.current;
    const t = motion ? clock.elapsedTime : 0;
    const dt = Math.min(delta, 0.05);
    const awakeFlag = fx.flags.has(KITTEN_AWAKE_FLAG);
    if (!s.started) {
      s.started = true;
      // woken in an earlier visit: she is simply awake
      if (awakeFlag) {
        s.phase = "awake";
        s.pose = s.wanted = "open";
        material.map = material.emissiveMap = textures.open;
      }
    }
    if (s.phase === "asleep" && awakeFlag) {
      s.phase = "waking";
      s.wokeAt = clock.elapsedTime;
    }
    let squash = 0;
    let twitch = 0;
    if (s.phase === "waking") {
      const w = clock.elapsedTime - s.wokeAt;
      if (w < WAKE.twitchEnd) {
        s.wanted = "asleep";
        twitch = Math.sin(w * 38) * 0.03 * Math.sin((w / WAKE.twitchEnd) * Math.PI);
      } else if (w < WAKE.yawnEnd) {
        s.wanted = "yawn";
        // she stretches up as she yawns, then settles
        squash = Math.sin(((w - WAKE.twitchEnd) / (WAKE.yawnEnd - WAKE.twitchEnd)) * Math.PI) * 0.06;
      } else if (w < WAKE.closedEnd) s.wanted = "closed";
      else {
        s.wanted = "open";
        s.phase = "awake";
        s.nextBlink = clock.elapsedTime + 2.5;
      }
    } else if (s.phase === "awake") {
      // blinking: every few seconds, a quick close and open
      if (s.wanted === "open" && clock.elapsedTime >= s.nextBlink) {
        s.wanted = "closed";
        s.blinkEnd = clock.elapsedTime + 0.14;
      } else if (s.wanted === "closed" && clock.elapsedTime >= s.blinkEnd) {
        s.wanted = "open";
        s.rng = (s.rng * 1664525 + 1013904223) >>> 0;
        s.nextBlink = clock.elapsedTime + 2.6 + (s.rng / 4294967296) * 4.4;
      }
    }
    // a change of pose is a quick dissolve (a blink is a direct swap)
    const quick = s.pose === "closed" || s.wanted === "closed" || s.pose === "open";
    if (s.pose !== s.wanted) {
      if (quick && s.phase === "awake") {
        s.pose = s.wanted;
        const map = textures[s.pose];
        material.map = material.emissiveMap = map;
      } else {
        s.fade -= dt * 10;
        if (s.fade <= 0) {
          s.pose = s.wanted;
          const map = textures[s.pose];
          material.map = material.emissiveMap = map;
          s.fade = 0;
        }
      }
    } else if (s.fade < 1) s.fade = Math.min(1, s.fade + dt * 7);
    material.opacity = s.pose === s.wanted ? s.fade : Math.max(0, s.fade);
    if (!motion) {
      m.scale.set(1, 1, 1);
      m.rotation.z = 0;
      return;
    }
    // breathing: asleep, slow and deep; awake, light
    const asleep = s.phase === "asleep" || (s.phase === "waking" && s.pose === "asleep");
    const breath = Math.sin(t * (asleep ? 1.1 : 1.7));
    const amount = asleep ? 0.024 : 0.011;
    m.scale.set(1 + breath * amount * 0.4, 1 + breath * amount + squash, 1);
    m.rotation.z = twitch + (asleep ? 0 : Math.sin(t * 0.6) * 0.012);
    // the z's: three of them drift up and to the right, one after the other, while she sleeps
    for (let i = 0; i < 3; i++) {
      const z = zs.current[i];
      if (!z) continue;
      const life = ((t * 0.32 + i / 3) % 1 + 1) % 1;
      const on = asleep ? 1 : 0;
      z.visible = on > 0 && life > 0.02;
      z.position.set(0.32 + life * 0.42 + Math.sin(life * 6) * 0.03, 0.62 + life * 0.62, 0.05);
      z.scale.setScalar(0.5 + life * 0.9);
      (z.material as MeshBasicMaterial).opacity = Math.sin(Math.min(1, life) * Math.PI) * 0.85 * on;
    }
  });

  const rise: [number, number, number] = [position[0], position[1] - 0.06, position[2] + 0.14];
  return (
    <group position={rise}>
      <mesh ref={mesh} geometry={geometry} material={material} receiveShadow />
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(el) => void (zs.current[i] = el)} geometry={zGeometry} material={zMaterial.clone()} renderOrder={9} visible={false} />
      ))}
    </group>
  );
}

export interface ThroneLightProps {
  /** The throne's own position (the middle of its foot). */
  throne: readonly [number, number, number];
  tier: TierSpec;
  motion: boolean;
}

/**
 * The throne is the hall's focal point, and it is black: a warm glow from the low candles and braziers in front lifts its carved front and the kitten, a deep
 * red one behind the seat back gives its horns and wings an edge against the dark (as the fire does in the reference).
 */
export function ThroneLights({ throne, tier, motion }: ThroneLightProps) {
  const front = useRef<PointLight>(null);
  const back = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    const t = motion ? clock.elapsedTime : 0;
    if (front.current) front.current.intensity = 26 * flicker(t, 0.31);
    if (back.current) back.current.intensity = 34 * flicker(t, 0.77);
  });
  if (tier.pointLights < 2) return null;
  return (
    <group>
      <pointLight ref={front} color="#ffb070" intensity={26} distance={13} decay={2} position={[throne[0], throne[1] + 4.2, throne[2] + 4.2]} />
      {tier.pointLights >= 4 && <pointLight ref={back} color="#ff5a30" intensity={34} distance={11} decay={2} position={[throne[0], throne[1] + 6.4, throne[2] - 0.2]} />}
    </group>
  );
}
