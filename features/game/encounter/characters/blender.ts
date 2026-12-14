// Layers animation without pops. Three kinds of voice play at once:
//   base      the whole-body loop (idle, run, fall). A new one crossfades in while the old ones fade out; the mix is normalised, so interrupting a
//             half-finished crossfade carries on from exactly where the pose was.
//   action    an override over the base (an attack, a dodge, a throw), per joint through a mask and per channel through the clip's own coverage, with a
//             smooth blend in at its start and out at its end. Several can play at once (an upper-body throw while the legs keep running).
//   additive  added on top (breathing, leaning into a turn, a flinch from a hit).
// Time is the caller's: `update(dt)` moves every voice on by `dt` (scaled by `timeScale`, which hit-stop sets to zero), and a voice can be "driven",
// meaning the combat simulation sets its time itself each frame so the animation lands exactly on the move's frame data.
import { addPose, lerpPose, newPose, smoothstep, type JointMask, type Pose } from "./pose";
import { eventsBetween, type ClipEvent, type Source } from "./clip";
import type { Rig } from "./rig";

export type Layer = "base" | "action" | "additive";

export interface PlayOptions {
  /** Seconds to blend in (an action also blends out over this long at its end unless `fadeOut` says otherwise). */
  fade?: number;
  fadeOut?: number;
  speed?: number;
  /** Where in the source to start, seconds. */
  time?: number;
  mask?: JointMask;
  /** The most this voice may weigh (0 to 1). */
  weight?: number;
  /** The caller sets `voice.time` each frame; the voice does not advance by itself. */
  driven?: boolean;
  /** An action that holds its last frame until stopped, instead of fading out at its end. */
  hold?: boolean;
}

export interface Voice {
  readonly id: number;
  readonly layer: Layer;
  readonly source: Source;
  time: number;
  /** For a driven voice: where `time` was at the last update, so the events between can be found. */
  lastTime: number;
  speed: number;
  mask?: JointMask;
  maxWeight: number;
  fadeIn: number;
  fadeOut: number;
  driven: boolean;
  hold: boolean;
  /** Current weight after the envelope. */
  weight: number;
  age: number;
  stopAge: number;
  stopFade: number;
  stopping: boolean;
  /** True once the voice has faded out completely and been removed. */
  dead: boolean;
}

export interface BlenderEvent {
  voice: number;
  layer: Layer;
  source: string;
  event: ClipEvent;
}

let nextVoice = 1;

export class PoseBlender {
  /** The result of the last `update`. */
  readonly pose: Pose;
  timeScale = 1;
  /** Events the voices passed during the last `update`. */
  events: BlenderEvent[] = [];
  private voices: Voice[] = [];
  private readonly scratch: Pose;
  private readonly accum: Pose;

  constructor(readonly rig: Rig) {
    this.pose = newPose(rig.count);
    this.scratch = newPose(rig.count);
    this.accum = newPose(rig.count);
  }

  base(source: Source, options: PlayOptions = {}): Voice {
    const fade = options.fade ?? 0.15;
    // The voices already playing step aside over the same time the new one comes in.
    for (const v of this.voices) if (v.layer === "base" && !v.stopping) this.stop(v, fade);
    return this.add("base", source, { ...options, fade });
  }

  action(source: Source, options: PlayOptions = {}): Voice {
    return this.add("action", source, options);
  }

  additive(source: Source, options: PlayOptions = {}): Voice {
    return this.add("additive", source, { hold: true, ...options });
  }

  private add(layer: Layer, source: Source, o: PlayOptions): Voice {
    const fade = o.fade ?? 0.08;
    const voice: Voice = {
      id: nextVoice++,
      layer,
      source,
      time: o.time ?? 0,
      lastTime: o.time ?? 0,
      speed: o.speed ?? 1,
      mask: o.mask,
      maxWeight: o.weight ?? 1,
      fadeIn: fade,
      fadeOut: o.fadeOut ?? fade,
      driven: o.driven ?? false,
      hold: o.hold ?? false,
      weight: fade > 0 ? 0 : o.weight ?? 1,
      age: 0,
      stopAge: 0,
      stopFade: 0,
      stopping: false,
      dead: false,
    };
    this.voices.push(voice);
    return voice;
  }

  /** Fades a voice out and removes it. */
  stop(voice: Voice, fade = 0.1): void {
    if (voice.stopping) return;
    voice.stopping = true;
    voice.stopFade = Math.max(fade, 1e-3);
    voice.stopAge = 0;
  }

  stopLayer(layer: Layer, fade = 0.1): void {
    for (const v of this.voices) if (v.layer === layer) this.stop(v, fade);
  }

  /** Removes every voice (of one layer, or all) at once, with no fade: for a cut, a respawn, or a test that wants a clean start. */
  clear(layer?: Layer): void {
    this.voices = layer ? this.voices.filter((v) => v.layer !== layer) : [];
  }

  /** Voices still alive in a layer, oldest first. */
  playing(layer: Layer): readonly Voice[] {
    return this.voices.filter((v) => v.layer === layer && !v.dead);
  }

  /** Whether any non-stopping voice in `layer` is running (a one-shot that has not reached its end). */
  busy(layer: Layer): boolean {
    return this.voices.some((v) => v.layer === layer && !v.stopping && !v.dead);
  }

  update(dt: number): Pose {
    this.events = [];
    const step = Math.max(0, dt) * this.timeScale;
    for (const v of this.voices) this.advance(v, step, Math.max(0, dt));
    this.voices = this.voices.filter((v) => !v.dead);

    // Base: the normalised mix of every base voice. A channel a base clip does not key is the rest pose (zero), so it blends in from rest like any other;
    // counting only the voices that key a channel would make that channel jump to the new clip's value the instant it starts.
    this.accum.fill(0);
    let total = 0;
    for (const v of this.voices) {
      if (v.layer !== "base" || v.weight <= 0) continue;
      this.scratch.fill(0);
      v.source.sample(this.scratch, v.time);
      for (let i = 0; i < this.accum.length; i++) this.accum[i] += this.scratch[i] * v.weight;
      total += v.weight;
    }
    for (let i = 0; i < this.pose.length; i++) this.pose[i] = total > 1e-6 ? this.accum[i] / total : 0;

    for (const v of this.voices) {
      if (v.layer === "base" || v.weight <= 0) continue;
      this.scratch.fill(0);
      v.source.sample(this.scratch, v.time);
      if (v.layer === "action") lerpPose(this.pose, this.pose, this.scratch, v.weight, v.mask, v.source.coverage);
      else addPose(this.pose, this.scratch, v.weight, v.mask, v.source.coverage);
    }
    return this.pose;
  }

  private fire(v: Voice, events: ClipEvent[]): void {
    for (const e of events) this.events.push({ voice: v.id, layer: v.layer, source: v.source.name, event: e });
  }

  private advance(v: Voice, step: number, realDt: number): void {
    const s = v.source;
    v.age += realDt;
    if (v.driven) {
      // The caller moved `time` since the last update; the events between are the ones to fire.
      if (!s.loop) v.time = Math.min(Math.max(v.time, 0), s.duration);
      this.fire(v, eventsBetween(s, v.lastTime, v.time));
      v.lastTime = v.time;
    } else if (s.loop) {
      const from = v.time % s.duration;
      const to = from + step * v.speed;
      this.fire(v, eventsBetween(s, from, to));
      v.time = to % s.duration;
    } else {
      const to = Math.min(v.time + step * v.speed, s.duration);
      this.fire(v, eventsBetween(s, v.time, to));
      v.time = to;
    }
    // The end of a one-shot: an action fades out; a base or additive voice holds its last frame.
    const ended = !s.loop && v.time >= s.duration;

    let envelope = v.fadeIn > 0 ? smoothstep(v.age / v.fadeIn) : 1;
    if (v.layer === "action" && !s.loop && !v.hold && v.fadeOut > 0) {
      const remaining = s.duration - v.time;
      if (remaining < v.fadeOut) envelope *= smoothstep(remaining / v.fadeOut);
    }
    if (ended && v.layer === "action" && !v.hold && !v.stopping) {
      v.stopping = true;
      v.stopFade = Math.max(v.fadeOut, 1e-3);
      v.stopAge = 0;
    }
    if (v.stopping) {
      v.stopAge += realDt;
      envelope *= 1 - smoothstep(v.stopAge / v.stopFade);
      if (v.stopAge >= v.stopFade) v.dead = true;
    }
    v.weight = envelope * v.maxWeight;
  }
}

