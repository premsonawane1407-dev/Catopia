// Turns a move's two halves into one clip. The body (hips, legs, torso, head, tail, the free arm) is keyed by hand in the usual way; the sword arm is not keyed
// at all, it is solved: for every frame of the move the arm that holds the sword on its path is found (arm-ik.ts) and stored as ordinary keys, one a frame. The
// result plays like any other clip, and because the blade's path was the design, hit volumes baked from the finished clip follow what is drawn.
import { Quaternion, Vector3 } from "three";
import { ArmIK } from "./arm-ik";
import { Clip, ClipBuilder, type Phases, type Track } from "./clip";
import { CHANNELS, DEG, RX, RY, RZ, newPose } from "./pose";
import type { Rig } from "./rig";
import { SwordPath, newTarget, type SwordKey } from "./sword-path";
import { SWORD } from "./sword-model";

export const FPS = 60;
export const fr = (frames: number): number => frames / FPS;

export interface MoveClipSpec {
  name: string;
  /** Length in frames: the clip lasts exactly this long, so the move's frame data and its animation cannot drift apart. */
  frames: number;
  /** The sword's path, in frames. Grips are offsets from the right shoulder (x left, y up, z forward), so the torso's turning carries the sword and the arm's reach stays a known fraction. */
  sword: readonly SwordKey[];
  /** Keys the body. Times are in seconds (use `fr`). */
  body: (b: ClipBuilder) => void;
  /** Where each beat begins, in frames. */
  phases: { anticipation: number; strike: number; impact: number; followThrough: number; recovery: number };
  events?: readonly { f: number; name: string }[];
}

export interface BakeReport {
  /** The greatest reach the arm needed as a fraction of its length (1 or more means the target was at or beyond the arm's end). */
  maxStretch: number;
  /** The most the grip missed its target by, in world units. */
  maxMiss: number;
  /** The largest wrist angles asked of the hand, degrees. */
  maxWrist: [number, number, number];
  /** The largest change in any arm channel between two frames, degrees: a jump means a bad solve or a wrapped angle. */
  maxStep: number;
  /** The same for the wrist alone, which can swing violently near its gimbal without the hand itself moving much. */
  maxWristStep: number;
  /** The most the real orientation of the upper arm, forearm and hand turns in one frame, degrees: what the eye sees, unlike an Euler channel, which can swing without the limb moving. */
  maxTurn: [number, number, number];
  /** The same per frame (index f is the turn from frame f-1 to f), for finding where a pop is. */
  turns: [number, number, number][];
  /** What the move asks of the sword each frame: how far it turns (degrees) and how far the grip travels (world units), from the frame before. */
  targetStep: [number, number][];
  /** The largest speed of the blade's tip over the clip, in units a second, and the frame it happens on. */
  tipSpeed: { value: number; frame: number };
  /** Per frame, for finding what went wrong in one: reach used, miss, wrist (degrees), elbow bend and swivel. */
  trace: { upper: [number, number, number]; stretch: number; miss: number; wrist: [number, number, number]; elbow: number; swivel: number }[];
}

export interface BakedMove {
  clip: Clip;
  report: BakeReport;
  /** The blade at each frame 0..frames, in the fighter's frame: the grip end and the tip. */
  blade: { a: [number, number, number]; b: [number, number, number] }[];
}

const ARM_SLOTS = (rig: Rig, side: "R" | "L") => ({
  upper: rig.id(`upperArm${side}`) * CHANNELS,
  fore: rig.id(`forearm${side}`) * CHANNELS,
  hand: rig.id(`hand${side}`) * CHANNELS,
});

/**
 * Bakes a move clip. `rig` is a plain rig (no meshes needed) the baking poses to find where the shoulder is and to read the blade back from; it is left in
 * whatever pose the last frame had.
 */
export function bakeMoveClip(rig: Rig, spec: MoveClipSpec): BakedMove {
  const ik = new ArmIK(rig, "R");
  const slots = ARM_SLOTS(rig, "R");
  const duration = fr(spec.frames);

  // The body, keyed as a normal clip, so it can be read at any frame.
  const builder = new ClipBuilder(rig, spec.name);
  spec.body(builder);
  builder.length(duration);
  const body = builder.build();

  const path = new SwordPath(spec.sword);
  const shoulderJoint = rig.id("upperArmR");
  const shoulderAt = new Vector3();
  const target = newTarget();
  const pose = newPose(rig.count);
  const frames = spec.frames + 1;
  // Per frame: upper arm (x, y, z), elbow, wrist (x, y, z).
  const arm: number[][] = Array.from({ length: 7 }, () => new Array<number>(frames));

  // Pass 1: for each frame, how strained the arm would be at each swivel of the elbow. Pass 2: the cheapest smooth path through those, found for the whole
  // move at once (a frame-by-frame choice flips between two ways of holding the sword and the elbow jumps). Pass 3: pose the arm with the chosen swivels.
  const N = 72;
  const trace: BakeReport["trace"] = [];
  const report: BakeReport = { maxStretch: 0, maxMiss: 0, maxWrist: [0, 0, 0], maxStep: 0, maxWristStep: 0, maxTurn: [0, 0, 0], turns: [], targetStep: [], tipSpeed: { value: 0, frame: 0 }, trace };
  const costs: number[][] = [];
  const natural: number[] = [];
  const targets: { grip: Vector3; rot: Quaternion }[] = [];
  // First the targets and the lines the arm will run along (the body is keyed, so the shoulder's place at each frame is known); the swivel's reference is
  // chosen from those, then the strain at every swivel is worked out against it.
  const lines: Vector3[] = [];
  for (let f = 0; f < frames; f++) {
    pose.fill(0);
    body.sample(pose, fr(f));
    path.sample(f, target);
    rig.apply(pose);
    rig.nodes[shoulderJoint].getWorldPosition(shoulderAt);
    target.grip.add(shoulderAt);
    ik.prepare(pose, target);
    lines.push(ik.lineDirection(new Vector3()));
  }
  ik.chooseReference(lines);
  for (let f = 0; f < frames; f++) {
    pose.fill(0);
    body.sample(pose, fr(f));
    path.sample(f, target);
    // The grip is keyed as an offset from the shoulder, which the torso carries about; add where the shoulder is in this frame.
    rig.apply(pose);
    rig.nodes[shoulderJoint].getWorldPosition(shoulderAt);
    target.grip.add(shoulderAt);
    targets.push({ grip: target.grip.clone(), rot: target.rot.clone() });
    if (f > 0) {
      const last = targets[f - 1];
      report.targetStep[f] = [(last.rot.angleTo(target.rot) * 180) / Math.PI, last.grip.distanceTo(target.grip)];
    }
    ik.prepare(pose, target);
    costs.push(ik.costs(N));
    natural.push(ik.naturalSwivel());
  }
  const swivels = cheapestSwivels(costs, N, { first: natural[0] + 10 * DEG, last: natural[frames - 1] + 5 * DEG });
  for (let f = 0; f < frames; f++) {
    pose.fill(0);
    body.sample(pose, fr(f));
    ik.prepare(pose, targets[f]);
    const s = ik.solveWith(pose, swivels[f]);
    trace.push({ upper: s.upperArm.map((x) => Math.round(x)) as [number, number, number], stretch: +s.stretch.toFixed(2), miss: +s.miss.toFixed(3), wrist: s.wrist.map((x) => Math.round(x)) as [number, number, number], elbow: Math.round(s.elbow), swivel: Math.round(swivels[f] / DEG) });
    report.maxStretch = Math.max(report.maxStretch, s.stretch);
    report.maxMiss = Math.max(report.maxMiss, s.miss);
    for (let k = 0; k < 3; k++) report.maxWrist[k] = Math.max(report.maxWrist[k], Math.abs(s.wrist[k]));
    const o = [pose[slots.upper + RX], pose[slots.upper + RY], pose[slots.upper + RZ], pose[slots.fore + RX], pose[slots.hand + RX], pose[slots.hand + RY], pose[slots.hand + RZ]];
    for (let k = 0; k < 7; k++) arm[k][f] = o[k];
  }
  // Three angles can describe one rotation two ways (the same turn reached through a half-turn of each of the others). The solver gives whichever is
  // principal, which can flip between two neighbouring frames; pick, frame by frame, the description nearest the last one so the keys run smoothly,
  // then unwrap each angle so neighbours are never a full turn apart.
  const upperSigns = [0, 1, 2].map((c) => rig.signs[rig.id("upperArmR") * 3 + c]);
  const handSigns = [0, 1, 2].map((c) => rig.signs[rig.id("handR") * 3 + c]);
  const alternative = (v: number[], signs: number[], middle: "x" | "y"): number[] =>
    middle === "y"
      ? [v[0] + signs[0] * Math.PI, signs[1] * Math.PI - v[1], v[2] + signs[2] * Math.PI]
      : [signs[0] * Math.PI - v[0], v[1] + signs[1] * Math.PI, v[2] + signs[2] * Math.PI];
  const nearest = (value: number, to: number) => value + Math.round((to - value) / (Math.PI * 2)) * Math.PI * 2;
  const settle = (channels: number[][], signs: number[], middle: "x" | "y") => {
    for (let f = 1; f < frames; f++) {
      const prev = channels.map((c) => c[f - 1]);
      const here = channels.map((c) => c[f]);
      const alt = alternative(here, signs, middle);
      const fit = (v: number[]) => v.map((x, i) => nearest(x, prev[i]));
      const a1 = fit(here);
      const a2 = fit(alt);
      const d = (v: number[]) => v.reduce((sum, x, i) => sum + Math.abs(x - prev[i]), 0);
      const pick = d(a2) < d(a1) ? a2 : a1;
      channels.forEach((c, i) => (c[f] = pick[i]));
    }
  };
  settle([arm[0], arm[1], arm[2]], upperSigns, "y");
  settle([arm[4], arm[5], arm[6]], handSigns, "x");
  for (const channel of arm) {
    for (let f = 1; f < frames; f++) {
      const turns = Math.round((channel[f - 1] - channel[f]) / (Math.PI * 2));
      channel[f] += turns * Math.PI * 2;
      const step = Math.abs(channel[f] - channel[f - 1]) / DEG;
      if (channel === arm[4] || channel === arm[5] || channel === arm[6]) report.maxWristStep = Math.max(report.maxWristStep, step);
      else report.maxStep = Math.max(report.maxStep, step);
    }
  }

  const tracks: Track[] = [...body.tracks];
  const owned = new Set(tracks.map((t) => t.slot));
  const armSlots = [slots.upper + RX, slots.upper + RY, slots.upper + RZ, slots.fore + RX, slots.hand + RX, slots.hand + RY, slots.hand + RZ];
  armSlots.forEach((slot, k) => {
    if (owned.has(slot)) throw new Error(`Move ${spec.name}: the body keys must not touch the sword arm (${rig.names[(slot / CHANNELS) | 0]})`);
    tracks.push({ slot, keys: arm[k].map((v, f) => ({ t: fr(f), v, ease: "linear" as const })) });
  });

  const p = spec.phases;
  const phases: Phases = { anticipation: fr(p.anticipation), strike: fr(p.strike), impact: fr(p.impact), followThrough: fr(p.followThrough), recovery: fr(p.recovery) };
  const events = [...body.events, ...(spec.events ?? []).map((e) => ({ t: fr(e.f), name: e.name }))];
  const clip = new Clip(spec.name, duration, false, tracks, events, rig.count, phases);

  // Read the blade back from the finished clip, the way the game will see it.
  const blade: BakedMove["blade"] = [];
  const grip = new Vector3();
  const rot = new Quaternion();
  const dir = new Vector3();
  const tips: Vector3[] = [];
  const armJoints = [rig.id("upperArmR"), rig.id("forearmR"), rig.id("handR")];
  const lastQ = armJoints.map(() => new Quaternion());
  for (let f = 0; f < frames; f++) {
    pose.fill(0);
    clip.sample(pose, fr(f));
    rig.apply(pose);
    armJoints.forEach((j, k) => {
      const q = rig.nodes[j].quaternion;
      if (f > 0) {
        const turn = (lastQ[k].angleTo(q) * 180) / Math.PI;
        report.maxTurn[k] = Math.max(report.maxTurn[k], turn);
        (report.turns[f] ??= [0, 0, 0])[k] = turn;
      }
      lastQ[k].copy(q);
    });
    ik.swordFrame(grip, rot);
    dir.set(0, 1, 0).applyQuaternion(rot);
    const a = grip.clone().addScaledVector(dir, SWORD.bladeStart);
    const b = grip.clone().addScaledVector(dir, SWORD.tip);
    blade.push({ a: [a.x, a.y, a.z], b: [b.x, b.y, b.z] });
    tips.push(b);
    if (f > 0) {
      const speed = b.distanceTo(tips[f - 1]) * FPS;
      if (speed > report.tipSpeed.value) report.tipSpeed = { value: speed, frame: f };
    }
  }
  return { clip, report, blade };
}

/**
 * The swivel at each frame that costs least overall: the strain at each frame plus a price for moving the elbow between frames (a quarter turn in one frame
 * costs about as much as a badly strained wrist). A dynamic-programming pass over a ring of `n` swivels, then a light smoothing of the result.
 */
/** A turn of the elbow this big (radians) in one frame costs as much as one unit of strain. Smaller means a calmer elbow. */
const SWIVEL_EASE = Math.PI / 6;

export function cheapestSwivels(costs: readonly number[][], n: number, anchors: { first?: number; last?: number } = {}): number[] {
  const step = (Math.PI * 2) / n;
  const move = (a: number, b: number) => {
    let d = Math.abs(a - b);
    d = Math.min(d, n - d) * step;
    return (d / SWIVEL_EASE) ** 2;
  };
  const frames = costs.length;
  const total = costs.map((c) => c.slice());
  // The first and last frames are poses the fighter arrives from and returns to, so the elbow is held near where it rests there.
  const pull = (frame: number, at: number | undefined) => {
    if (at === undefined) return;
    for (let k = 0; k < n; k++) total[frame][k] += 4 * (Math.min(Math.abs(-Math.PI + k * step - at), Math.PI * 2 - Math.abs(-Math.PI + k * step - at)) / (Math.PI / 6)) ** 2;
  };
  pull(0, anchors.first);
  pull(frames - 1, anchors.last);
  const from: Int16Array[] = costs.map(() => new Int16Array(n));
  for (let f = 1; f < frames; f++) {
    for (let k = 0; k < n; k++) {
      let best = Infinity;
      let arg = 0;
      for (let j = 0; j < n; j++) {
        const c = total[f - 1][j] + move(j, k);
        if (c < best) {
          best = c;
          arg = j;
        }
      }
      total[f][k] += best;
      from[f][k] = arg;
    }
  }
  let k = 0;
  for (let i = 1; i < n; i++) if (total[frames - 1][i] < total[frames - 1][k]) k = i;
  const path = new Array<number>(frames);
  for (let f = frames - 1; f >= 0; f--) {
    path[f] = k;
    k = from[f][k];
  }
  // As angles, unwrapped so a path that crosses the seam is continuous, then smoothed.
  const angles = path.map((i) => -Math.PI + i * step);
  for (let f = 1; f < frames; f++) angles[f] += Math.round((angles[f - 1] - angles[f]) / (Math.PI * 2)) * Math.PI * 2;
  for (let pass = 0; pass < 2; pass++) {
    const copy = angles.slice();
    for (let f = 1; f < frames - 1; f++) angles[f] = (copy[f - 1] + 2 * copy[f] + copy[f + 1]) / 4;
  }
  return angles;
}
