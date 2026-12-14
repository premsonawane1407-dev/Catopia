// Secondary motion for the flat Knight's cloth and tail: each joint of a chain is a damped spring that is pushed by how he is moving, so the cloak streams back
// when he runs, whips forward when he stops, lifts when he jumps and settles with a little overshoot, none of it keyed. Fixed sub-steps, so it is the same at any
// frame rate and under test.
import { CHANNELS, RZ, type Pose } from "../characters/pose";
import type { Rig } from "../characters/rig";

export interface ChainSpec {
  joints: readonly string[];
  /** Spring stiffness and damping (per second squared and per second). */
  stiff: number;
  damp: number;
  /** How hard his forward speed pushes the chain back (radians per unit of speed, per joint down the chain growing by `growth`), and his vertical speed lifts it. */
  trail: number;
  lift: number;
  growth: number;
  /** +1 for a chain that hangs down (trailing back is a negative turn), -1 for one that streams back (trailing is a lift, a negative turn too). */
  sign: 1 | -1;
  /** The most any one joint may turn (radians). */
  limit: number;
}

export const KNIGHT_CHAINS: ChainSpec[] = [
  { joints: ["cape1", "cape2", "cape3", "cape4", "cape5"], stiff: 70, damp: 8, trail: 0.045, lift: 0.02, growth: 0.28, sign: 1, limit: 1.0 },
  { joints: ["tail1", "tail2", "tail3", "tail4", "tail5"], stiff: 90, damp: 9, trail: 0.02, lift: 0.015, growth: 0.15, sign: -1, limit: 0.8 },
  { joints: ["scarf1", "scarf2", "scarf3"], stiff: 130, damp: 9, trail: 0.03, lift: 0.025, growth: 0.3, sign: -1, limit: 1.0 },
];

const STEP = 1 / 120;

export class SecondaryMotion {
  private readonly slots: number[][];
  private readonly angle: Float32Array[];
  private readonly speed: Float32Array[];
  private lastVx = 0;
  private lastVy = 0;
  private clock = 0;

  constructor(
    rig: Rig,
    private readonly chains: readonly ChainSpec[] = KNIGHT_CHAINS,
  ) {
    this.slots = chains.map((c) => c.joints.map((j) => rig.id(j) * CHANNELS + RZ));
    this.angle = chains.map((c) => new Float32Array(c.joints.length));
    this.speed = chains.map((c) => new Float32Array(c.joints.length));
  }

  /** Lets the chains hang still (after a teleport or a respawn). */
  reset(): void {
    for (const a of this.angle) a.fill(0);
    for (const s of this.speed) s.fill(0);
    this.lastVx = this.lastVy = 0;
  }

  /**
   * Moves the chains on by `dt` seconds. `vx` is his speed in the direction he faces (negative if he backs away), `vy` his vertical speed. Adds the chains' turns
   * onto `pose`, which already holds whatever the clips keyed (nothing, for the cloth).
   */
  update(dt: number, vx: number, vy: number, pose: Pose): void {
    let left = Math.min(dt, 0.1);
    while (left > 1e-6) {
      const h = Math.min(STEP, left);
      left -= h;
      this.clock += h;
      // how sharply his speed changed: stopping throws the cloth forward, starting drags it back
      const ax = (vx - this.lastVx) / Math.max(h, 1e-3);
      const ay = (vy - this.lastVy) / Math.max(h, 1e-3);
      this.lastVx = vx;
      this.lastVy = vy;
      this.chains.forEach((c, ci) => {
        const a = this.angle[ci];
        const w = this.speed[ci];
        for (let i = 0; i < a.length; i++) {
          const k = 1 + i * c.growth;
          // the turn the push would settle at: trailing is a negative turn for both kinds of chain
          let target = -(vx * c.trail * k) - vy * c.lift * k * c.sign * 0.5 - ax * 0.0009 * k;
          // a gentle idle flutter so nothing is ever perfectly still
          target += Math.sin(this.clock * (2.1 + i * 0.37) + ci * 1.7) * 0.025 * k;
          void ay;
          const accel = c.stiff * (target - a[i]) - c.damp * w[i];
          w[i] += accel * h;
          a[i] = Math.max(-c.limit, Math.min(c.limit, a[i] + w[i] * h));
        }
      });
    }
    this.chains.forEach((c, ci) => {
      for (let i = 0; i < c.joints.length; i++) pose[this.slots[ci][i]] += this.angle[ci][i];
    });
  }
}
