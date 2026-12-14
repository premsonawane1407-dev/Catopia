// Paints the Fallen Sovereign: a slender black cat in a crown of spikes, a high spiked collar, a bodice and long gown set with magenta gems and rose-gold
// trim, a crimson-violet tattered cloak, a curled tail, a staff with a crystal head, and a crimson orb floating in her far hand. Facing right.
import type { Rig } from "../characters/rig";
import { mixColor, type PartStyle, type PixelBuffer } from "./raster";
import { PPU, SpritePainter, type SpriteDim } from "./painter-base";
import { S_CAPE, S_GOWN, S_TAIL, STAFF } from "./sovereign-rig";

/** A tall canvas: the staff raised overhead is the highest thing she does, and a swing reaches a long way forward. */
export const SOVEREIGN_SPRITE: SpriteDim = { w: 352, h: 336, footX: 160, footY: 300 };
export { PPU };

export const SPALETTE = {
  fur: { base: 0x1b1226, light: 0x3b2a52, shade: 0x0e0816 },
  gown: { base: 0x3a2350, light: 0x6a4a8c, shade: 0x1e1030 },
  gownDark: { base: 0x2a1840, light: 0x4a3068, shade: 0x160a26 },
  bodice: { base: 0x2c1a3e, light: 0x5a3c78, shade: 0x160a24 },
  gold: { base: 0xb98a6e, light: 0xf0c8a0, shade: 0x6e4a3a },
  cloak: { base: 0x80194a, light: 0xc23a72, shade: 0x470c30 },
  cloakDark: { base: 0x5a1040, light: 0x8e2a62, shade: 0x2c0626 },
  gem: 0xf0327e,
  gemLight: 0xff9ad0,
  eye: 0xff5cc0,
  earInner: 0xa03a78,
  orb: 0xff3a8c,
  orbCore: 0xffd6f0,
  staff: { base: 0x4a3040, light: 0x8a6070, shade: 0x241420 },
  line: 0x0a0610,
} as const;

type Part = { base: number; light: number; shade: number };
const style = (p: Part, extra: Partial<PartStyle> = {}): PartStyle => ({ base: p.base, light: p.light, shade: p.shade, line: SPALETTE.line, ...extra });

export class SovereignPainter extends SpritePainter {
  constructor(rig: Rig) {
    super(rig, SOVEREIGN_SPRITE);
  }

  private gem(joint: string, x: number, y: number, size = 0.03): void {
    this.part(() => {
      this.poly(joint, [x, y + size * 1.5, x + size, y, x, y - size * 1.5, x - size, y]);
    }, { base: SPALETTE.gem, light: SPALETTE.gemLight, shade: 0xa01858, line: 0x300820 });
  }

  /** Paints her (the rig must already have the pose applied). `orb` is how bright the orb in her far hand is, 0 to 1 (0 hides it). */
  paint(options: { orb?: number; staff?: boolean } = {}): PixelBuffer {
    const b = this.buffer;
    b.clear();
    const P = SPALETTE;

    // ---- behind everything: the tail and the cloak and the gown's trailing drape
    this.ribbon(this.chain(S_TAIL, [-0.2, 0]), [0.06, 0.06, 0.054, 0.046, 0.038, 0.028, 0.014], 0, style(P.fur));
    this.ribbon(this.chain(S_CAPE, [0, -0.26]), [0.08, 0.16, 0.22, 0.25, 0.27, 0.27, 0.27], 5, style(P.cloakDark, { depth: 2 }));
    this.ribbon(this.chain(S_GOWN, [0, -0.2]), [0.1, 0.13, 0.15, 0.15, 0.14], 3, style(P.gownDark, { depth: 2 }));

    // ---- the far side: leg and the arm that holds the orb
    this.part(() => {
      this.cap("thighF", 0, 0, 0, -0.5, 0.075, 0.06);
      this.cap("shinF", 0, 0, 0, -0.48, 0.06, 0.05);
      this.poly("footF", [-0.05, 0.03, 0.2, 0.0, 0.24, -0.05, -0.05, -0.05]);
    }, style(P.fur));
    this.part(() => {
      this.cap("upperF", 0, 0, 0, -0.3, 0.05, 0.042);
      this.cap("foreF", 0, 0, 0, -0.28, 0.042, 0.036);
      this.ell("handF", 0, -0.02, 0.05, 0.055);
    }, style(P.fur));
    // the orb, burning, with a few drifting shards
    const orb = options.orb ?? 1;
    if (orb > 0) {
      const o = [0, 0];
      this.px("handF", 0.02, 0.15, o, 0);
      const r = (0.13 + 0.02 * orb) * PPU;
      this.part(() => b.ellipse(o[0], o[1], r * 1.25, r * 1.25), { base: mixColor(0x3a0828, P.orb, 0.35 * orb), line: null });
      this.part(() => b.ellipse(o[0], o[1], r, r), { base: mixColor(0x6a1048, P.orb, orb), light: P.orbCore, shade: 0xa01858, line: 0x300820 });
      this.part(() => b.ellipse(o[0] - r * 0.2, o[1] - r * 0.2, r * 0.45, r * 0.45), { base: P.orbCore, line: null });
    }

    // ---- the gown and bodice
    this.part(() => {
      this.poly("hips", [-0.13, 0.08, 0.15, 0.08, 0.2, -0.5, 0.1, -1.0, -0.02, -1.04, -0.16, -0.8, -0.2, -0.5]);
    }, style(P.gown, { depth: 2 }));
    // the pale panel down the front of the gown, with trim and gems
    this.part(() => {
      this.poly("hips", [-0.02, 0.06, 0.1, 0.06, 0.11, -0.45, 0.04, -0.98, -0.05, -0.45]);
    }, style(P.gownDark, { depth: 1 }));
    this.part(() => {
      this.poly("hips", [-0.03, -0.45, 0.04, -0.52, 0.11, -0.45, 0.04, -0.38]);
    }, style(P.gold, { line: null }));
    this.gem("hips", 0.04, -0.45, 0.035);
    this.gem("hips", 0.04, -0.78, 0.03);
    this.part(() => {
      this.poly("chest", [-0.14, -0.32, -0.17, 0.12, -0.1, 0.3, 0.1, 0.3, 0.16, 0.1, 0.13, -0.32]);
    }, style(P.bodice, { depth: 2 }));
    this.part(() => {
      this.poly("chest", [-0.13, -0.16, 0.12, -0.16, 0.13, -0.24, -0.13, -0.24]);
    }, style(P.gold, { line: null }));
    this.gem("chest", 0.01, 0.12, 0.04);
    this.gem("chest", 0.01, -0.06, 0.03);
    this.gem("chest", 0.01, -0.2, 0.034);

    // ---- the near leg and its bare paw below the hem
    this.part(() => {
      this.cap("thighN", 0, 0, 0, -0.5, 0.085, 0.065);
      this.cap("shinN", 0, 0, 0, -0.48, 0.065, 0.052);
    }, style(P.fur));
    this.part(() => {
      this.poly("footN", [-0.06, 0.04, 0.12, 0.05, 0.26, -0.01, 0.27, -0.06, -0.06, -0.06]);
    }, style(P.fur, { depth: 1 }));
    this.part(() => {
      this.poly("shinN", [-0.07, -0.3, 0.07, -0.3, 0.07, -0.36, -0.07, -0.36]);
    }, style(P.gold, { line: null }));
    this.gem("shinN", 0, -0.33, 0.026);

    // ---- the head: tall ears, a spiked crown, a long muzzle, one burning eye
    this.part(() => {
      this.poly("head", [-0.12, 0.1, -0.19, 0.4, -0.01, 0.16]);
      this.poly("head", [0.05, 0.15, 0.15, 0.42, 0.2, 0.1]);
    }, style(P.fur));
    this.part(() => {
      this.poly("head", [-0.11, 0.13, -0.165, 0.32, -0.04, 0.16]);
    }, { base: P.earInner, line: null });
    // the crown: a band with spikes standing up between and behind the ears
    this.part(() => {
      this.poly("head", [-0.1, 0.14, -0.08, 0.3, -0.04, 0.17, -0.01, 0.34, 0.03, 0.18, 0.07, 0.3, 0.09, 0.15]);
    }, style(P.gold, { depth: 1 }));
    this.part(() => {
      this.ell("head", 0, 0, 0.17, 0.145);
      this.ell("head", 0.15, -0.05, 0.1, 0.065);
    }, style(P.fur, { depth: 1 }));
    const eye = [0, 0];
    this.px("head", 0.1, 0.04, eye, 0);
    b.pixel(eye[0] - 1, eye[1], mixColor(P.eye, 0x200820, 0.5));
    b.pixel(eye[0], eye[1], P.eye);
    b.pixel(eye[0] + 1, eye[1], P.eye);
    b.pixel(eye[0] + 1, eye[1] - 1, mixColor(P.eye, 0x200820, 0.3));
    b.pixel(eye[0], eye[1] - 1, mixColor(P.eye, 0x200820, 0.6));
    const nose = [0, 0];
    this.px("head", 0.235, -0.03, nose, 0);
    b.pixel(nose[0], nose[1], P.earInner);

    // ---- the high collar, spiked, standing behind and beside the head
    this.part(() => {
      this.poly("neck", [-0.14, -0.1, -0.22, 0.12, -0.15, 0.1, -0.12, 0.3, -0.05, 0.12, 0.0, 0.26, 0.05, 0.02, 0.1, -0.1]);
    }, style(P.cloak, { depth: 1 }));
    this.part(() => {
      this.ell("neck", 0.02, -0.03, 0.14, 0.08);
    }, style(P.gownDark));
    this.gem("neck", 0.04, -0.03, 0.022);

    // ---- the near arm with its rose-gold bracers
    this.part(() => {
      this.cap("upperN", 0, 0, 0, -0.3, 0.058, 0.048);
      this.cap("foreN", 0, 0, 0, -0.28, 0.048, 0.04);
    }, style(P.fur));
    this.part(() => {
      this.ell("upperN", 0, 0.02, 0.13, 0.095);
    }, style(P.cloak, { depth: 2 }));
    this.part(() => {
      this.poly("foreN", [-0.055, -0.04, 0.055, -0.04, 0.05, -0.16, -0.05, -0.16]);
    }, style(P.gold, { line: null }));
    this.part(() => {
      this.ell("handN", 0, -0.01, 0.05, 0.05);
    }, style(P.fur));

    // ---- the staff
    if (options.staff !== false) this.paintStaff();
    return b;
  }

  private paintStaff(): void {
    const P = SPALETTE;
    this.part(() => {
      this.poly("sword", [STAFF.pommel, -0.025, STAFF.head, -0.025, STAFF.head, 0.025, STAFF.pommel, 0.025]);
    }, style(P.staff));
    // the head: a ring of spikes round a crystal
    this.part(() => {
      this.ell("sword", STAFF.head, 0, 0.1, 0.1);
    }, { base: P.gold.base, light: P.gold.light, shade: P.gold.shade, line: P.line });
    this.part(() => {
      this.poly("sword", [STAFF.head + 0.04, 0.2, STAFF.head + 0.08, 0.06, STAFF.head + 0.18, 0.0, STAFF.head + 0.08, -0.06, STAFF.head + 0.04, -0.2, STAFF.head - 0.04, -0.05, STAFF.head - 0.04, 0.05]);
    }, style(P.gold, { line: null }));
    this.part(() => {
      this.ell("sword", STAFF.head, 0, 0.055, 0.055);
    }, { base: P.gem, light: P.gemLight, shade: 0xa01858, line: 0x300820 });
    // a couple of gems and a binding down the shaft
    for (const x of [0.5, 1.0]) {
      this.part(() => {
        this.poly("sword", [x - 0.03, 0.04, x + 0.03, 0.04, x + 0.03, -0.04, x - 0.03, -0.04]);
      }, style(P.gold, { line: null }));
    }
  }
}

/** The staff as a segment from where it can hurt to its tip, in the rig root's plane (x forward, y up, world units). */
export function staffSegment(rig: Rig): { a: [number, number]; b: [number, number] } {
  const e = rig.nodes[rig.id("sword")].matrixWorld.elements;
  const at = (x: number): [number, number] => [e[0] * x + e[12], e[1] * x + e[13]];
  return { a: at(STAFF.hitStart), b: at(STAFF.tip) };
}
