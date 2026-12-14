// Poses the Knight from what the simulation says he is doing. The simulation decides; this only chooses which clips show it and where in them to be:
//   - on the ground: idle, walk or run, as a base loop, played at the speed his feet are actually travelling so they do not slide;
//   - in the air: the jump clip while rising and the fall clip while dropping (each a base that holds its last frame);
//   - an attack, a dash, a landing or a hit: an action over the whole body whose time is set from the simulation's own frame count, so the blade is exactly
//     where the frame data (and the hit volumes baked from the same clip) say it is.
// A hit-stop freezes the pose entirely. Pure TypeScript over the blender: it does not touch three.js objects, so it is tested without a renderer.
import type { PoseBlender, Voice } from "../characters/blender";
import type { Source } from "../characters/clip";
import type { KnightSim } from "./knight-sim";
import { FRAME } from "./tuning";

type View = ReturnType<KnightSim["view"]>;

/** How fast each locomotion clip carries him at its natural speed, in units a second (so the clip can be sped up or slowed to the real ground speed). */
export const GAIT_SPEED = { walk: 2.2, run: 6.5 } as const;

/** The speeds at which one gait gives way to the next. */
const WALK_FROM = 0.35;
const RUN_FROM = 3.6;

export class KnightAnimator {
  private base: { name: string; voice: Voice } | null = null;
  private action: { key: string; voice: Voice } | null = null;
  /** What the blender played last frame: for the tests and the debug readout. */
  current = { base: "", action: "" };

  constructor(
    private readonly blender: PoseBlender,
    private readonly sources: Readonly<Record<string, Source>>,
    private readonly holds: ReadonlySet<string> = new Set(),
  ) {}

  private source(name: string): Source {
    const s = this.sources[name];
    if (!s) throw new Error(`The Knight has no clip called ${name}`);
    return s;
  }

  private setBase(name: string, speed = 1): void {
    if (!this.base || this.base.name !== name) {
      const source = this.source(name);
      const fade = name === "jump" || name === "fall" ? 0.1 : 0.16;
      this.base = { name, voice: this.blender.base(source, { fade, speed }) };
    } else this.base.voice.speed = speed;
  }

  private setAction(key: string, clip: string, time: number, fade: number): void {
    if (!this.action || this.action.key !== key) {
      if (this.action) this.blender.stop(this.action.voice, fade);
      this.action = { key, voice: this.blender.action(this.source(clip), { driven: true, hold: true, fade, fadeOut: fade, time }) };
    }
    this.action.voice.time = time;
  }

  private clearAction(fade: number): void {
    if (!this.action) return;
    this.blender.stop(this.action.voice, fade);
    this.action = null;
  }

  /**
   * Call once per rendered frame with the simulation's current view, and how far (0 to 1) the render is between the simulation's last step and the next
   * (so the animation stays smooth at any refresh rate). The caller then calls `blender.update(dt)`.
   */
  update(view: View, alpha = 0): void {
    const frozen = view.hitstop > 0;
    const a = frozen ? 0 : Math.min(Math.max(alpha, 0), 1);
    this.blender.timeScale = frozen ? 0 : 1;

    // The base layer: what his legs are doing under everything.
    if (!view.grounded) this.setBase(view.vy > 0.6 ? "jump" : "fall");
    else if (view.speed < WALK_FROM) this.setBase("idle");
    else if (view.speed < RUN_FROM) this.setBase("walk", Math.min(1.6, view.speed / GAIT_SPEED.walk));
    else this.setBase("run", Math.min(1.35, view.speed / GAIT_SPEED.run));

    // The action layer: what the whole body is committed to.
    switch (view.action) {
      case "attack":
        if (view.moveId) this.setAction(`move:${view.moveId}`, view.moveId, (view.moveFrame + a) * FRAME, 0.05);
        break;
      case "dash":
        this.setAction("dash", "dash", (view.stateFrame + a) * FRAME, 0.04);
        break;
      case "land":
        this.setAction("land", "land", (view.stateFrame + a) * FRAME, 0.04);
        break;
      case "hurt":
        this.setAction("hurt", "hurt", (view.stateFrame + a) * FRAME, 0.03);
        break;
      case "dead":
        this.setAction("hurt", "hurt", this.source("hurt").duration, 0.05);
        break;
      default:
        this.clearAction(0.12);
    }
    this.current = { base: this.base?.name ?? "", action: this.action?.key ?? "" };
  }

  /** Forgets everything playing (after a respawn or a teleport). */
  reset(): void {
    this.blender.clear();
    this.base = null;
    this.action = null;
  }

  /** Whether a clip holds its last frame when it ends (the fall and the jump). */
  holdsLastFrame(name: string): boolean {
    return this.holds.has(name);
  }
}
