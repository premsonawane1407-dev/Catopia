// Cloth for a cloak or a scarf tail, simulated in world space so it really trails behind a running fighter. A grid of points joined by stiff links, integrated
// by Verlet's method and relaxed a few times a step (position-based dynamics). The top row is pinned to anchors that the owner moves every frame (a point on
// each shoulder, say); gravity pulls the rest down, the air pushes it (a gust, or the fighter's own speed), and a handful of spheres (the torso, the hips, the
// thighs) push it aside so it drapes over the body instead of through it. Pure arithmetic, so it is tested; cloak-mesh.ts draws it.
export interface Sphere {
  x: number;
  y: number;
  z: number;
  r: number;
}

export interface CapeOptions {
  /** Downward pull, units per second squared. */
  gravity?: number;
  /** How much of its speed a particle keeps each step (1 keeps all). */
  damping?: number;
  /** Relaxation passes per step: more is stiffer. */
  iterations?: number;
  /** How hard the air pushes a face that squarely meets it. */
  windGain?: number;
  /** The ground: particles stay above this height. */
  floorY?: number;
  /** How much the cloth resists folding sharply (0 floppy to 1 board). */
  stiffness?: number;
}

export const CAPE_STEP = 1 / 60;

export class CapeSim {
  readonly cols: number;
  readonly rows: number;
  readonly count: number;
  /** World positions of every particle, row by row from the pinned top row down, x across. */
  readonly pos: Float32Array;
  private readonly prev: Float32Array;
  private readonly linkA: Uint16Array;
  private readonly linkB: Uint16Array;
  private readonly linkLen: Float32Array;
  private readonly linkK: Float32Array;
  private readonly opts: Required<CapeOptions>;
  private readonly normals: Float32Array;
  private accumulator = 0;
  time = 0;

  constructor(cols: number, rows: number, readonly widthTop: number, readonly widthBottom: number, readonly length: number, options: CapeOptions = {}) {
    this.cols = cols;
    this.rows = rows;
    this.count = (cols + 1) * (rows + 1);
    this.opts = { gravity: 9.8, damping: 0.985, iterations: 4, windGain: 1, floorY: 0.015, stiffness: 0.45, ...options };
    this.pos = new Float32Array(this.count * 3);
    this.prev = new Float32Array(this.count * 3);
    this.normals = new Float32Array(this.count * 3);
    const links: number[] = [];
    const lens: number[] = [];
    const ks: number[] = [];
    const rest = (r: number, c: number): [number, number] => {
      const t = r / rows;
      const w = widthTop + (widthBottom - widthTop) * t;
      return [(c / cols - 0.5) * w, -t * length];
    };
    const link = (r0: number, c0: number, r1: number, c1: number, k: number) => {
      const [x0, y0] = rest(r0, c0);
      const [x1, y1] = rest(r1, c1);
      links.push(r0 * (cols + 1) + c0, r1 * (cols + 1) + c1);
      lens.push(Math.hypot(x1 - x0, y1 - y0));
      ks.push(k);
    };
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        if (c < cols) link(r, c, r, c + 1, 1);
        if (r < rows) link(r, c, r + 1, c, 1);
        if (r < rows && c < cols) {
          link(r, c, r + 1, c + 1, 0.5);
          link(r, c + 1, r + 1, c, 0.5);
        }
        if (r < rows - 1) link(r, c, r + 2, c, this.opts.stiffness);
        if (c < cols - 1) link(r, c, r, c + 2, this.opts.stiffness * 0.7);
      }
    }
    this.linkA = new Uint16Array(links.filter((_, i) => i % 2 === 0));
    this.linkB = new Uint16Array(links.filter((_, i) => i % 2 === 1));
    this.linkLen = new Float32Array(lens);
    this.linkK = new Float32Array(ks);
  }

  /** The resting offset of a point (x across, y down) from the middle of the top row, before any simulation. */
  restOffset(r: number, c: number): [number, number] {
    const t = r / this.rows;
    const w = this.widthTop + (this.widthBottom - this.widthTop) * t;
    return [(c / this.cols - 0.5) * w, -t * this.length];
  }

  /** Hangs the whole cloth straight down from `anchors` (cols + 1 points, xyz each), with no motion: for a spawn, a teleport or a cut. */
  reset(anchors: Float32Array): void {
    for (let r = 0; r <= this.rows; r++) {
      for (let c = 0; c <= this.cols; c++) {
        const i = (r * (this.cols + 1) + c) * 3;
        const a = c * 3;
        const drop = (r / this.rows) * this.length;
        this.pos[i] = anchors[a];
        this.pos[i + 1] = anchors[a + 1] - drop;
        this.pos[i + 2] = anchors[a + 2];
      }
    }
    this.prev.set(this.pos);
    this.accumulator = 0;
  }

  /** Advances by `dt` seconds in whole fixed steps (the remainder waits for the next call). */
  step(dt: number, anchors: Float32Array, wind: readonly [number, number, number], spheres: readonly Sphere[]): void {
    this.accumulator += Math.min(dt, 0.1);
    let n = 0;
    while (this.accumulator >= CAPE_STEP && n < 4) {
      this.accumulator -= CAPE_STEP;
      this.substep(anchors, wind, spheres);
      n++;
    }
    if (n === 4) this.accumulator = 0;
  }

  private substep(anchors: Float32Array, wind: readonly [number, number, number], spheres: readonly Sphere[]): void {
    const { pos, prev, cols } = this;
    const { gravity, damping, iterations, windGain, floorY } = this.opts;
    const dt2 = CAPE_STEP * CAPE_STEP;
    this.time += CAPE_STEP;
    this.computeNormals();
    const top = cols + 1;
    for (let i = top; i < this.count; i++) {
      const o = i * 3;
      // the air pushes a face that squarely meets it, with a ripple travelling down the cloth so it never moves as one board
      const nx = this.normals[o];
      const ny = this.normals[o + 1];
      const nz = this.normals[o + 2];
      const ripple = 0.75 + 0.25 * Math.sin(this.time * 5.3 + (i / top) * 1.7 + pos[o] * 6);
      const push = (nx * wind[0] + ny * wind[1] + nz * wind[2]) * windGain * ripple;
      const ax = nx * push;
      const ay = ny * push - gravity;
      const az = nz * push;
      const vx = (pos[o] - prev[o]) * damping;
      const vy = (pos[o + 1] - prev[o + 1]) * damping;
      const vz = (pos[o + 2] - prev[o + 2]) * damping;
      prev[o] = pos[o];
      prev[o + 1] = pos[o + 1];
      prev[o + 2] = pos[o + 2];
      pos[o] += vx + ax * dt2;
      pos[o + 1] += vy + ay * dt2;
      pos[o + 2] += vz + az * dt2;
    }
    // the top row is wherever the owner says
    for (let c = 0; c < top; c++) {
      const o = c * 3;
      prev[o] = pos[o];
      prev[o + 1] = pos[o + 1];
      prev[o + 2] = pos[o + 2];
      pos[o] = anchors[o];
      pos[o + 1] = anchors[o + 1];
      pos[o + 2] = anchors[o + 2];
    }
    for (let it = 0; it < iterations; it++) {
      for (let l = 0; l < this.linkA.length; l++) {
        const a = this.linkA[l] * 3;
        const b = this.linkB[l] * 3;
        const dx = pos[b] - pos[a];
        const dy = pos[b + 1] - pos[a + 1];
        const dz = pos[b + 2] - pos[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        const diff = ((d - this.linkLen[l]) / d) * 0.5 * this.linkK[l];
        const aPinned = this.linkA[l] < top;
        const bPinned = this.linkB[l] < top;
        const wa = aPinned ? 0 : bPinned ? 2 : 1;
        const wb = bPinned ? 0 : aPinned ? 2 : 1;
        pos[a] += dx * diff * wa;
        pos[a + 1] += dy * diff * wa;
        pos[a + 2] += dz * diff * wa;
        pos[b] -= dx * diff * wb;
        pos[b + 1] -= dy * diff * wb;
        pos[b + 2] -= dz * diff * wb;
      }
      this.collide(spheres, floorY);
    }
  }

  private collide(spheres: readonly Sphere[], floorY: number): void {
    const { pos } = this;
    for (let i = this.cols + 1; i < this.count; i++) {
      const o = i * 3;
      for (const s of spheres) {
        const dx = pos[o] - s.x;
        const dy = pos[o + 1] - s.y;
        const dz = pos[o + 2] - s.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < s.r * s.r && d2 > 1e-10) {
          const k = s.r / Math.sqrt(d2);
          pos[o] = s.x + dx * k;
          pos[o + 1] = s.y + dy * k;
          pos[o + 2] = s.z + dz * k;
        }
      }
      if (pos[o + 1] < floorY) pos[o + 1] = floorY;
    }
  }

  /** A normal per particle from the cloth's own neighbours: across (right minus left) crossed with down (below minus above). */
  private computeNormals(): void {
    const { pos, cols, rows } = this;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const i = r * (cols + 1) + c;
        const l = r * (cols + 1) + Math.max(0, c - 1);
        const rt = r * (cols + 1) + Math.min(cols, c + 1);
        const u = Math.max(0, r - 1) * (cols + 1) + c;
        const d = Math.min(rows, r + 1) * (cols + 1) + c;
        const ax = pos[rt * 3] - pos[l * 3];
        const ay = pos[rt * 3 + 1] - pos[l * 3 + 1];
        const az = pos[rt * 3 + 2] - pos[l * 3 + 2];
        const bx = pos[d * 3] - pos[u * 3];
        const by = pos[d * 3 + 1] - pos[u * 3 + 1];
        const bz = pos[d * 3 + 2] - pos[u * 3 + 2];
        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
        this.normals[i * 3] = nx;
        this.normals[i * 3 + 1] = ny;
        this.normals[i * 3 + 2] = nz;
      }
    }
  }

  /** The face normals the last step used, one per particle. */
  get particleNormals(): Float32Array {
    return this.normals;
  }

  /** The most any link is stretched beyond its length, as a fraction (the tests use it to prove the cloth holds together). */
  maxStretch(): number {
    let worst = 0;
    for (let l = 0; l < this.linkA.length; l++) {
      const a = this.linkA[l] * 3;
      const b = this.linkB[l] * 3;
      const d = Math.hypot(this.pos[b] - this.pos[a], this.pos[b + 1] - this.pos[a + 1], this.pos[b + 2] - this.pos[a + 2]);
      if (this.linkK[l] >= 0.9) worst = Math.max(worst, d / this.linkLen[l] - 1);
    }
    return worst;
  }
}
