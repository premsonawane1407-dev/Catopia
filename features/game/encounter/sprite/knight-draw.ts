// Paints the Forgotten Knight into a pixel buffer from the rig's current pose: dark cat, icy eyes, dark steel armour with bronze trim, a tattered crimson
// scarf and cloak, and a runed greatsword that glows. Parts are painted back to front; the cloak, tail and scarf follow chains of joints that the caller
// springs for secondary motion. Facing right; the caller flips the picture for the other way.
import type { Rig } from "../characters/rig";
import { SpritePainter, PPU, type SpriteDim } from "./painter-base";
import { mixColor, type PartStyle, type PixelBuffer } from "./raster";
import { CAPE_JOINTS, SCARF_JOINTS, SWORD, TAIL_JOINTS } from "./knight-rig";

export { PPU };

/** The picture's size and where the feet are in it. */
export const SPRITE: SpriteDim = { w: 224, h: 208, footX: 112, footY: 190 };

export const PALETTE = {
  fur: { base: 0x1d1b2e, light: 0x3c3a5c, shade: 0x100e1c },
  furSoft: { base: 0x2a2840, light: 0x4a4870, shade: 0x181630 },
  armor: { base: 0x34304c, light: 0x7a7aa6, shade: 0x181630 },
  armorDark: { base: 0x242238, light: 0x4a4a74, shade: 0x121026 },
  trim: { base: 0x8a6a4a, light: 0xc8a272, shade: 0x4a3622 },
  crimson: { base: 0x8e1a34, light: 0xcc3a56, shade: 0x4c0c1e },
  crimsonDark: { base: 0x6a1228, light: 0xa02a44, shade: 0x38081a },
  leather: { base: 0x5c3c2a, light: 0x84583a, shade: 0x2c1a12 },
  blade: { base: 0x6c90e0, light: 0xe2f4ff, shade: 0x3a50a4 },
  bladeLine: 0x141840,
  eye: 0x8aefff,
  earInner: 0x8e3c5c,
  whisker: 0x9a98c0,
  line: 0x0a0914,
} as const;

type Part = { base: number; light: number; shade: number };
const style = (p: Part, extra: Partial<PartStyle> = {}): PartStyle => ({ base: p.base, light: p.light, shade: p.shade, line: PALETTE.line, ...extra });

export class KnightPainter extends SpritePainter {
  constructor(rig: Rig) {
    super(rig, SPRITE);
  }

  /** Paints the whole Knight (the rig must already have the pose applied). */
  paint(options: { sword?: boolean } = {}): PixelBuffer {
    const b = this.buffer;
    b.clear();
    const P = PALETTE;

    // ---- behind everything: the tail and the cloak
    this.ribbon(this.chain(TAIL_JOINTS, [-0.15, 0]), [0.05, 0.05, 0.042, 0.034, 0.026, 0.015], 0, style(P.fur));
    this.ribbon(this.chain(CAPE_JOINTS, [0, -0.21]), [0.07, 0.13, 0.17, 0.19, 0.2, 0.2], 4, style(P.crimsonDark, { depth: 2 }));

    // ---- the far side: arm and leg, in shadow
    this.part(() => {
      this.cap("thighF", 0, 0, 0, -0.4, 0.085, 0.07);
    }, style(P.armorDark));
    this.part(() => {
      this.cap("shinF", 0, 0, 0, -0.38, 0.07, 0.06);
      this.poly("footF", [-0.05, 0.02, 0.2, 0.0, 0.22, -0.05, -0.05, -0.05]);
    }, style(P.armorDark));
    this.part(() => {
      this.cap("upperF", 0, 0, 0, -0.27, 0.06, 0.05);
      this.cap("foreF", 0, 0, 0, -0.24, 0.05, 0.045);
      this.ell("handF", 0, -0.02, 0.05, 0.05);
    }, style(P.armorDark));

    // ---- the torso: a tabard hanging from the belt, the cuirass over it
    this.part(() => {
      this.poly("hips", [-0.15, 0.06, 0.15, 0.06, 0.17, -0.3, 0.02, -0.36, -0.17, -0.3]);
    }, style(P.furSoft, { depth: 2 }));
    this.part(() => {
      this.poly("chest", [-0.15, -0.3, -0.18, 0.08, -0.1, 0.25, 0.11, 0.25, 0.19, 0.09, 0.15, -0.3]);
    }, style(P.armor, { depth: 2 }));
    this.part(() => {
      this.poly("chest", [-0.15, -0.08, 0.15, -0.08, 0.16, -0.16, -0.15, -0.16]);
    }, style(P.leather));
    this.part(() => {
      this.poly("hips", [-0.16, 0.1, 0.17, 0.1, 0.17, 0.03, -0.16, 0.03]);
      this.ell("hips", 0.15, 0.065, 0.03, 0.03);
    }, style(P.trim));
    // a strap across the chest
    this.part(() => {
      this.poly("chest", [-0.14, 0.2, -0.08, 0.22, 0.15, -0.12, 0.1, -0.14]);
    }, style(P.leather, { line: null }));

    // ---- the near leg: thigh, greave, boot
    this.part(() => {
      this.cap("thighN", 0, 0, 0, -0.4, 0.095, 0.075);
    }, style(P.armor));
    this.part(() => {
      this.cap("shinN", 0, 0, 0, -0.38, 0.075, 0.065);
      this.ell("shinN", 0.0, -0.02, 0.085, 0.07);
    }, style(P.armor));
    this.part(() => {
      this.poly("footN", [-0.07, 0.04, 0.1, 0.05, 0.24, -0.01, 0.25, -0.06, -0.07, -0.06]);
    }, style(P.leather, { depth: 1 }));
    this.part(() => {
      this.poly("shinN", [-0.07, -0.3, 0.08, -0.3, 0.08, -0.35, -0.07, -0.35]);
    }, style(P.trim, { line: null }));

    // ---- the head
    this.part(() => {
      this.poly("head", [-0.11, 0.08, -0.17, 0.34, -0.01, 0.14]);
      this.poly("head", [0.04, 0.13, 0.13, 0.37, 0.17, 0.08]);
    }, style(P.fur));
    this.part(() => {
      this.poly("head", [-0.1, 0.11, -0.145, 0.27, -0.035, 0.135]);
    }, { base: P.earInner, line: null });
    this.part(() => {
      this.ell("head", 0, 0, 0.17, 0.145);
      this.ell("head", 0.14, -0.05, 0.09, 0.065);
    }, style(P.fur, { depth: 1 }));
    // the eye, a bright slit with a pixel of glow either side
    const eye = [0, 0];
    this.px("head", 0.1, 0.04, eye, 0);
    b.pixel(eye[0] - 1, eye[1], mixColor(P.eye, 0x101030, 0.55));
    b.pixel(eye[0], eye[1], P.eye);
    b.pixel(eye[0] + 1, eye[1], P.eye);
    b.pixel(eye[0] + 1, eye[1] - 1, mixColor(P.eye, 0x101030, 0.35));
    // the nose and whiskers
    const nose = [0, 0];
    this.px("head", 0.225, -0.03, nose, 0);
    b.pixel(nose[0], nose[1], P.earInner);
    for (const [dx, dy] of [
      [0.4, 0.04],
      [0.39, -0.03],
      [0.35, -0.11],
    ]) {
      const e = [0, 0];
      this.px("head", dx, dy, e, 0);
      const s = [0, 0];
      this.px("head", 0.19, -0.05, s, 0);
      b.line(s[0], s[1], e[0], e[1], P.whisker);
    }

    // ---- the scarf over the neck, and its tail
    this.ribbon(this.chain(SCARF_JOINTS, [-0.1, 0]), [0.05, 0.05, 0.045, 0.04], 0, style(P.crimson));
    this.part(() => {
      this.ell("neck", 0.01, 0.0, 0.15, 0.085);
    }, style(P.crimson));

    // ---- the near arm and its pauldron
    this.part(() => {
      this.cap("upperN", 0, 0, 0, -0.27, 0.075, 0.065);
    }, style(P.armor));
    this.part(() => {
      this.ell("upperN", 0.0, 0.01, 0.12, 0.09);
    }, style(P.armor, { depth: 2 }));
    this.part(() => {
      this.cap("foreN", 0, 0, 0, -0.24, 0.07, 0.06);
    }, style(P.armor));
    this.part(() => {
      this.ell("handN", 0, -0.01, 0.055, 0.055);
    }, style(P.leather));

    // ---- the sword
    if (options.sword !== false) this.paintSword();
    return b;
  }

  private paintSword(): void {
    const P = PALETTE;
    // the grip and pommel
    this.part(() => {
      this.poly("sword", [SWORD.pommel, -0.03, SWORD.guard, -0.03, SWORD.guard, 0.03, SWORD.pommel, 0.03]);
    }, style(P.leather));
    this.part(() => {
      this.ell("sword", SWORD.pommel, 0, 0.04, 0.04);
    }, style(P.trim));
    // the blade, a long wedge with a point; its glow is the bright edge
    this.part(() => {
      this.poly("sword", [SWORD.bladeStart, SWORD.halfWidth, SWORD.tip - 0.14, SWORD.halfWidth, SWORD.tip, 0, SWORD.tip - 0.14, -SWORD.halfWidth, SWORD.bladeStart, -SWORD.halfWidth]);
    }, { base: P.blade.base, light: P.blade.light, shade: P.blade.shade, line: P.bladeLine });
    // the guard over it
    this.part(() => {
      this.poly("sword", [-0.015, 0.12, 0.05, 0.1, 0.05, -0.1, -0.015, -0.12]);
    }, style(P.trim));
    // runes down the middle of the blade
    for (let k = 0; k < 6; k++) {
      const o = [0, 0];
      this.px("sword", 0.18 + k * 0.13, 0, o, 0);
      this.buffer.pixel(o[0], o[1], P.eye);
    }
  }
}

/** The blade as a segment from the base of the blade to the tip, in the rig root's plane (x forward, y up, world units). */
export function bladeSegment(rig: Rig): { a: [number, number]; b: [number, number] } {
  const e = rig.nodes[rig.id("sword")].matrixWorld.elements;
  const at = (x: number): [number, number] => [e[0] * x + e[12], e[1] * x + e[13]];
  return { a: at(SWORD.bladeStart), b: at(SWORD.tip) };
}
