// Cloth that really hangs: a grid of points joined by stiff links (along the threads, across the diagonals, and over every second point so it will not fold
// sharply), integrated by Verlet's method and pulled straight by relaxing the links a few times a step (position-based dynamics). Gravity pulls it down, a draught
// pushes it (stronger where the cloth turns to face it, gusting along its length), air slows it, a wall behind it stops it, and a ball (the cat) pushes it
// aside. The top row is pinned to its rod. Pure arithmetic, so it can be tested; cloth.tsx draws it.
export interface ClothBall {
  x: number;
  y: number;
  z: number;
  r: number;
}

export interface ClothWind {
  /** Speed of the air, in the cloth's own frame (x across it, y up, z out of the wall). */
  x: number;
  z: number;
}

export interface ClothOptions {
  /** Pin the top row (a hanging banner or curtain): true by default. */
  pinTop?: boolean;
  /** How far in front of the wall the cloth's rod holds it, and the plane it may not go behind. */
  rodZ?: number;
  wallZ?: number;
  /** Steps of relaxation per simulated step: more makes it stiffer. */
  iterations?: number;
  /** How much of its speed the air takes each step (0.99 hardly any, 0.9 a lot). */
  damping?: number;
  /** How hard a unit of wind pushes it (a thin banner billows more than a heavy curtain). */
  windGain?: number;
  /** Downward pull, in units per second squared (a real cloth's weight is damped by the air; this is the settled pull). */
  gravity?: number;
}

/** The step the simulation always takes (frames are cut into these, so it behaves the same at any frame rate). */
export const CLOTH_STEP = 1 / 60;

/** A cloth that nothing draws (it is out of the camera's view and out of the floor's mirror too) is not simulated; it counts as watched for this many frames after it was last drawn. */
export const UNSEEN_GRACE_FRAMES = 8;

/** Whether a cloth last drawn at frame `lastDrawn` is still worth simulating at frame `frame`. */
export function isWatched(lastDrawn: number, frame: number): boolean {
  return frame - lastDrawn <= UNSEEN_GRACE_FRAMES;
}

export class ClothSim {
  readonly cols: number;
  readonly rows: number;
  readonly count: number;
  readonly width: number;
  readonly height: number;
  /** Where each point rests (x across, y from 0 at the top down to -height): the grid of the cloth laid flat. */
  readonly rest: Float32Array;
  readonly pos: Float32Array;
  private readonly prev: Float32Array;
  private readonly links: Uint16Array;
  private readonly lengths: Float32Array;
  private readonly weights: Float32Array;
  private readonly pinned: Uint8Array;
  private readonly opts: Required<ClothOptions>;
  private accumulator = 0;
  time = 0;

  constructor(cols: number, rows: number, width: number, height: number, options: ClothOptions = {}) {
    this.cols = cols;
    this.rows = rows;
    this.width = width;
    this.height = height;
    this.count = (cols + 1) * (rows + 1);
    this.opts = { pinTop: true, rodZ: 0.06, wallZ: 0.02, iterations: 4, damping: 0.985, windGain: 1, gravity: 9.8, ...options };
    this.rest = new Float32Array(this.count * 3);
    this.pos = new Float32Array(this.count * 3);
    this.prev = new Float32Array(this.count * 3);
    this.pinned = new Uint8Array(this.count);
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const i = r * (cols + 1) + c;
        const x = (c / cols - 0.5) * width;
        const y = -(r / rows) * height;
        this.rest.set([x, y, 0], i * 3);
        this.pos.set([x, y, this.opts.rodZ], i * 3);
        this.prev.set([x, y, this.opts.rodZ], i * 3);
        if (this.opts.pinTop && r === 0) this.pinned[i] = 1;
      }
    }
    const links: number[] = [];
    const lengths: number[] = [];
    const weights: number[] = [];
    const link = (a: number, b: number, w: number) => {
      links.push(a, b);
      const dx = this.rest[a * 3] - this.rest[b * 3];
      const dy = this.rest[a * 3 + 1] - this.rest[b * 3 + 1];
      lengths.push(Math.hypot(dx, dy));
      weights.push(w);
    };
    const at = (r: number, c: number) => r * (cols + 1) + c;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        if (c < cols) link(at(r, c), at(r, c + 1), 1);
        if (r < rows) link(at(r, c), at(r + 1, c), 1);
        if (c < cols - 1) link(at(r, c), at(r, c + 2), 0.35);
        if (r < rows - 1) link(at(r, c), at(r + 2, c), 0.35);
        if (c < cols && r < rows) {
          link(at(r, c), at(r + 1, c + 1), 0.4);
          link(at(r, c + 1), at(r + 1, c), 0.4);
        }
      }
    }
    this.links = new Uint16Array(links);
    this.lengths = new Float32Array(lengths);
    this.weights = new Float32Array(weights);
  }

  /** Advances by `dt` seconds (in whole steps of CLOTH_STEP; the remainder waits for the next call). */
  advance(dt: number, wind: ClothWind, balls: readonly ClothBall[]): void {
    this.accumulator += Math.min(dt, 0.1);
    let steps = 0;
    while (this.accumulator >= CLOTH_STEP && steps < 3) {
      this.accumulator -= CLOTH_STEP;
      this.step(wind, balls);
      steps++;
    }
    if (steps === 3) this.accumulator = 0;
  }

  private step(wind: ClothWind, balls: readonly ClothBall[]): void {
    const { pos, prev, pinned, count, opts } = this;
    const dt2 = CLOTH_STEP * CLOTH_STEP;
    this.time += CLOTH_STEP;
    const t = this.time;
    for (let i = 0; i < count; i++) {
      if (pinned[i]) continue;
      const k = i * 3;
      const x = pos[k];
      const y = pos[k + 1];
      const z = pos[k + 2];
      // a draught is not even: it gusts along the cloth and across it, and pushes harder on what faces it
      const gust = 0.6 + 0.4 * Math.sin(x * 2.3 + y * 0.9 + t * 1.7) * Math.sin(y * 0.5 - t * 0.9 + 1.3);
      const along = wind.z * opts.windGain * gust;
      const side = wind.x * opts.windGain * (0.5 + 0.5 * Math.sin(y * 0.7 + t * 1.1));
      const ax = side;
      const ay = -opts.gravity;
      const az = along;
      const vx = (x - prev[k]) * opts.damping;
      const vy = (y - prev[k + 1]) * opts.damping;
      const vz = (z - prev[k + 2]) * opts.damping;
      prev[k] = x;
      prev[k + 1] = y;
      prev[k + 2] = z;
      pos[k] = x + vx + ax * dt2;
      pos[k + 1] = y + vy + ay * dt2;
      pos[k + 2] = z + vz + az * dt2;
    }
    for (let it = 0; it < opts.iterations; it++) {
      this.relax();
      this.collide(balls);
    }
  }

  private relax(): void {
    const { pos, links, lengths, weights, pinned } = this;
    for (let l = 0; l < lengths.length; l++) {
      const a = links[l * 2];
      const b = links[l * 2 + 1];
      const ia = a * 3;
      const ib = b * 3;
      const dx = pos[ib] - pos[ia];
      const dy = pos[ib + 1] - pos[ia + 1];
      const dz = pos[ib + 2] - pos[ia + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const diff = ((d - lengths[l]) / d) * weights[l];
      const wa = pinned[a] ? 0 : pinned[b] ? 1 : 0.5;
      const wb = pinned[b] ? 0 : pinned[a] ? 1 : 0.5;
      pos[ia] += dx * diff * wa;
      pos[ia + 1] += dy * diff * wa;
      pos[ia + 2] += dz * diff * wa;
      pos[ib] -= dx * diff * wb;
      pos[ib + 1] -= dy * diff * wb;
      pos[ib + 2] -= dz * diff * wb;
    }
  }

  private collide(balls: readonly ClothBall[]): void {
    const { pos, pinned, count, opts } = this;
    for (let i = 0; i < count; i++) {
      if (pinned[i]) continue;
      const k = i * 3;
      if (pos[k + 2] < opts.wallZ) pos[k + 2] = opts.wallZ;
      for (const b of balls) {
        const dx = pos[k] - b.x;
        const dy = pos[k + 1] - b.y;
        const dz = pos[k + 2] - b.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < b.r * b.r) {
          const d = Math.sqrt(d2) || 1e-6;
          const push = (b.r - d) / d;
          pos[k] += dx * push;
          pos[k + 1] += dy * push;
          pos[k + 2] += dz * push;
        }
      }
    }
  }

  /** Each point's displacement from where it rests flat (x, y, and z from the wall). */
  displacement(out: Float32Array): void {
    const { pos, rest } = this;
    for (let i = 0; i < pos.length; i++) out[i] = pos[i] - rest[i];
  }

  /** Smooth normals of the cloth's front (+z side), from the grid. */
  normals(out: Float32Array): void {
    const { pos, cols, rows } = this;
    const at = (r: number, c: number) => (Math.min(rows, Math.max(0, r)) * (cols + 1) + Math.min(cols, Math.max(0, c))) * 3;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const l = at(r, c - 1);
        const rt = at(r, c + 1);
        const u = at(r - 1, c);
        const d = at(r + 1, c);
        // tangent along the threads (x) and down the cloth (y), the normal their cross product (pointing out of the wall)
        const tx = pos[rt] - pos[l];
        const ty = pos[rt + 1] - pos[l + 1];
        const tz = pos[rt + 2] - pos[l + 2];
        const sx = pos[u] - pos[d];
        const sy = pos[u + 1] - pos[d + 1];
        const sz = pos[u + 2] - pos[d + 2];
        let nx = ty * sz - tz * sy;
        let ny = tz * sx - tx * sz;
        let nz = tx * sy - ty * sx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
        const o = (r * (cols + 1) + c) * 3;
        out[o] = nx;
        out[o + 1] = ny;
        out[o + 2] = nz;
      }
    }
  }

  /** How far the lowest hem has swung out of the wall's plane (a way to see whether it moves). */
  hemSwing(): number {
    let m = 0;
    const k0 = this.rows * (this.cols + 1);
    for (let c = 0; c <= this.cols; c++) m = Math.max(m, Math.abs(this.pos[(k0 + c) * 3 + 2] - this.opts.rodZ));
    return m;
  }
}
