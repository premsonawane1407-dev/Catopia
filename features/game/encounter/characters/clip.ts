// Animation clips as data. A clip is a set of keyed channels (only the ones it has something to say about) plus named events. Two kinds are made here:
// keyframed clips (built with `ClipBuilder`, in degrees, joint by joint) and procedural ones (a function that writes a pose, used for the run and walk so
// their stride follows the real speed). Both answer to the same `Source` interface, so the blender does not care which it plays.
//
// Every move has the same four beats, and the builder makes them explicit: anticipation (the body gathers), strike (the fast part, ending at `impact`),
// follow-through (the momentum carries on) and recovery (back to a stance that can do something next). `phases` records where each begins so the combat
// code and the tests can read them instead of guessing.
import { CHANNELS, DEG, PX, PY, PZ, RX, RY, RZ, newCoverage, type Coverage, type Pose } from "./pose";
import type { Rig } from "./rig";

export type EaseName = "linear" | "smooth" | "in" | "out" | "snap" | "hold";

/** How a segment of a track moves between its two keys (the ease belongs to the key the segment arrives at). */
export const EASES: Record<EaseName, (t: number) => number> = {
  linear: (t) => t,
  smooth: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  /** Almost all of the move at once and a little settling: the strike of a sword. */
  snap: (t) => 1 - Math.pow(1 - t, 5),
  hold: (t) => (t >= 1 ? 1 : 0),
};

export interface Key {
  t: number;
  v: number;
  ease: EaseName;
}

export interface Track {
  /** Index into the pose array (joint * CHANNELS + channel). */
  slot: number;
  keys: Key[];
}

export interface ClipEvent {
  /** Seconds from the start of the clip. */
  t: number;
  name: string;
}

export interface Phases {
  /** Seconds at which each beat begins. `impact` is the instant the strike lands. */
  anticipation: number;
  strike: number;
  impact: number;
  followThrough: number;
  recovery: number;
}

/** Anything the blender can play. */
export interface Source {
  name: string;
  /** Seconds for one pass (a loop repeats, anything else holds its last frame). */
  duration: number;
  loop: boolean;
  /** Channels the source writes. */
  coverage: Coverage;
  events: ClipEvent[];
  phases?: Phases;
  /** Writes the pose at time `t` (only the covered channels need to be correct). */
  sample(out: Pose, t: number): void;
}

export class Clip implements Source {
  readonly coverage: Coverage;
  readonly tracks: Track[];
  readonly events: ClipEvent[];

  constructor(
    readonly name: string,
    readonly duration: number,
    readonly loop: boolean,
    tracks: Track[],
    events: ClipEvent[],
    jointCount: number,
    readonly phases?: Phases,
  ) {
    this.tracks = tracks;
    this.events = [...events].sort((a, b) => a.t - b.t);
    this.coverage = newCoverage(jointCount);
    for (const t of tracks) this.coverage[t.slot] = 1;
  }

  sample(out: Pose, t: number): void {
    const time = this.loop ? ((t % this.duration) + this.duration) % this.duration : Math.min(Math.max(t, 0), this.duration);
    for (const track of this.tracks) out[track.slot] = evaluateTrack(track.keys, time, this.loop ? this.duration : 0);
  }
}

/** The value of a track at `t`; with a loop length, the last key blends back to the first so the cycle has no seam. */
export function evaluateTrack(keys: readonly Key[], t: number, loopLength = 0): number {
  const n = keys.length;
  if (n === 1) return keys[0].v;
  if (t <= keys[0].t) {
    if (loopLength > 0) {
      const last = keys[n - 1];
      const span = keys[0].t + loopLength - last.t;
      if (span > 1e-6) return interpolate(last.v, keys[0].v, (t + loopLength - last.t) / span, keys[0].ease);
    }
    return keys[0].v;
  }
  const last = keys[n - 1];
  if (t >= last.t) {
    if (loopLength > 0) {
      const span = keys[0].t + loopLength - last.t;
      if (span > 1e-6) return interpolate(last.v, keys[0].v, (t - last.t) / span, keys[0].ease);
    }
    return last.v;
  }
  let i = 0;
  while (i < n - 2 && keys[i + 1].t <= t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  return interpolate(a.v, b.v, (t - a.t) / Math.max(1e-6, b.t - a.t), b.ease);
}

function interpolate(a: number, b: number, u: number, ease: EaseName): number {
  return a + (b - a) * EASES[ease](Math.min(Math.max(u, 0), 1));
}

/** What a key sets for one joint: rotations in degrees (x flex, y turn, z tilt) and offsets in world units (px left, py up, pz forward). */
export interface JointKey {
  x?: number;
  y?: number;
  z?: number;
  px?: number;
  py?: number;
  pz?: number;
}
export type KeyPose = Record<string, JointKey>;

const CHANNEL_OF: Record<keyof JointKey, number> = { x: RX, y: RY, z: RZ, px: PX, py: PY, pz: PZ };

export class ClipBuilder {
  private readonly tracks = new Map<number, Key[]>();
  private readonly events: ClipEvent[] = [];
  private phases: Partial<Phases> = {};
  private duration = 0;
  private looping = false;

  constructor(private readonly rig: Rig, private readonly name: string) {}

  /** Sets one beat of the move's timeline (seconds). */
  phase(name: keyof Phases, t: number): this {
    this.phases[name] = t;
    return this;
  }

  /** A pose at time `t`; `ease` shapes the motion arriving at it from the previous key. */
  key(t: number, pose: KeyPose, ease: EaseName = "smooth"): this {
    for (const [joint, channels] of Object.entries(pose)) {
      const j = this.rig.id(joint);
      for (const [c, value] of Object.entries(channels) as [keyof JointKey, number | undefined][]) {
        if (value === undefined) continue;
        const slot = j * CHANNELS + CHANNEL_OF[c];
        const v = c === "px" || c === "py" || c === "pz" ? value : value * DEG;
        const list = this.tracks.get(slot) ?? [];
        if (list.length && list[list.length - 1].t >= t) throw new Error(`Clip ${this.name}: keys for ${joint}.${c} must run forward in time (${t})`);
        list.push({ t, v, ease });
        this.tracks.set(slot, list);
      }
    }
    this.duration = Math.max(this.duration, t);
    return this;
  }

  event(t: number, name: string): this {
    this.events.push({ t, name });
    this.duration = Math.max(this.duration, t);
    return this;
  }

  /** A loop: the last key blends back into the first. `length` is the time of one cycle. */
  loop(length: number): this {
    this.looping = true;
    this.duration = length;
    return this;
  }

  /** Makes the clip last at least `length` seconds (a pose can be held after its last key). */
  length(length: number): this {
    this.duration = Math.max(this.duration, length);
    return this;
  }

  build(): Clip {
    const tracks: Track[] = [];
    for (const [slot, keys] of this.tracks) tracks.push({ slot, keys });
    const p = this.phases;
    const phases: Phases | undefined =
      p.impact !== undefined
        ? { anticipation: p.anticipation ?? 0, strike: p.strike ?? p.impact * 0.5, impact: p.impact, followThrough: p.followThrough ?? p.impact, recovery: p.recovery ?? p.impact }
        : undefined;
    return new Clip(this.name, Math.max(this.duration, 1e-3), this.looping, tracks, this.events, this.rig.count, phases);
  }
}

/** A procedural source: a function writes the pose. `duration` is the length of one cycle (a loop). */
export class ProceduralSource implements Source {
  readonly coverage: Coverage;
  readonly events: ClipEvent[] = [];
  constructor(
    readonly name: string,
    readonly duration: number,
    readonly loop: boolean,
    jointCount: number,
    covered: readonly number[],
    private readonly write: (out: Pose, t: number) => void,
  ) {
    this.coverage = newCoverage(jointCount);
    for (const slot of covered) this.coverage[slot] = 1;
  }
  sample(out: Pose, t: number): void {
    this.write(out, t);
  }
}

/** Every slot of the named joints (all six channels), for procedural sources that write whole joints. */
export function slotsOf(rig: Rig, joints: readonly string[]): number[] {
  const out: number[] = [];
  for (const name of joints) for (let c = 0; c < CHANNELS; c++) out.push(rig.id(name) * CHANNELS + c);
  return out;
}

/** The events a source passes between `from` and `to` (seconds of its own time); handles a loop wrapping round. */
export function eventsBetween(source: Source, from: number, to: number): ClipEvent[] {
  if (source.events.length === 0 || to === from) return [];
  const hit: ClipEvent[] = [];
  if (source.loop && to >= source.duration) {
    for (const e of source.events) if (e.t > from && e.t <= source.duration) hit.push(e);
    const wrapped = to % source.duration;
    for (const e of source.events) if (e.t <= wrapped) hit.push(e);
    return hit;
  }
  for (const e of source.events) if (e.t > from && e.t <= to) hit.push(e);
  return hit;
}
