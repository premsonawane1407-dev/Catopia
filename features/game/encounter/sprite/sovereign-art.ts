// The Fallen Sovereign made from the user's concept painting, cut into parts (scripts/art/slice-sovereign.cjs) and hung on a skeleton at the painting's joints, then
// moved by the same clips, animator and simulation as her procedural self. At rest she is the painting. The painting has no weapon, so in a strike a blade of crimson
// energy extends from her clawed hand along the same weapon joint her hit volumes follow, and the orb in her raised hand leaves it when she throws it.
import { DataTexture, DoubleSide, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, RGBAFormat, SRGBColorSpace, UnsignedByteType, type Texture } from "three";
import { PoseBlender } from "../characters/blender";
import { newPose } from "../characters/pose";
import { Rig } from "../characters/rig";
import { BOSS_MOVES } from "../combat/sovereign-data";
import { artLength, artOffset, artRigSpec, artWeaponSegment, type ArtManifest } from "./art";
import { ArtView } from "./art-view";
import sovereignJson from "./art/sovereign.json";
import { PixelBuffer, mixColor } from "./raster";
import { SecondaryMotion } from "./secondary";
import { buildSovereignClips, type SovereignProfile } from "./sovereign-clips";
import { SOVEREIGN_CHAINS, SovereignAnimator, sovereignMoveDefs, type SovereignMoves } from "./sovereign-sprite";

export const SOVEREIGN_ART = sovereignJson as unknown as ArtManifest;

/** How the shared clips are retargeted to the painted Sovereign (see the Knight's profile). Her shoulder is a quarter of a unit ahead of her chest in a front view. */
export function sovereignArtProfile(m: ArtManifest = SOVEREIGN_ART): SovereignProfile {
  const k = 0.55;
  const shoulder = artOffset(m, "chest", "upperN");
  const shift: [number, number] = [k * 0.02 - shoulder[0], k * 0.2 - shoulder[1]];
  const rest = artOffset(m, "upperN", "handN");
  return {
    thigh: artLength(m, "thighN", "shinN"),
    shin: artLength(m, "shinN", "footN"),
    guard: { grip: [(rest[0] - shift[0]) / k, (rest[1] - shift[1]) / k], angle: m.weapon!.restAngle },
    gripShift: shift,
    gripScale: [k, k],
    // she glides on a body with no legs of its own: a crouch lowers her only a little, and the tail stays as painted
    crouchScale: 0.25,
    tailBase: 0,
    tailSway: 0.3,
  };
}

export interface ArtSovereignMoves extends SovereignMoves {
  manifest: ArtManifest;
}

let cached: ArtSovereignMoves | null = null;

export function buildSovereignArtMoves(): ArtSovereignMoves {
  if (cached) return cached;
  const rig = new Rig(artRigSpec(SOVEREIGN_ART));
  const lib = buildSovereignClips(rig, sovereignArtProfile(), artWeaponSegment(SOVEREIGN_ART));
  cached = { moves: sovereignMoveDefs(lib), lib, rig, manifest: SOVEREIGN_ART };
  return cached;
}

/** The blade of crimson energy as a small pixel picture (long and pointed, a white-hot core in a pink glow in a dark red edge, a few sparks about it). */
export function energyBladePicture(w = 192, h = 36): PixelBuffer {
  const b = new PixelBuffer(w, h);
  const mid = h / 2;
  const edge = 0x2a0620;
  const outer = 0xa01858;
  const glow = 0xf0327e;
  const hot = 0xffa6d8;
  const core = 0xffffff;
  // the half-width along the blade: a short thick base, then a long taper to the tip
  const half = (x: number) => (x < 12 ? 5 + x * 0.6 : Math.max(0, 12.2 * (1 - (x - 12) / (w - 14)) ** 0.8));
  for (let x = 0; x < w; x++) {
    const hw = half(x);
    for (let y = 0; y < h; y++) {
      const d = Math.abs(y + 0.5 - mid);
      if (d > hw + 1.2) continue;
      // a ragged edge: a few pixels either way, from a fixed pattern
      const rag = ((x * 7 + (y > mid ? 3 : 0)) % 5 === 0 ? 1 : 0) * (x > 20 ? 1 : 0);
      if (d > hw + 0.2 - rag) b.pixel(x, y, edge);
      else if (d > hw * 0.62) b.pixel(x, y, outer);
      else if (d > hw * 0.34) b.pixel(x, y, glow);
      else if (d > hw * 0.14) b.pixel(x, y, hot);
      else b.pixel(x, y, core);
    }
  }
  // sparks drifting off it
  for (const [x, y] of [[30, 3], [62, 31], [96, 5], [128, 30], [150, 8], [172, 26], [48, 33], [110, 2]]) b.pixel(x, y, mixColor(glow, hot, 0.5));
  return b;
}

export class ArtSovereign {
  readonly view: ArtView;
  readonly blender: PoseBlender;
  readonly animator: SovereignAnimator;
  /** The energy blade, on the weapon joint; visible only in a strike. */
  readonly energy: Mesh;
  private readonly energyMaterial: MeshBasicMaterial;
  private readonly energyTexture: DataTexture;
  private readonly secondary: SecondaryMotion;
  private readonly pose;
  private clock = 0;

  constructor(texture: Texture | null) {
    const shared = buildSovereignArtMoves();
    this.view = new ArtView(SOVEREIGN_ART, texture);
    this.blender = new PoseBlender(this.view.rig);
    this.animator = new SovereignAnimator(this.blender, shared.lib.clips);
    this.secondary = new SecondaryMotion(this.view.rig, SOVEREIGN_CHAINS);
    this.pose = newPose(this.view.rig.count);
    // the blade of energy, a quad along the weapon joint's +x
    const pic = energyBladePicture();
    this.energyTexture = new DataTexture(new Uint8Array(pic.data.buffer), pic.w, pic.h, RGBAFormat, UnsignedByteType);
    this.energyTexture.colorSpace = SRGBColorSpace;
    this.energyTexture.magFilter = NearestFilter;
    this.energyTexture.minFilter = NearestFilter;
    this.energyTexture.generateMipmaps = false;
    this.energyTexture.flipY = true;
    this.energyTexture.needsUpdate = true;
    this.energyMaterial = new MeshBasicMaterial({ map: this.energyTexture, transparent: true, alphaTest: 0.02, side: DoubleSide, toneMapped: false, depthWrite: false });
    const w = SOVEREIGN_ART.weapon!;
    const length = w.tip - w.start;
    // a little thicker than the picture's own proportions: it has to read as a blade at the size she is on the screen
    this.energy = new Mesh(new PlaneGeometry(length, ((length * pic.h) / pic.w) * 1.8), this.energyMaterial);
    this.energy.position.set(w.start + length / 2, 0, 0.12);
    this.energy.visible = false;
    this.view.rig.node("sword").add(this.energy);
  }

  update(view: Parameters<SovereignAnimator["update"]>[0], alpha: number, dt: number, forward: number): void {
    const frozen = view.hitstop > 0;
    this.animator.update(view, alpha);
    this.blender.update(frozen ? 0 : dt);
    this.pose.set(this.blender.pose);
    this.secondary.update(frozen ? 0 : dt, forward, 0, this.pose);
    this.view.rig.apply(this.pose);
    this.view.update();
    if (!frozen) this.clock += dt;

    // the energy blade grows out of her hand in the last frames of a strike's telegraph, stays through the swing and gutters out in the recovery
    const move = view.state === "attack" ? BOSS_MOVES.find((m) => m.id === view.moveId) : undefined;
    let strength = 0;
    if (move?.melee) {
      const f = view.moveFrame + alpha;
      const on = move.startup - 8;
      const off = move.startup + move.active + 4;
      strength = f < on ? 0 : f < on + 6 ? (f - on) / 6 : f < off ? 1 : Math.max(0, 1 - (f - off) / 6);
    }
    this.energy.visible = strength > 0.02;
    this.energyMaterial.opacity = Math.min(1, strength);
    this.energy.scale.set(0.2 + 0.8 * strength, 0.5 + 0.5 * strength, 1);

    // the orb in her raised hand pulses, brightens as she gathers a cast and leaves her hand when it is thrown
    const orb = this.view.parts.get("orb");
    if (orb) {
      let size = 1 + 0.05 * Math.sin(this.clock * 4);
      let shown = true;
      if (view.state === "attack" && view.moveId === "orb") {
        const f = view.moveFrame;
        if (f < 26) size *= 1 + 0.25 * (f / 26);
        else if (f < 40) shown = false;
        else size *= (f - 40) / 10;
      }
      orb.visible = shown && size > 0.02;
      orb.scale.setScalar(Math.max(0.01, size));
    }
  }

  reset(): void {
    this.animator.reset();
    this.secondary.reset();
  }

  dispose(): void {
    this.view.dispose();
    this.energyTexture.dispose();
    this.energyMaterial.dispose();
    this.energy.geometry.dispose();
  }
}
