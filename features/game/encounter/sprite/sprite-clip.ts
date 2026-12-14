// Bakes a move for the flat Knight. A slash is designed as the path of the sword (where the grip is, as an offset from the shoulder, and which way the blade
// points on the screen); a two-bone solve finds the shoulder and elbow that put the hand there, and the answer is written as ordinary pose keys at 60 Hz next
// to the hand-keyed body. With one plane there is no elbow swivel to choose, so it cannot flip: the elbow always bends down and back. The blade's position at
// every frame is then read back from the finished clip, so what hurts is what is drawn.
import { Vector3 } from "three";
import { Clip, ClipBuilder, type Track } from "../characters/clip";
import { EASES, type EaseName } from "../characters/clip";
import { CHANNELS, DEG, newPose, RZ } from "../characters/pose";
import type { Rig } from "../characters/rig";
import { bladeSegment } from "./knight-draw";

export const FPS = 60;
export const fr = (frames: number) => frames / FPS;

/** One beat of the sword's path: where the grip is (an offset from the shoulder: x forward, y up), and the blade's angle on the screen (0 forward, 90 up). */
export interface SwordKey2 {
  f: number;
  grip: [number, number];
  angle: number;
  /** How the motion arrives here from the previous key. */
  ease?: EaseName;
}

export interface SpriteClipSpec {
  name: string;
  frames: number;
  loop?: boolean;
  sword: SwordKey2[];
  /** Added to every grip key: moves a path designed for one shoulder position onto a skeleton whose shoulder is somewhere else. */
  gripShift?: [number, number];
  /** Multiplies every grip key (before the shift): a skeleton with shorter arms or a shoulder farther back cannot reach as far forward. */
  gripScale?: [number, number];
  /** The hand-keyed body, in seconds (use `fr`). It must not touch the sword arm. */
  body: (b: ClipBuilder) => void;
  phases?: { anticipation: number; strike: number; impact: number; followThrough: number; recovery: number };
  events?: { f: number; name: string }[];
}

export interface SpriteBakeReport {
  /** The farthest the hand ended up from where the path wanted it (units): non-zero only where the path asks more than the arm can reach. */
  maxMiss: number;
  /** The most reach used, as a share of the arm's length. */
  maxStretch: number;
  /** The biggest turn of the shoulder, elbow and blade in one frame (degrees). */
  maxStep: { upper: number; fore: number; blade: number };
  /** The fastest the blade's tip moves (units a second) and the frame it does. */
  tipSpeed: { value: number; frame: number };
  /** For a loop: how far the last frame's pose is from the first's (should be a frame's motion at most). */
  loopGap: number;
  /** The turn of the shoulder, elbow and blade into each frame (degrees), for finding where a pop is. */
  steps: [number, number, number][];
}

export interface SpriteBake {
  clip: Clip;
  report: SpriteBakeReport;
  /** The blade at each frame 0..frames: base and tip in the plane (x forward, y up). */
  blade: { a: [number, number]; b: [number, number] }[];
}

/** The sword path sampled at a frame: Catmull-Rom through the keys (so the blade does not stop at each one), with each key's ease shaping the time. */
function sampleSword(keys: readonly SwordKey2[], frame: number, out: { x: number; y: number; angle: number }): void {
  if (frame <= keys[0].f) return void Object.assign(out, { x: keys[0].grip[0], y: keys[0].grip[1], angle: keys[0].angle });
  const last = keys[keys.length - 1];
  if (frame >= last.f) return void Object.assign(out, { x: last.grip[0], y: last.grip[1], angle: last.angle });
  let i = 0;
  while (keys[i + 1].f < frame) i++;
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k0 = keys[Math.max(0, i - 1)];
  const k3 = keys[Math.min(keys.length - 1, i + 2)];
  const u = EASES[k2.ease ?? "smooth"]((frame - k1.f) / (k2.f - k1.f));
  const cr = (p0: number, p1: number, p2: number, p3: number) => 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  // the angles are unwrapped against the key before so the blade turns the short way
  const unwrap = (a: number, to: number) => a + Math.round((to - a) / 360) * 360;
  const a1 = k1.angle;
  const a0 = unwrap(k0.angle, a1);
  const a2 = unwrap(k2.angle, a1);
  const a3 = unwrap(k3.angle, a2);
  out.x = cr(k0.grip[0], k1.grip[0], k2.grip[0], k3.grip[0]);
  out.y = cr(k0.grip[1], k1.grip[1], k2.grip[1], k3.grip[1]);
  out.angle = cr(a0, a1, a2, a3);
}

const wrap = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

/** What differs between characters: the length of the upper arm and forearm, and how to read the weapon's hit segment off the rig. */
export interface BakeOptions {
  upper?: number;
  fore?: number;
  segment?: (rig: Rig) => { a: [number, number]; b: [number, number] };
}

export function bakeSpriteClip(rig: Rig, spec: SpriteClipSpec, options: BakeOptions = {}): SpriteBake {
  const frames = spec.frames;
  const duration = fr(frames);
  const builder = new ClipBuilder(rig, spec.name);
  spec.body(builder);
  if (spec.loop) builder.loop(duration);
  else builder.length(duration);
  const body = builder.build();

  const pose = newPose(rig.count);
  const upper = rig.id("upperN");
  const fore = rig.id("foreN");
  const hand = rig.id("handN");
  const sword = rig.id("sword");
  const chest = rig.id("chest");
  const count = spec.loop ? frames : frames + 1;
  const zUpper = new Array<number>(count);
  const zFore = new Array<number>(count);
  const zSword = new Array<number>(count);
  const report: SpriteBakeReport = { maxMiss: 0, maxStretch: 0, maxStep: { upper: 0, fore: 0, blade: 0 }, tipSpeed: { value: 0, frame: 0 }, loopGap: 0, steps: [] };
  // The bones' lengths and the directions they point at rest come from the rig itself, so a skeleton whose arm is not exactly vertical (a painted one) is solved
  // correctly: an arm's absolute turn is the direction it must point minus the direction it rests at.
  const foreRest = [rig.rest[fore * 3], rig.rest[fore * 3 + 1]];
  const handRest = [rig.rest[hand * 3], rig.rest[hand * 3 + 1]];
  const L1 = options.upper ?? Math.hypot(foreRest[0], foreRest[1]);
  const L2 = options.fore ?? Math.hypot(handRest[0], handRest[1]);
  const restUpper = Math.atan2(foreRest[1], foreRest[0]);
  const restFore = Math.atan2(handRest[1], handRest[0]);
  const shift = spec.gripShift ?? [0, 0];
  const scale = spec.gripScale ?? [1, 1];
  const segmentOf = options.segment ?? bladeSegment;
  const want = { x: 0, y: 0, angle: 0 };
  const shoulder = new Vector3();
  let prevElbow: [number, number] | null = null;

  for (let f = 0; f < count; f++) {
    pose.fill(0);
    body.sample(pose, fr(f));
    rig.apply(pose);
    rig.nodes[upper].getWorldPosition(shoulder);
    const parent = rig.nodes[chest].matrixWorld.elements;
    const chestAbs = Math.atan2(parent[1], parent[0]);
    sampleSword(spec.sword, f, want);
    want.x = want.x * scale[0] + shift[0];
    want.y = want.y * scale[1] + shift[1];
    const gx = shoulder.x + want.x;
    const gy = shoulder.y + want.y;
    let dx = gx - shoulder.x;
    let dy = gy - shoulder.y;
    let d = Math.hypot(dx, dy);
    const reach = Math.min(Math.max(d, Math.abs(L1 - L2) + 1e-3), (L1 + L2) * 0.9995);
    report.maxStretch = Math.max(report.maxStretch, d / (L1 + L2));
    report.maxMiss = Math.max(report.maxMiss, Math.max(0, d - (L1 + L2) * 0.9995));
    if (d < 1e-6) {
      dx = 0;
      dy = -1;
      d = 1;
    }
    const ux = dx / d;
    const uy = dy / d;
    const along = (L1 * L1 - L2 * L2 + reach * reach) / (2 * reach);
    const out = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    // The elbow is one of two points, mirror images across the line from shoulder to hand. The first frame takes the one on the down-and-back side; after
    // that each frame takes whichever is nearest the last frame's, so it never swaps sides (any fixed rule about which side has a direction where it flips).
    const nx = -uy;
    const ny = ux;
    const ax = shoulder.x + ux * along;
    const ay = shoulder.y + uy * along;
    let sign = nx * -0.6 + ny * -0.8 >= 0 ? 1 : -1;
    if (prevElbow) {
      const dPlus = Math.hypot(ax + nx * out - prevElbow[0], ay + ny * out - prevElbow[1]);
      const dMinus = Math.hypot(ax - nx * out - prevElbow[0], ay - ny * out - prevElbow[1]);
      sign = dPlus <= dMinus ? 1 : -1;
    }
    const ex = ax + nx * out * sign;
    const ey = ay + ny * out * sign;
    prevElbow = [ex, ey];
    const wx = shoulder.x + ux * reach;
    const wy = shoulder.y + uy * reach;
    const upperAbs = Math.atan2(ey - shoulder.y, ex - shoulder.x) - restUpper;
    const foreAbs = Math.atan2(wy - ey, wx - ex) - restFore;
    zUpper[f] = wrap(upperAbs - chestAbs);
    zFore[f] = wrap(foreAbs - upperAbs);
    zSword[f] = wrap(want.angle * DEG - foreAbs);
  }
  // keep every angle continuous from frame to frame (no 2π jumps)
  const settle = (z: number[]) => {
    for (let f = 1; f < z.length; f++) z[f] += Math.round((z[f - 1] - z[f]) / (Math.PI * 2)) * Math.PI * 2;
  };
  settle(zUpper);
  settle(zFore);
  settle(zSword);
  for (let f = 1; f < count; f++) {
    report.steps[f] = [Math.abs(zUpper[f] - zUpper[f - 1]) / DEG, Math.abs(zFore[f] - zFore[f - 1]) / DEG, Math.abs(zSword[f] - zSword[f - 1]) / DEG];
    report.maxStep.upper = Math.max(report.maxStep.upper, Math.abs(zUpper[f] - zUpper[f - 1]) / DEG);
    report.maxStep.fore = Math.max(report.maxStep.fore, Math.abs(zFore[f] - zFore[f - 1]) / DEG);
    report.maxStep.blade = Math.max(report.maxStep.blade, Math.abs(zSword[f] - zSword[f - 1]) / DEG);
  }
  if (spec.loop) report.loopGap = Math.max(Math.abs(zUpper[count - 1] - zUpper[0]), Math.abs(zFore[count - 1] - zFore[0]), Math.abs(zSword[count - 1] - zSword[0])) / DEG;

  const tracks: Track[] = [...body.tracks];
  const owned = new Set(tracks.map((t) => t.slot));
  for (const [joint, z] of [
    [upper, zUpper],
    [fore, zFore],
    [sword, zSword],
  ] as const) {
    const slot = joint * CHANNELS + RZ;
    if (owned.has(slot)) throw new Error(`Move ${spec.name}: the body keys must not touch the sword arm (${rig.names[joint]})`);
    tracks.push({ slot, keys: z.map((v, f) => ({ t: fr(f), v, ease: "linear" as const })) });
  }
  const p = spec.phases;
  const phases = p ? { anticipation: fr(p.anticipation), strike: fr(p.strike), impact: fr(p.impact), followThrough: fr(p.followThrough), recovery: fr(p.recovery) } : undefined;
  const events = [...body.events, ...(spec.events ?? []).map((e) => ({ t: fr(e.f), name: e.name }))];
  const clip = new Clip(spec.name, duration, !!spec.loop, tracks, events, rig.count, phases);

  // read the blade back from the finished clip
  const blade: SpriteBake["blade"] = [];
  const tips: [number, number][] = [];
  for (let f = 0; f <= frames; f++) {
    pose.fill(0);
    clip.sample(pose, fr(Math.min(f, spec.loop ? frames - 1e-6 : frames)));
    rig.apply(pose);
    const seg = segmentOf(rig);
    blade.push(seg);
    tips.push(seg.b);
    if (f > 0) {
      const speed = Math.hypot(seg.b[0] - tips[f - 1][0], seg.b[1] - tips[f - 1][1]) * FPS;
      if (speed > report.tipSpeed.value) report.tipSpeed = { value: speed, frame: f };
    }
  }
  return { clip, report, blade };
}
