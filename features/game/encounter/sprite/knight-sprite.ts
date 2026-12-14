// The flat Knight as one thing the game can hold: a rig, its baked clips, an animator and blender driven by the combat simulation exactly as the 3D Knight is,
// spring-driven cloth, and a painter that turns the pose into a pixel picture each frame. `buildSpriteMoves` gives the simulation its move definitions, with the
// hit volumes read from this sprite's own blade, so the simulation does not know which Knight it is driving.
import { PoseBlender } from "../characters/blender";
import { newPose } from "../characters/pose";
import type { Rig } from "../characters/rig";
import { KnightAnimator } from "../combat/knight-animator";
import { makeMoveSet, SPECS } from "../combat/knight-moves";
import type { MoveSet } from "../combat/knight-sim";
import type { HitSegment, MoveDef } from "../combat/types";
import { KnightPainter, SPRITE } from "./knight-draw";
import { createKnightRig } from "./knight-rig";
import { buildSpriteKnightClips, type SpriteKnightClips } from "./knight-sprite-clips";
import { SecondaryMotion } from "./secondary";

/** The blade's hit thickness. Generous: the sprite is flat, so the depth of the world has to be forgiven (a swing in the plane he faces hits what is near it). */
export const SPRITE_BLADE_RADIUS = 0.2;

export interface SpriteMoves {
  moves: Record<string, MoveDef>;
  set: MoveSet;
  lib: SpriteKnightClips;
  rig: Rig;
}

let cached: SpriteMoves | null = null;

/** The move table for the flat Knight: the shared frame data, with the blade segments from the sprite's baked clips (shared; built once). */
/** The move definitions for a library of baked clips: the shared frame data, with the blade segments from the clips (in the plane he faces: forward is the simulation's z). */
export function moveDefsFrom(lib: SpriteKnightClips): Record<string, MoveDef> {
  const moves: Record<string, MoveDef> = {};
  for (const spec of SPECS) {
    // The plane he fights in is the vertical plane through the way he faces: forward is the simulation's z, so a blade point (x forward, y up) is (0, y, x).
    const segments: (HitSegment[] | null)[] = lib.blades[spec.id].map((s) => [{ a: { x: 0, y: s.a[1], z: s.a[0] }, b: { x: 0, y: s.b[1], z: s.b[0] }, r: SPRITE_BLADE_RADIUS }]);
    moves[spec.id] = {
      id: spec.id,
      clip: spec.id,
      startup: spec.startup,
      active: spec.active,
      recovery: spec.recovery,
      hit: spec.hit,
      ground: spec.ground,
      air: spec.air,
      motion: spec.motion ?? [],
      gravityScale: spec.gravityScale ?? 1,
      stopFall: spec.stopFall,
      charge: spec.charge,
      cancels: spec.cancels ?? [],
      events: spec.events ?? [],
      segments,
      reach: 1.5,
      cost: spec.cost,
    };
  }
  return moves;
}

export function buildSpriteMoves(): SpriteMoves {
  if (cached) return cached;
  const rig = createKnightRig();
  const lib = buildSpriteKnightClips(rig);
  const moves = moveDefsFrom(lib);
  cached = { moves, set: makeMoveSet(moves), lib, rig };
  return cached;
}

export class SpriteKnight {
  readonly rig: Rig;
  readonly blender: PoseBlender;
  readonly animator: KnightAnimator;
  readonly painter: KnightPainter;
  private readonly secondary: SecondaryMotion;
  private readonly pose;

  constructor() {
    // The clips are baked on a shared rig; this knight poses its own copy of the same skeleton.
    const shared = buildSpriteMoves();
    this.rig = createKnightRig();
    this.blender = new PoseBlender(this.rig);
    this.animator = new KnightAnimator(this.blender, shared.lib.clips, shared.lib.holds);
    this.painter = new KnightPainter(this.rig);
    this.secondary = new SecondaryMotion(this.rig);
    this.pose = newPose(this.rig.count);
  }

  /** The size of the picture and where the feet are in it (so the caller can place the billboard). */
  readonly sprite = SPRITE;

  /**
   * Poses and paints him. `view` is the simulation's view of the Knight, `alpha` how far the render is between its last step and the next, `dt` the real time
   * since the last call (zero in a hit-stop), `speedForward` and `vy` how he is moving, for the cloth.
   */
  update(view: Parameters<KnightAnimator["update"]>[0], alpha: number, dt: number, speedForward: number, vy: number) {
    this.animator.update(view, alpha);
    this.blender.update(dt);
    this.pose.set(this.blender.pose);
    this.secondary.update(dt, speedForward, vy, this.pose);
    this.rig.apply(this.pose);
    return this.painter.paint();
  }

  reset(): void {
    this.animator.reset();
    this.secondary.reset();
  }
}
