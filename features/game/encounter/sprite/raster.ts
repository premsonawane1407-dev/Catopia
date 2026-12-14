// A tiny software pixel painter: no anti-aliasing, no canvas, no three.js, so the sprites it makes are exact, deterministic and testable in node. A sprite is
// built part by part (painter's order). Each part is a set of shapes rasterised into a mask, then painted with a dark outline just outside it, a light edge on
// the side facing the light, a shade edge on the other side, and a flat base between: the look of hand-shaded pixel art without hand-placing pixels.
export interface PartStyle {
  base: number;
  /** Colour of the edge that faces the light (upper left); defaults to the base. */
  light?: number;
  /** Colour of the edge turned away from it (lower right); defaults to the base. */
  shade?: number;
  /** A one-pixel outline drawn just outside the part (over whatever is beneath it); null for none. */
  line?: number | null;
  /** Shade a band this many pixels deep rather than a single pixel (big parts like a cape or torso read better with 2). */
  depth?: number;
}

/** 0xRRGGBB to its bytes. */
const R = (c: number) => (c >> 16) & 255;
const G = (c: number) => (c >> 8) & 255;
const B = (c: number) => c & 255;

export class PixelBuffer {
  readonly data: Uint8ClampedArray;
  private readonly mask: Uint8Array;
  private minX = 0;
  private maxX = 0;
  private minY = 0;
  private maxY = 0;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.data = new Uint8ClampedArray(w * h * 4);
    this.mask = new Uint8Array(w * h);
  }

  clear(): void {
    this.data.fill(0);
  }

  /** Whether the pixel is painted (alpha above zero); outside the buffer counts as empty. */
  solid(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[(y * this.w + x) * 4 + 3] > 0;
  }

  pixel(x: number, y: number, color: number): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = R(color);
    this.data[i + 1] = G(color);
    this.data[i + 2] = B(color);
    this.data[i + 3] = 255;
  }

  /** A one-pixel line (Bresenham) between two points, for whiskers and thin details. */
  line(x0: number, y0: number, x1: number, y1: number, color: number): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 4096; guard++) {
      this.pixel(x0, y0, color);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------- parts

  /** Starts a part: the shapes added next are painted together by `endPart`. */
  beginPart(): void {
    this.mask.fill(0);
    this.minX = this.w;
    this.minY = this.h;
    this.maxX = -1;
    this.maxY = -1;
  }

  private mark(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.mask[y * this.w + x] = 1;
    if (x < this.minX) this.minX = x;
    if (x > this.maxX) this.maxX = x;
    if (y < this.minY) this.minY = y;
    if (y > this.maxY) this.maxY = y;
  }

  /** A polygon from a flat list of x, y pairs (pixel coordinates), filled by pixel centres. */
  polygon(pts: readonly number[]): void {
    const n = pts.length / 2;
    if (n < 3) return;
    let top = Infinity;
    let bottom = -Infinity;
    for (let i = 1; i < pts.length; i += 2) {
      top = Math.min(top, pts[i]);
      bottom = Math.max(bottom, pts[i]);
    }
    const y0 = Math.max(0, Math.floor(top - 0.5));
    const y1 = Math.min(this.h - 1, Math.ceil(bottom + 0.5));
    const xs: number[] = [];
    for (let y = y0; y <= y1; y++) {
      const sy = y + 0.5;
      xs.length = 0;
      for (let i = 0; i < n; i++) {
        const ax = pts[i * 2];
        const ay = pts[i * 2 + 1];
        const bx = pts[((i + 1) % n) * 2];
        const by = pts[((i + 1) % n) * 2 + 1];
        if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) xs.push(ax + ((sy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.ceil(xs[k] - 0.5);
        const xb = Math.ceil(xs[k + 1] - 0.5) - 1;
        for (let x = xa; x <= xb; x++) this.mark(x, y);
      }
    }
  }

  /** A capsule: the points within `ra` of a and `rb` of b (the radius blends along the way), pixel units. */
  capsule(ax: number, ay: number, bx: number, by: number, ra: number, rb: number = ra): void {
    const r = Math.max(ra, rb);
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(Math.max(ax, bx) + r + 1));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r - 1));
    const y1 = Math.min(this.h - 1, Math.ceil(Math.max(ay, by) + r + 1));
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - ax;
        const py = y + 0.5 - ay;
        const t = len2 > 1e-9 ? Math.min(1, Math.max(0, (px * dx + py * dy) / len2)) : 0;
        const cx = px - dx * t;
        const cy = py - dy * t;
        const rad = ra + (rb - ra) * t;
        if (cx * cx + cy * cy <= rad * rad) this.mark(x, y);
      }
    }
  }

  /** An ellipse (radii rx, ry in pixels) turned by `rot` radians. */
  ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0): void {
    const r = Math.max(rx, ry);
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(this.h - 1, Math.ceil(cy + r + 1)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(this.w - 1, Math.ceil(cx + r + 1)); x++) {
        const px = x + 0.5 - cx;
        const py = y + 0.5 - cy;
        const u = (px * c + py * s) / rx;
        const v = (-px * s + py * c) / ry;
        if (u * u + v * v <= 1) this.mark(x, y);
      }
    }
  }

  /** Paints the part: outline ring first (over what is already there), then the fill with its lit and shaded edges. */
  endPart(style: PartStyle): void {
    if (this.maxX < 0) return;
    const { w, h, mask, data } = this;
    const out = style.line === undefined ? 0x0a0a14 : style.line;
    const lit = style.light ?? style.base;
    const dim = style.shade ?? style.base;
    const depth = style.depth ?? 1;
    const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? mask[y * w + x] : 0);
    const x0 = Math.max(0, this.minX - 1);
    const x1 = Math.min(w - 1, this.maxX + 1);
    const y0 = Math.max(0, this.minY - 1);
    const y1 = Math.min(h - 1, this.maxY + 1);
    if (out !== null) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) this.pixel(x, y, out);
        }
      }
    }
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!at(x, y)) continue;
        let color = style.base;
        // light comes from the upper left: an edge with empty space above or to the left is lit, below or to the right is in shade
        if (lit !== style.base && (!at(x - depth, y) || !at(x, y - depth))) color = lit;
        else if (dim !== style.base && (!at(x + depth, y) || !at(x, y + depth))) color = dim;
        const i = (y * w + x) * 4;
        data[i] = R(color);
        data[i + 1] = G(color);
        data[i + 2] = B(color);
        data[i + 3] = 255;
      }
    }
  }

  /** A one-pixel outline round the whole picture, on empty pixels beside painted ones. */
  silhouette(color: number): void {
    const { w, h, data } = this;
    const add: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 0) continue;
        if (this.solid(x - 1, y) || this.solid(x + 1, y) || this.solid(x, y - 1) || this.solid(x, y + 1)) add.push(x, y);
      }
    }
    for (let i = 0; i < add.length; i += 2) this.pixel(add[i], add[i + 1], color);
  }

  /** The smallest box holding every painted pixel, or null for an empty picture. */
  bounds(): { x0: number; y0: number; x1: number; y1: number } | null {
    let x0 = this.w;
    let y0 = this.h;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.data[(y * this.w + x) * 4 + 3] === 0) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    return x1 < 0 ? null : { x0, y0, x1, y1 };
  }
}

/** Mixes two colours (0xRRGGBB) by `t`. */
export function mixColor(a: number, b: number, t: number): number {
  const m = (p: number, q: number) => Math.round(p + (q - p) * t);
  return (m(R(a), R(b)) << 16) | (m(G(a), G(b)) << 8) | m(B(a), B(b));
}
