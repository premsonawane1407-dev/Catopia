// Fire as physics. Each flame is a damped spring that the draught leans over and the heat makes pulse (a candle's flame breathes about five times a second, a great
// brazier's about twice, in proportion to the root of its size); the embers, sparks and smoke that leave it are particles with real bodies: hot air lifts them
// (strongest while they are hot, fading as they cool), the air slows them, swirling eddies turn them, the draught carries them, sparks are thrown out and fall under
// gravity and bounce on the floor, and smoke spreads as it climbs and thins to nothing. Everything is stepped in fixed slices so it behaves the same at any frame
// rate, from a seeded random sequence so it is the same every time. Pure arithmetic: fire.tsx draws it.
import { flicker } from "./fire-sources";

export interface Emitter {
  /** Where the flame's base burns. */
  x: number;
  y: number;
  z: number;
  /** Half the flame's width and its height. */
  width: number;
  height: number;
  embers: number;
  sparks: number;
  smoke: boolean;
  seed: number;
  /** The floor under the flame, where sparks land and bounce. */
  floorY: number;
}

export const EMBER = 0;
export const SPARK = 1;
export const SMOKE = 2;

export interface Wind {
  x: number;
  z: number;
}

/** The step the simulation always takes. */
export const FLAME_STEP = 1 / 60;

/** A small eddying field, an acceleration at a point at a time, cheap and smooth: sums of sines at unrelated frequencies. */
function eddy(out: [number, number, number], x: number, y: number, z: number, t: number, s: number): void {
  out[0] = Math.sin(y * 2.3 + t * 1.1 + s) + Math.sin(z * 3.1 - t * 0.7 + s * 1.7);
  out[1] = Math.sin(z * 2.7 + t * 0.9 + s * 2) + Math.sin(x * 3.3 + t * 1.3 - s);
  out[2] = Math.sin(x * 2.1 - t * 1.2 + s) + Math.sin(y * 3.7 + t * 0.8 + s * 0.6);
}

export class FlameSim {
  readonly emitters: readonly Emitter[];
  /** Particles: embers and sparks first (`blazing` of them), then smoke. */
  readonly count: number;
  readonly blazing: number;
  readonly pos: Float32Array;
  readonly vel: Float32Array;
  /** Per particle: age as a share of its life, its size, its kind (EMBER or SPARK) or a seed (smoke). */
  readonly state: Float32Array;
  private readonly life: Float32Array;
  private readonly age: Float32Array;
  private readonly kind: Uint8Array;
  private readonly owner: Uint16Array;
  private readonly bounces: Uint8Array;
  /** Per flame: how far it leans (x, z), how fast, and its pulse and the pulse's speed. */
  readonly lean: Float32Array;
  private readonly leanVel: Float32Array;
  readonly puff: Float32Array;
  private readonly puffVel: Float32Array;
  private readonly rate: Float32Array;
  private rng: number;
  private accumulator = 0;
  time = 0;
  private readonly swirl: [number, number, number] = [0, 0, 0];

  constructor(emitters: readonly Emitter[], detail = 1, seed = 1) {
    this.emitters = emitters;
    this.rng = (seed * 2654435761) >>> 0 || 1;
    const owners: number[] = [];
    const kinds: number[] = [];
    emitters.forEach((e, i) => {
      for (let k = 0; k < Math.round(e.embers * detail); k++) {
        owners.push(i);
        kinds.push(EMBER);
      }
      for (let k = 0; k < Math.round(e.sparks * Math.max(0.34, detail)); k++) {
        owners.push(i);
        kinds.push(SPARK);
      }
    });
    this.blazing = owners.length;
    emitters.forEach((e, i) => {
      if (!e.smoke || detail <= 0.3) return;
      for (let k = 0; k < (detail > 0.8 ? 3 : 2); k++) {
        owners.push(i);
        kinds.push(SMOKE);
      }
    });
    this.count = owners.length;
    this.owner = Uint16Array.from(owners);
    this.kind = Uint8Array.from(kinds);
    this.pos = new Float32Array(this.count * 3);
    this.vel = new Float32Array(this.count * 3);
    this.state = new Float32Array(this.count * 3);
    this.life = new Float32Array(this.count);
    this.age = new Float32Array(this.count);
    this.bounces = new Uint8Array(this.count);
    this.lean = new Float32Array(emitters.length * 2);
    this.leanVel = new Float32Array(emitters.length * 2);
    this.puff = new Float32Array(emitters.length);
    this.puffVel = new Float32Array(emitters.length);
    this.rate = new Float32Array(emitters.length);
    emitters.forEach((e, i) => {
      // the pulse's own frequency: the larger the flame, the slower it breathes
      const diameter = Math.max(0.05, e.width * 2);
      this.rate[i] = 2 * Math.PI * Math.min(7, 1.5 / Math.sqrt(diameter));
    });
    for (let i = 0; i < this.count; i++) {
      this.respawn(i);
      // spread over their lives, so a fire does not start with all its embers at its base
      this.age[i] = this.random() * this.life[i];
    }
  }

  private random(): number {
    this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0;
    return this.rng / 4294967296;
  }

  private respawn(i: number): void {
    const e = this.emitters[this.owner[i]];
    const k = this.kind[i];
    const r = () => this.random();
    this.age[i] = 0;
    this.bounces[i] = 0;
    const p = i * 3;
    if (k === EMBER) {
      this.life[i] = 1.6 + r() * 1.8;
      this.pos[p] = e.x + (r() - 0.5) * e.width;
      this.pos[p + 1] = e.y + e.height * (0.45 + r() * 0.4);
      this.pos[p + 2] = e.z + (r() - 0.5) * e.width;
      this.vel[p] = (r() - 0.5) * 0.3;
      this.vel[p + 1] = 0.5 + r() * 0.7;
      this.vel[p + 2] = (r() - 0.5) * 0.3;
    } else if (k === SPARK) {
      this.life[i] = 0.7 + r() * 0.9;
      this.pos[p] = e.x + (r() - 0.5) * e.width * 0.6;
      this.pos[p + 1] = e.y + e.height * 0.25;
      this.pos[p + 2] = e.z + (r() - 0.5) * e.width * 0.6;
      const a = r() * Math.PI * 2;
      const out = 0.5 + r() * 1.3;
      this.vel[p] = Math.cos(a) * out;
      this.vel[p + 1] = 1.5 + r() * 2.2;
      this.vel[p + 2] = Math.sin(a) * out;
    } else {
      this.life[i] = 2.6 + r() * 1.8;
      this.pos[p] = e.x + (r() - 0.5) * e.width * 0.5;
      this.pos[p + 1] = e.y + e.height * 0.95;
      this.pos[p + 2] = e.z + (r() - 0.5) * e.width * 0.5;
      this.vel[p] = (r() - 0.5) * 0.1;
      this.vel[p + 1] = 0.25 + r() * 0.15;
      this.vel[p + 2] = (r() - 0.5) * 0.1;
    }
    const s = i * 3;
    this.state[s + 2] = k === SMOKE ? r() : k;
  }

  /** Advances by `dt` seconds, in whole steps (the rest waits for the next call). */
  advance(dt: number, wind: Wind): void {
    this.accumulator += Math.min(dt, 0.1);
    let steps = 0;
    while (this.accumulator >= FLAME_STEP && steps < 4) {
      this.accumulator -= FLAME_STEP;
      this.step(wind);
      steps++;
    }
    if (steps === 4) this.accumulator = 0;
  }

  private step(wind: Wind): void {
    const dt = FLAME_STEP;
    this.time += dt;
    const t = this.time;
    // the flames: a spring pulled upright, pushed by the draught and by turbulence; and a pulse excited by the same restlessness
    for (let i = 0; i < this.emitters.length; i++) {
      const e = this.emitters[i];
      const phase = e.seed * 40;
      for (let axis = 0; axis < 2; axis++) {
        const l = this.lean[i * 2 + axis];
        const v = this.leanVel[i * 2 + axis];
        const push = (axis === 0 ? wind.x : wind.z) * 3.2 + Math.sin(t * (3.1 + axis * 0.7) + phase + axis * 2) * 0.9 + Math.sin(t * 7.3 + phase * 1.7) * 0.35;
        const acc = -34 * l - 7.5 * v + push;
        this.leanVel[i * 2 + axis] = v + acc * dt;
        this.lean[i * 2 + axis] = Math.max(-0.65, Math.min(0.65, l + this.leanVel[i * 2 + axis] * dt));
      }
      const w = this.rate[i];
      const kick = Math.sin(t * 11.7 + phase) * Math.sin(t * 4.3 + phase * 0.6) * 5.5;
      const accP = -w * w * this.puff[i] - 2 * 0.22 * w * this.puffVel[i] + kick * w;
      this.puffVel[i] += accP * dt;
      this.puff[i] = Math.max(-0.4, Math.min(0.5, this.puff[i] + this.puffVel[i] * dt)) * 0.998;
    }
    for (let i = 0; i < this.count; i++) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) this.respawn(i);
      const k = this.kind[i];
      const p = i * 3;
      const hot = 1 - this.age[i] / this.life[i];
      const seed = this.owner[i] * 1.37 + i * 0.11;
      eddy(this.swirl, this.pos[p], this.pos[p + 1], this.pos[p + 2], t, seed);
      let ax = 0;
      let ay = 0;
      let az = 0;
      let drag: number;
      if (k === EMBER) {
        // lifted by the heat while it is hot, sinking a little as it cools; the eddies turn it; the draught carries it
        ay = 0.5 + 1.5 * hot - 0.2 * (1 - hot);
        ax = this.swirl[0] * 0.55 + wind.x * 1.0;
        az = this.swirl[2] * 0.55 + wind.z * 1.0;
        ay += this.swirl[1] * 0.3;
        drag = 1.1;
      } else if (k === SPARK) {
        ay = -7.5;
        ax = wind.x * 0.4;
        az = wind.z * 0.4;
        drag = 0.5;
      } else {
        // smoke is carried by the air more than anything: it rises lazily and is swirled hard as it spreads
        const spread = 0.6 + this.age[i] * 0.5;
        ay = 0.3 + 0.6 * hot + this.swirl[1] * 0.18 * spread;
        ax = this.swirl[0] * 0.5 * spread + wind.x * 1.7;
        az = this.swirl[2] * 0.5 * spread + wind.z * 1.7;
        drag = 0.75;
      }
      const damp = Math.exp(-drag * dt);
      this.vel[p] = (this.vel[p] + ax * dt) * damp;
      this.vel[p + 1] = (this.vel[p + 1] + ay * dt) * damp;
      this.vel[p + 2] = (this.vel[p + 2] + az * dt) * damp;
      this.pos[p] += this.vel[p] * dt;
      this.pos[p + 1] += this.vel[p + 1] * dt;
      this.pos[p + 2] += this.vel[p + 2] * dt;
      if (k === SPARK) {
        const floor = this.emitters[this.owner[i]].floorY + 0.015;
        if (this.pos[p + 1] < floor) {
          this.pos[p + 1] = floor;
          if (this.bounces[i] < 2) {
            this.vel[p + 1] = -this.vel[p + 1] * 0.38;
            this.vel[p] *= 0.55;
            this.vel[p + 2] *= 0.55;
            this.bounces[i]++;
          } else {
            this.vel[p + 1] = 0;
            this.vel[p] = 0;
            this.vel[p + 2] = 0;
          }
        }
      }
      // the picture's numbers: age, size
      const s = i * 3;
      const age01 = this.age[i] / this.life[i];
      this.state[s] = age01;
      this.state[s + 1] = k === SMOKE ? Math.max(0.16, this.emitters[this.owner[i]].width * 1.5) : k === SPARK ? 0.02 : 0.028 * (1 - age01 * 0.7);
    }
  }

  /** Each flame's picture state: the lean to the side, the pulse (with the flame's own flicker added, so its height and its light rise and fall together), the lean toward the camera. */
  flameState(out: Float32Array): void {
    for (let i = 0; i < this.emitters.length; i++) {
      const e = this.emitters[i];
      out[i * 3] = this.lean[i * 2];
      out[i * 3 + 1] = this.puff[i] * 0.6 + (flicker(this.time, e.seed) - 0.92) * 0.9;
      out[i * 3 + 2] = this.lean[i * 2 + 1];
    }
  }
}
