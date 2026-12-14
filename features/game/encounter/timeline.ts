// A small, deterministic sequencer for the cinematics: things that happen at moments (`at`), things that change over a span of time (`span`), and a
// clock that can be paused. It has no idea what the things are; the acts give it functions. Time only moves when `update` is told it has, so a pause,
// a slow-motion hit-stop or a test that steps it by hand all behave the same.

export type Ease = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) * (1 - t),
  inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t: number) => t * t * t,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  /** Rises, overshoots a little, settles. */
  outBack: (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  smooth: (t: number) => t * t * (3 - 2 * t),
} as const satisfies Record<string, Ease>;

export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Moment {
  at: number;
  run: () => void;
  fired: boolean;
}
interface Span {
  from: number;
  to: number;
  run: (progress: number) => void;
  /** Called once with exactly 1 when the span ends (so a value never stops at 0.97). */
  finished: boolean;
  started: boolean;
}

export class Timeline {
  private moments: Moment[] = [];
  private spans: Span[] = [];
  /** Seconds since the timeline began (paused time does not count). */
  time = 0;
  paused = false;

  /** Runs `run` once when the timeline reaches `seconds`. */
  at(seconds: number, run: () => void): this {
    this.moments.push({ at: seconds, run, fired: false });
    return this;
  }

  /** Calls `run(progress)` every update from `from` to `to` seconds, with progress 0 to 1 (eased), and exactly 1 at the end. */
  span(from: number, to: number, run: (progress: number) => void, curve: Ease = ease.linear): this {
    this.spans.push({ from, to, run: (p) => run(curve(clamp01(p))), finished: false, started: false });
    return this;
  }

  /** How long the whole sequence lasts: the latest moment or span end. */
  get duration(): number {
    let d = 0;
    for (const m of this.moments) d = Math.max(d, m.at);
    for (const s of this.spans) d = Math.max(d, s.to);
    return d;
  }

  get done(): boolean {
    return this.time >= this.duration && this.moments.every((m) => m.fired) && this.spans.every((s) => s.finished);
  }

  /** Moves the clock on by `dt` seconds and fires what it passed, in time order. A long step still fires every moment, in order. */
  update(dt: number): void {
    if (this.paused || dt <= 0) return;
    const from = this.time;
    this.time += dt;
    const due = this.moments.filter((m) => !m.fired && m.at <= this.time).sort((a, b) => a.at - b.at);
    for (const m of due) {
      m.fired = true;
      m.run();
    }
    for (const s of this.spans) {
      if (s.finished) continue;
      if (this.time < s.from && from < s.from) continue;
      s.started = true;
      const len = Math.max(1e-6, s.to - s.from);
      const p = (this.time - s.from) / len;
      if (p >= 1) {
        s.finished = true;
        s.run(1);
      } else {
        s.run(Math.max(0, p));
      }
    }
  }

  /** Back to the beginning, ready to run again. */
  reset(): void {
    this.time = 0;
    this.paused = false;
    for (const m of this.moments) m.fired = false;
    for (const s of this.spans) {
      s.finished = false;
      s.started = false;
    }
  }
}
