// The Forgotten Knight made from the user's concept painting: the painting cut into parts (scripts/art/slice-knight.cjs), hung on a skeleton whose joints sit where
// the painting's joints are, and animated by the same clips, blender, animator and simulation as the procedural Knight. At rest he is the painting, pixel for pixel;
// the clips are retargeted to his proportions (a shoulder farther back and shorter arms, so grip paths are scaled and shifted) and his sword is the painted one.
import type { Texture } from "three";
import { PoseBlender } from "../characters/blender";
import { newPose } from "../characters/pose";
import { Rig } from "../characters/rig";
import { KnightAnimator } from "../combat/knight-animator";
import { makeMoveSet } from "../combat/knight-moves";
import type { SpriteMoves } from "./knight-sprite";
import { moveDefsFrom } from "./knight-sprite";
import { buildSpriteKnightClips, type KnightProfile } from "./knight-sprite-clips";
import { artBladeSegment, artLength, artOffset, artRigSpec, type ArtManifest } from "./art";
import { ArtView } from "./art-view";
import knightJson from "./art/knight.json";
import { SecondaryMotion } from "./secondary";

export const KNIGHT_ART = knightJson as unknown as ArtManifest;

/** How the shared clips are retargeted to the painted Knight. */
export function knightArtProfile(m: ArtManifest = KNIGHT_ART): KnightProfile {
  const scale: [number, number] = [0.45, 0.75];
  const shift: [number, number] = [0.15, 0.1];
  // where his hand rests relative to his sword shoulder in the painting, expressed as the key that retargets onto it
  const rest = artOffset(m, "upperN", "handN");
  return {
    thigh: artLength(m, "thighN", "shinN"),
    shin: artLength(m, "shinN", "footN"),
    guard: { grip: [(rest[0] - shift[0]) / scale[0], (rest[1] - shift[1]) / scale[1]], angle: m.sword!.restAngle },
    gripShift: shift,
    gripScale: scale,
  };
}

export interface ArtKnightMoves extends SpriteMoves {
  manifest: ArtManifest;
}

let cached: ArtKnightMoves | null = null;

/** The painted Knight's clips and move table (built once; the clips are baked on a skeleton of his own). */
export function buildKnightArtMoves(): ArtKnightMoves {
  if (cached) return cached;
  const rig = new Rig(artRigSpec(KNIGHT_ART));
  const lib = buildSpriteKnightClips(rig, knightArtProfile(), { segment: artBladeSegment(KNIGHT_ART) });
  const moves = moveDefsFrom(lib);
  cached = { moves, set: makeMoveSet(moves), lib, rig, manifest: KNIGHT_ART };
  return cached;
}

export class ArtKnight {
  readonly view: ArtView;
  readonly blender: PoseBlender;
  readonly animator: KnightAnimator;
  private readonly secondary: SecondaryMotion;
  private readonly pose;
  private sitAmount = 0;

  constructor(texture: Texture | null) {
    const shared = buildKnightArtMoves();
    this.view = new ArtView(KNIGHT_ART, texture);
    this.blender = new PoseBlender(this.view.rig);
    this.animator = new KnightAnimator(this.blender, shared.lib.clips, shared.lib.holds);
    this.secondary = new SecondaryMotion(this.view.rig);
    this.pose = newPose(this.view.rig.count);
  }

  /** Poses him from the simulation's view of him; same contract as the procedural Knight's `update`. */
  update(view: Parameters<KnightAnimator["update"]>[0], alpha: number, dt: number, speedForward: number, vy: number): void {
    this.animator.update(view, alpha);
    this.blender.update(dt);
    this.pose.set(this.blender.pose);
    this.secondary.update(dt, speedForward, vy, this.pose);
    if (this.sitAmount > 0) this.applySit(this.sitAmount);
    this.view.rig.apply(this.pose);
    this.view.update();
  }

  /** 0 standing to 1 seated (thighs forward, knees bent, hips dropped to where the knees put them); applied over whatever the clips posed. */
  setSit(amount: number): void {
    this.sitAmount = Math.min(1, Math.max(0, amount));
  }

  private applySit(a: number): void {
    const rig = this.view.rig;
    const rad = Math.PI / 180;
    const blend = (joint: string, channel: number, to: number) => {
      const i = rig.id(joint) * 6 + channel;
      this.pose[i] += (to - this.pose[i]) * a;
    };
    const RZ = 2;
    const PY = 4;
    for (const side of ["N", "F"]) {
      blend(`thigh${side}`, RZ, 86 * rad);
      blend(`shin${side}`, RZ, -88 * rad);
      blend(`foot${side}`, RZ, 2 * rad);
    }
    const thigh = artLength(KNIGHT_ART, "thighN", "shinN");
    const shin = artLength(KNIGHT_ART, "shinN", "footN");
    // standing the legs reach thigh + shin; seated, the thigh is almost level, so the hips come down by the difference
    blend("hips", PY, -(thigh + shin - (thigh * Math.cos(86 * rad) + shin)));
    // the chest settles back a little, and the sword arm rests
    blend("chest", RZ, 6 * rad);
  }

  reset(): void {
    this.sitAmount = 0;
    this.animator.reset();
    this.secondary.reset();
  }

  dispose(): void {
    this.view.dispose();
  }
}
