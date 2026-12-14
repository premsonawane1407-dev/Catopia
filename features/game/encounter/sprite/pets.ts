// The two small characters the story needs besides the Knight and the Sovereign: the player's cat (an orange tabby) and the kitten asleep on the throne (cream, a pink
// bow, round and large-eyed; its eyes burn red as the throne wakes). Drawn with the same pixel painter as everything else, side-on and facing right, in the poses the
// story uses: standing, walking, curled asleep, waking, struck by a blast and lying fallen. The painter has no skeleton: each pose is a handful of shapes placed from a
// few numbers, which is all a character this small needs.
import { PixelBuffer, type PartStyle } from "./raster";
import type { SpriteDim } from "./painter-base";

export type PetKind = "cat" | "kitten";
export type PetPose = "stand" | "walk" | "sleep" | "wake" | "struck" | "fallen";

export interface PetOptions {
  kind: PetKind;
  pose: PetPose;
  /** Seconds: the walk's phase, and how far through a wake, a strike or a fall it is. */
  t: number;
  /** The kitten's red-eyed glow, 0 to 1. */
  glow?: number;
  /** A pale blue rim of life, 0 to 1 (the revival). */
  rim?: number;
}

/** 160 pixels to the unit, so a small cat is about 0.8 units from nose to tail. */
export const PET_PPU = 160;
export const PET_SPRITE: SpriteDim = { w: 128, h: 112, footX: 64, footY: 104 };

const PAL = {
  cat: { fur: { base: 0xd88a3c, light: 0xf2b868, shade: 0x9a5420 }, belly: 0xf4dcae, stripe: 0x7a4018, eye: 0x6ae06a, inner: 0xe89aa0 },
  kitten: { fur: { base: 0xf2e2c2, light: 0xfffaf0, shade: 0xc6ae86 }, belly: 0xfff4e0, stripe: 0xc6ae86, eye: 0x1a1420, inner: 0xf0a8b0 },
  line: 0x14101c,
  nose: 0xe87890,
  bow: { base: 0xf070a8, light: 0xffa8cc, shade: 0xb03c78 },
  glow: 0xff3a52,
} as const;

const style = (c: { base: number; light: number; shade: number }, extra: Partial<PartStyle> = {}): PartStyle => ({ base: c.base, light: c.light, shade: c.shade, line: PAL.line, ...extra });

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export class PetPainter {
  readonly buffer = new PixelBuffer(PET_SPRITE.w, PET_SPRITE.h);
  // the transform in force while a pose is drawn: a scale about the feet, then a turn about the body, then a shift
  private scale = 1;
  private turn = 0;
  private cx = 0;
  private cy = 24;
  private dx = 0;
  private dy = 0;

  /** A point given in the cat's own pixels (x forward, y up from the floor) as a pixel of the picture. */
  private at(x: number, y: number): [number, number] {
    const px = x * this.scale;
    const py = y * this.scale;
    const bx = this.cx * this.scale;
    const by = this.cy * this.scale;
    const rx = px - bx;
    const ry = py - by;
    const c = Math.cos(this.turn);
    const s = Math.sin(this.turn);
    const wx = bx + rx * c - ry * s + this.dx;
    const wy = by + rx * s + ry * c + this.dy;
    return [PET_SPRITE.footX + wx, PET_SPRITE.footY - wy];
  }

  private poly(pts: readonly number[]): void {
    const out: number[] = [];
    for (let i = 0; i < pts.length; i += 2) out.push(...this.at(pts[i], pts[i + 1]));
    this.buffer.polygon(out);
  }

  private cap(ax: number, ay: number, bx: number, by: number, ra: number, rb = ra): void {
    const a = this.at(ax, ay);
    const b = this.at(bx, by);
    this.buffer.capsule(a[0], a[1], b[0], b[1], ra * this.scale, rb * this.scale);
  }

  private ell(x: number, y: number, rx: number, ry: number, rot = 0): void {
    const c = this.at(x, y);
    this.buffer.ellipse(c[0], c[1], rx * this.scale, ry * this.scale, -(rot + this.turn));
  }

  private part(draw: () => void, s: PartStyle): void {
    this.buffer.beginPart();
    draw();
    this.buffer.endPart(s);
  }

  paint(o: PetOptions): PixelBuffer {
    const b = this.buffer;
    b.clear();
    const kit = o.kind === "kitten";
    const pal = PAL[o.kind];
    this.scale = kit ? 0.78 : 1;
    this.turn = 0;
    this.dx = 0;
    this.dy = 0;
    this.cx = 0;
    this.cy = 24;
    const phase = o.t * (kit ? 11 : 9.5);

    // the numbers that set the pose
    let bodyRy = kit ? 14.5 : 13;
    let bodyRx = kit ? 22 : 27;
    let headX = kit ? 22 : 26;
    let headY = kit ? 40 : 40;
    let legLen = 16;
    let bob = 0;
    let swing = 0;
    let asleep = false;
    let baseY = 26;
    let closed = false;
    if (o.pose === "walk") {
      swing = 9;
      bob = Math.abs(Math.sin(phase)) * 1.6;
    } else if (o.pose === "sleep" || o.pose === "wake") {
      // curled up asleep, then (wake) raising its head and drawing its legs under it, over about two and a half seconds
      const u = o.pose === "wake" ? ease(clamp01(o.t / 2.5)) : 0;
      asleep = u < 0.35;
      closed = asleep;
      legLen = lerp(2, 16, u);
      headX = lerp(16, 22, u);
      headY = lerp(15, 40, u);
      bodyRy = lerp(17, 14.5, u);
      bodyRx = lerp(24, 22, u);
    } else if (o.pose === "struck") {
      // thrown backwards: turned over onto its back and shifted away, the legs flung out
      const u = ease(clamp01(o.t / 0.7));
      this.turn = lerp(0, 1.25, u);
      this.dx = lerp(0, -10, u);
      this.dy = lerp(0, 12, u) * (1 - 0.7 * u);
      swing = lerp(9, -12, u);
    } else if (o.pose === "fallen") {
      // lying on its side on the floor: a low body, the head down, the legs stretched out, a little breath in it
      baseY = 12;
      bodyRy = 9 + Math.sin(o.t * 1.6) * 0.6;
      bodyRx = kit ? 20 : 27;
      headX = kit ? 22 : 31;
      headY = 10;
      legLen = 2;
      swing = 14;
      closed = true;
    }
    const cy = baseY + bob;
    const sleeping = o.pose === "sleep" || (o.pose === "wake" && asleep);

    // ---- the tail
    this.part(() => {
      const a = o.pose === "walk" ? Math.sin(phase * 0.5) * 4 : Math.sin(o.t * 2) * 2;
      this.cap(-bodyRx + 3, cy + 2, -bodyRx - 8, cy + 10 + a, 4.3, 3.6);
      this.cap(-bodyRx - 8, cy + 10 + a, -bodyRx - 10, cy + 24 + a, 3.6, 2.8);
      this.cap(-bodyRx - 10, cy + 24 + a, -bodyRx - 5, cy + 34 + a, 2.8, 2.2);
    }, style(pal.fur));

    // ---- the far legs (in shadow)
    const leg = (x: number, sw: number, far: boolean) => {
      this.part(
        () => {
          this.cap(x, cy - 6, x + sw, Math.max(1, cy - 6 - legLen), 4.2, 3.4);
          this.ell(x + sw + 1.5, Math.max(1.5, cy - 6 - legLen), 4.8, 2.4);
        },
        far ? style({ base: pal.fur.shade, light: pal.fur.base, shade: pal.fur.shade }) : style(pal.fur),
      );
    };
    if (!sleeping) {
      leg(-bodyRx * 0.5, -swing, true);
      leg(bodyRx * 0.52, swing, true);
    }

    // ---- the body, its belly and its stripes
    this.part(() => this.ell(0, cy, bodyRx, bodyRy), style(pal.fur, { depth: 2 }));
    this.part(() => this.ell(bodyRx * 0.2, cy - bodyRy * 0.45, bodyRx * 0.68, bodyRy * 0.42), { base: pal.belly, line: null });
    if (!kit) for (const x of [-12, -3, 7]) this.part(() => this.cap(x, cy + bodyRy - 1, x + 1, cy + 3, 1.3, 1), { base: pal.stripe, line: null });

    // ---- the near legs
    if (!sleeping) {
      leg(-bodyRx * 0.5 + 3, swing, false);
      leg(bodyRx * 0.52 + 3, -swing, false);
    } else {
      // curled up, the front paws tucked under the chin
      this.part(() => this.ell(headX + 4, cy - bodyRy + 4, 8, 3.4), style(pal.fur));
    }

    // ---- the head: ears, face, eyes, nose
    const hr = kit ? 15 : 13;
    this.part(() => {
      this.poly([headX - 9, headY + hr * 0.5, headX - 8, headY + hr + 9, headX + 2, headY + hr * 0.6]);
      this.poly([headX + 3, headY + hr * 0.6, headX + 12, headY + hr + 9, headX + 14, headY + hr * 0.2]);
    }, style(pal.fur));
    this.part(() => this.poly([headX - 7, headY + hr * 0.55, headX - 7, headY + hr + 4, headX, headY + hr * 0.62]), { base: pal.inner, line: null });
    this.part(() => this.ell(headX, headY, hr, hr * 0.92), style(pal.fur, { depth: 1 }));
    this.part(() => this.ell(headX + hr * 0.62, headY - hr * 0.2, hr * 0.46, hr * 0.38), { base: pal.belly, line: null });
    const eye = this.at(headX + hr * 0.38, headY + hr * 0.12);
    const er = (kit ? 3.6 : 2.4) * this.scale;
    if (closed) {
      b.line(eye[0] - er, eye[1], eye[0] + er, eye[1] + 1, PAL.line);
    } else {
      const glow = o.glow ?? 0;
      const col = glow > 0.1 ? PAL.glow : pal.eye;
      this.part(() => b.ellipse(eye[0], eye[1], er, er * 1.15), { base: col, line: PAL.line });
      b.pixel(eye[0] - 1, eye[1] - 2, 0xffffff);
      if (glow > 0.1) {
        // the red light spills round the eye
        b.pixel(eye[0] + er + 1, eye[1], 0xff8090);
        b.pixel(eye[0] - er - 1, eye[1], 0xff8090);
      }
    }
    const nose = this.at(headX + hr * 0.95, headY - hr * 0.12);
    b.pixel(nose[0], nose[1], PAL.nose);
    // whiskers
    const w0 = this.at(headX + hr * 0.7, headY - hr * 0.25);
    for (const [dx, dy] of [[14, 3], [14, -2]]) b.line(w0[0], w0[1], w0[0] + dx * this.scale, w0[1] + dy * this.scale, 0xe8e0d8);

    // ---- the kitten's pink bow at its neck
    if (kit) {
      this.part(() => {
        this.poly([headX - 10, headY - hr * 0.55, headX - 20, headY - hr * 0.2, headX - 20, headY - hr * 0.95]);
        this.poly([headX - 10, headY - hr * 0.55, headX - 1, headY - hr * 0.2, headX, headY - hr * 0.95]);
      }, style(PAL.bow));
      this.part(() => this.ell(headX - 10, headY - hr * 0.55, 3, 3), style(PAL.bow));
    }

    // ---- the rim of life (a revival): two pale rings round the silhouette
    const rim = o.rim ?? 0;
    if (rim > 0.05) {
      b.silhouette(rim > 0.6 ? 0xeaf8ff : 0x9adcff);
      if (rim > 0.35) b.silhouette(0x5aa8ff);
    }
    return b;
  }
}
