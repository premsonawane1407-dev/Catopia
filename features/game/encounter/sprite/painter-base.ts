// The shared half of the sprite painters: turns a joint-frame point into a pixel through the rig's world matrices, and paints capsules, polygons, ellipses and
// ribbons down a chain of joints (cloaks, tails, scarves) into a pixel buffer. A character's own painter decides what parts to paint and in what colours.
import type { Rig } from "../characters/rig";
import { PixelBuffer, type PartStyle } from "./raster";

/** Pixels per world unit. */
export const PPU = 60;

/** A picture's size in pixels and where the feet are in it. */
export interface SpriteDim {
  w: number;
  h: number;
  footX: number;
  footY: number;
}

export class SpritePainter {
  readonly buffer: PixelBuffer;
  private readonly ids: Record<string, number> = {};

  constructor(
    protected readonly rig: Rig,
    protected readonly dim: SpriteDim,
  ) {
    this.buffer = new PixelBuffer(dim.w, dim.h);
  }

  protected m(joint: string): ArrayLike<number> {
    const id = (this.ids[joint] ??= this.rig.id(joint));
    return this.rig.nodes[id].matrixWorld.elements;
  }

  /** A point given in a joint's frame (world units) as a pixel position. */
  protected px(joint: string, x: number, y: number, out: number[], at: number): void {
    const e = this.m(joint);
    out[at] = this.dim.footX + (e[0] * x + e[4] * y + e[12]) * PPU;
    out[at + 1] = this.dim.footY - (e[1] * x + e[5] * y + e[13]) * PPU;
  }

  protected poly(joint: string, pts: readonly number[]): void {
    const out: number[] = new Array(pts.length);
    for (let i = 0; i < pts.length; i += 2) this.px(joint, pts[i], pts[i + 1], out, i);
    this.buffer.polygon(out);
  }

  protected cap(joint: string, ax: number, ay: number, bx: number, by: number, ra: number, rb: number = ra): void {
    const o: number[] = [0, 0, 0, 0];
    this.px(joint, ax, ay, o, 0);
    this.px(joint, bx, by, o, 2);
    this.buffer.capsule(o[0], o[1], o[2], o[3], ra * PPU, rb * PPU);
  }

  protected ell(joint: string, x: number, y: number, rx: number, ry: number, rot = 0): void {
    const o = [0, 0];
    this.px(joint, x, y, o, 0);
    const e = this.m(joint);
    // the joint's turn on screen (screen y is down, so the angle's sign flips)
    this.buffer.ellipse(o[0], o[1], rx * PPU, ry * PPU, -Math.atan2(e[1], e[0]) + rot);
  }

  protected part(draw: () => void, s: PartStyle): void {
    this.buffer.beginPart();
    draw();
    this.buffer.endPart(s);
  }

  /** The points down a chain of joints (their origins, then one more bone's length beyond the last), in pixels. */
  protected chain(names: readonly string[], tip: [number, number]): number[] {
    const pts: number[] = [];
    names.forEach((n, i) => {
      const o = [0, 0];
      this.px(n, 0, 0, o, 0);
      pts.push(o[0], o[1]);
      if (i === names.length - 1) {
        this.px(n, tip[0], tip[1], o, 0);
        pts.push(o[0], o[1]);
      }
    });
    return pts;
  }

  /** A ribbon down a chain: `widths` (world units) on each side of the points; a jagged hem if `teeth` is above zero. */
  protected ribbon(pts: number[], widths: readonly number[], teeth: number, style: PartStyle): void {
    const n = pts.length / 2;
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      let dx = pts[b * 2] - pts[a * 2];
      let dy = pts[b * 2 + 1] - pts[a * 2 + 1];
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const w = (widths[Math.min(i, widths.length - 1)] ?? 0.05) * PPU;
      left.push(pts[i * 2] - dy * w, pts[i * 2 + 1] + dx * w);
      right.push(pts[i * 2] + dy * w, pts[i * 2 + 1] - dx * w);
    }
    const poly = [...left];
    if (teeth > 0) {
      // a ragged hem between the last left point and the last right point: every other tooth hangs lower
      const lx = left[left.length - 2];
      const ly = left[left.length - 1];
      const rx = right[right.length - 2];
      const ry = right[right.length - 1];
      const hx = pts[pts.length - 2] - pts[pts.length - 4];
      const hy = pts[pts.length - 1] - pts[pts.length - 3];
      const hl = Math.hypot(hx, hy) || 1;
      for (let t = 1; t < teeth * 2; t++) {
        const u = t / (teeth * 2);
        const drop = (t % 2 === 1 ? 0.075 + 0.02 * ((t * 7) % 3) : 0.0) * PPU;
        poly.push(lx + (rx - lx) * u + (hx / hl) * drop, ly + (ry - ly) * u + (hy / hl) * drop);
      }
    }
    for (let i = n - 1; i >= 0; i--) poly.push(right[i * 2], right[i * 2 + 1]);
    this.buffer.beginPart();
    this.buffer.polygon(poly);
    this.buffer.endPart(style);
  }
}
