// The Fallen Sovereign as one thing the game can hold: rig, baked clips, an animator that poses her from the simulation's view of her, spring-driven cloak, tail
// and gown, and the painter. `buildSovereignMoves` gives her simulation its move definitions, with hit volumes read from her staff in the baked clips (and none
// for the moves that hurt only through what they spawn).
import { PoseBlender } from "../characters/blender";
import { newPose } from "../characters/pose";
import type { Rig } from "../characters/rig";
import { BOSS_MOVES } from "../combat/sovereign-data";
import type { SovereignSim } from "../combat/sovereign-sim";
import type { HitSegment, MoveDef } from "../combat/types";
import { FRAME } from "../combat/tuning";
import { SecondaryMotion, type ChainSpec } from "./secondary";
import { buildSovereignClips, type SovereignClips } from "./sovereign-clips";
import { SOVEREIGN_SPRITE, SovereignPainter } from "./sovereign-draw";
import { createSovereignRig } from "./sovereign-rig";

/** The staff's hit thickness: generous for the same reason the sword's is (a flat picture in a world with depth). */
export const STAFF_RADIUS = 0.3;

export const SOVEREIGN_CHAINS: ChainSpec[] = [
  { joints: ["cape1", "cape2", "cape3", "cape4", "cape5", "cape6"], stiff: 55, damp: 7, trail: 0.05, lift: 0.02, growth: 0.25, sign: 1, limit: 1.0 },
  { joints: ["tail1", "tail2", "tail3", "tail4", "tail5", "tail6"], stiff: 70, damp: 8, trail: 0.015, lift: 0.012, growth: 0.12, sign: -1, limit: 0.7 },
  { joints: ["gown1", "gown2", "gown3", "gown4"], stiff: 60, damp: 7, trail: 0.04, lift: 0.02, growth: 0.25, sign: 1, limit: 0.8 },
];

export interface SovereignMoves {
  moves: Record<string, MoveDef>;
  lib: SovereignClips;
  rig: Rig;
}

let cached: SovereignMoves | null = null;

/** Her move definitions for a library of baked clips: the frame data, with the weapon's hit volumes from the clips (none for moves that hurt only through what they spawn). */
export function sovereignMoveDefs(lib: SovereignClips): Record<string, MoveDef> {
  const moves: Record<string, MoveDef> = {};
  for (const m of BOSS_MOVES) {
    const total = m.startup + m.active + m.recovery;
    const segments: (HitSegment[] | null)[] = m.melee
      ? lib.blades[m.id].map((s) => [{ a: { x: 0, y: s.a[1], z: s.a[0] }, b: { x: 0, y: s.b[1], z: s.b[0] }, r: STAFF_RADIUS }])
      : new Array(total + 1).fill(null);
    moves[m.id] = {
      id: m.id,
      clip: m.id,
      startup: m.startup,
      active: m.active,
      recovery: m.recovery,
      hit: m.hit,
      ground: true,
      air: false,
      motion: m.motion ?? [],
      gravityScale: 1,
      cancels: [],
      events: m.events,
      segments,
      reach: 2.2,
    };
  }
  return moves;
}

export function buildSovereignMoves(): SovereignMoves {
  if (cached) return cached;
  const rig = createSovereignRig();
  const lib = buildSovereignClips(rig);
  cached = { moves: sovereignMoveDefs(lib), lib, rig };
  return cached;
}

type View = ReturnType<SovereignSim["view"]>;

/** Chooses what she plays from the simulation's view of her: the same for the procedural and the painted Sovereign. */
export class SovereignAnimator {
  private base = "";
  private action = "";
  private actionVoice: ReturnType<PoseBlender["action"]> | null = null;
  /** What is playing, for the readout and the tests. */
  current = { base: "", action: "" };

  constructor(
    private readonly blender: PoseBlender,
    private readonly clips: SovereignClips["clips"],
  ) {}

  private setBase(name: string): void {
    if (this.base === name) return;
    this.base = name;
    this.blender.base(this.clips[name], { fade: 0.2 });
  }

  private setAction(key: string, clip: string, time: number, fade: number): void {
    if (this.action !== key) {
      if (this.actionVoice) this.blender.stop(this.actionVoice, fade);
      this.action = key;
      this.actionVoice = this.blender.action(this.clips[clip], { driven: true, hold: true, fade, fadeOut: fade, time });
    }
    if (this.actionVoice) this.actionVoice.time = time;
  }

  private clearAction(fade: number): void {
    if (this.actionVoice) this.blender.stop(this.actionVoice, fade);
    this.actionVoice = null;
    this.action = "";
  }

  /** Call once per rendered frame, before `blender.update`. */
  update(view: View, alpha: number): void {
    const frozen = view.hitstop > 0;
    const a = frozen ? 0 : Math.min(Math.max(alpha, 0), 1);
    this.blender.timeScale = frozen ? 0 : 1;
    this.setBase(view.speed > 0.4 ? "walk" : "idle");
    switch (view.state) {
      case "attack":
        if (view.moveId) this.setAction(`move:${view.moveId}`, view.moveId, (view.moveFrame + a) * FRAME, 0.05);
        break;
      case "stagger":
        this.setAction("stagger", "stagger", (view.stateFrame + a) * FRAME, 0.04);
        break;
      case "phase":
        this.setAction("phase", "phase", (view.stateFrame + a) * FRAME, 0.08);
        break;
      case "dead":
        this.setAction("death", "death", Math.min((view.stateFrame + a) * FRAME, this.clips.death.duration), 0.1);
        break;
      default:
        this.clearAction(0.14);
    }
    this.current = { base: this.base, action: this.action };
  }

  reset(): void {
    this.blender.clear();
    this.base = "";
    this.action = "";
    this.actionVoice = null;
  }
}

export class SovereignSprite {
  readonly rig: Rig;
  readonly blender: PoseBlender;
  readonly painter: SovereignPainter;
  readonly sprite = SOVEREIGN_SPRITE;
  readonly animator: SovereignAnimator;
  private readonly secondary: SecondaryMotion;
  private readonly pose;

  constructor() {
    const shared = buildSovereignMoves();
    this.rig = createSovereignRig();
    this.blender = new PoseBlender(this.rig);
    this.painter = new SovereignPainter(this.rig);
    this.secondary = new SecondaryMotion(this.rig, SOVEREIGN_CHAINS);
    this.animator = new SovereignAnimator(this.blender, shared.lib.clips);
    this.pose = newPose(this.rig.count);
  }

  /** What is playing, for the readout and the tests. */
  get current() {
    return this.animator.current;
  }

  /** Poses and paints her. `forward` is how fast she moves the way she faces (for the cloth). */
  update(view: View, alpha: number, dt: number, forward: number) {
    const frozen = view.hitstop > 0;
    this.animator.update(view, alpha);
    this.blender.update(frozen ? 0 : dt);
    this.pose.set(this.blender.pose);
    this.secondary.update(frozen ? 0 : dt, forward, 0, this.pose);
    this.rig.apply(this.pose);
    // the orb in her far hand burns brighter the closer she is to casting
    const casting = view.state === "attack" && (view.moveId === "orb" || view.moveId === "nova");
    return this.painter.paint({ orb: casting ? 1 : view.state === "dead" ? 0.2 : 0.7 });
  }

  reset(): void {
    this.animator.reset();
    this.secondary.reset();
  }
}
