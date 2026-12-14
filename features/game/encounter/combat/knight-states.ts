// The Knight's clips for everything that is not an attack: leaving the ground, falling, landing, dashing, being hit. Like the moves they are baked through the
// sword-arm solver, so the sword goes where it is designed to go in each (trailing behind in a dash, thrown out by a blow) and never snaps; unlike the moves
// they carry no frame data of their own, the simulation's tuning decides how long they last (their lengths come from it, see `stateFrames`).
import { Clip } from "../characters/clip";
import { arm, leg, merge } from "../characters/clip-kit";
import { humanoidSpec } from "../characters/humanoid";
import { bakeMoveClip, fr, type BakeReport, type MoveClipSpec } from "../characters/move-clip";
import { KNIGHT } from "../characters/proportions";
import { Rig } from "../characters/rig";
import type { SwordKey } from "../characters/sword-path";
import { bare, body } from "./knight-stance";
import { KNIGHT_TUNING } from "./tuning";

interface StateSpec {
  id: string;
  frames: number;
  sword: SwordKey[];
  keys: MoveClipSpec["body"];
  /** A clip that is held at its last frame rather than returning to a stance (the fall, the hurt of a launch). */
  hold?: boolean;
}

/** The guard the sword rests in (point low in front); a state's first and last sword key is usually this so it blends with idle. */
const GUARD: Omit<SwordKey, "f"> = { grip: [-0.11, -0.2, 0.3], yaw: 6, pitch: 22, roll: 0 };

// -------------------------------------------------------------------------------------------------------------------------------- rising

/** Off the ground: a crouch to gather, the push, then the knees drawn up as he rises. 24 frames, the last held while he is going up. */
const JUMP: StateSpec = {
  id: "jump",
  frames: 24,
  hold: true,
  sword: [
    { f: 0, ...GUARD },
    { f: 4, grip: [-0.16, -0.32, 0.18], yaw: 2, pitch: -20, roll: 0, ease: "smooth" },
    { f: 8, grip: [-0.22, -0.1, 0.1], yaw: -4, pitch: 30, roll: 10, ease: "out" },
    { f: 16, grip: [-0.24, 0.06, 0.18], yaw: -10, pitch: 52, roll: 16, ease: "smooth" },
    { f: 24, grip: [-0.22, 0.02, 0.2], yaw: -8, pitch: 46, roll: 14, ease: "smooth" },
  ],
  keys(b) {
    b.key(fr(0), body({ hips: { py: -0.014, y: 3 }, spine: { x: 4, y: -2 }, head: { x: 5 } }), "smooth")
      .key(fr(4), bare({ hips: { py: -0.1, pz: -0.03 }, spine: { x: 14 }, chest: { x: 4 }, head: { x: -6 }, ...merge(leg("L", 52, -88, 3), leg("R", 46, -80, 4, 4), arm("L", -18, 18, 62, 0)) }, 22, 6), "smooth")
      .key(fr(8), bare({ hips: { py: 0.045 }, spine: { x: -6 }, chest: { x: -4 }, head: { x: 6 }, ...merge(leg("L", -6, -8, 3, 30), leg("R", -10, -6, 4, 34), arm("L", 62, 20, 34, 0)) }, 6, -6), "out")
      .key(fr(15), bare({ hips: { py: 0.03 }, spine: { x: 4 }, chest: { x: 2 }, head: { x: 2 }, ...merge(leg("L", 40, -76, 4, 18), leg("R", 30, -64, 4, 20), arm("L", 38, 22, 50, 0)) }, 12, 8), "smooth")
      .key(fr(24), bare({ hips: { py: 0.02 }, spine: { x: 6 }, chest: { x: 2 }, head: { x: 2 }, ...merge(leg("L", 34, -66, 4, 16), leg("R", 26, -58, 4, 18), arm("L", 30, 22, 52, 0)) }, 14, 6), "smooth");
  },
};

/** Coming down: the clip eases into a falling pose (legs hanging and braced, arms out, tail up) and holds it. */
const FALL: StateSpec = {
  id: "fall",
  frames: 20,
  hold: true,
  sword: [
    { f: 0, grip: [-0.22, 0.02, 0.2], yaw: -8, pitch: 46, roll: 14 },
    { f: 10, grip: [-0.26, 0.1, 0.22], yaw: -12, pitch: 60, roll: 18, ease: "smooth" },
    { f: 20, grip: [-0.28, 0.14, 0.2], yaw: -14, pitch: 66, roll: 20, ease: "smooth" },
  ],
  keys(b) {
    b.key(fr(0), bare({ hips: { py: 0.02 }, spine: { x: 6 }, chest: { x: 2 }, head: { x: 2 }, ...merge(leg("L", 34, -66, 4, 16), leg("R", 26, -58, 4, 18), arm("L", 30, 22, 52, 0)) }, 14, 6), "smooth")
      .key(fr(20), bare({ hips: { py: 0.0 }, spine: { x: 2 }, chest: { x: -2 }, head: { x: -4 }, ...merge(leg("L", 16, -30, 6, 10), leg("R", 8, -22, 6, 12), arm("L", 16, 34, 26, 0)) }, 24, 10), "smooth");
  },
};

// --------------------------------------------------------------------------------------------------------------------------------- landing

/** Feet meet the floor: the knees take it, the body drops and rises again into the stance. */
const LAND: StateSpec = {
  id: "land",
  frames: 12,
  sword: [
    { f: 0, grip: [-0.28, 0.14, 0.2], yaw: -14, pitch: 66, roll: 20 },
    { f: 4, grip: [-0.14, -0.3, 0.26], yaw: 0, pitch: 4, roll: 0, ease: "out" },
    { f: 12, ...GUARD, ease: "smooth" },
  ],
  keys(b) {
    b.key(fr(0), bare({ hips: { py: 0.0 }, spine: { x: 2 }, head: { x: -2 }, ...merge(leg("L", 16, -30, 6, 10), leg("R", 8, -22, 6, 12), arm("L", 16, 34, 26, 0)) }, 24, 10), "smooth")
      .key(fr(4), body({ hips: { py: -0.1, pz: 0.02 }, spine: { x: 16 }, chest: { x: 6 }, head: { x: -8 }, ...merge(leg("L", 50, -84, 4), leg("R", 44, -78, 4, 4), arm("L", 24, 26, 48, 0)) }, 8, 0), "out")
      .key(fr(12), body({ hips: { py: -0.014, y: 3 }, spine: { x: 4, y: -2 }, head: { x: 5 } }), "smooth");
  },
};

// ---------------------------------------------------------------------------------------------------------------------------------- dashing

const DASH_BURST = KNIGHT_TUNING.dashFrames;

/** A dash: a flat lean into it with the sword carried back behind him, then a skid up out of it. Burst then settle, as the tuning counts them. */
const DASH: StateSpec = {
  id: "dash",
  frames: KNIGHT_TUNING.dashFrames + KNIGHT_TUNING.dashRecovery,
  sword: [
    { f: 0, ...GUARD },
    { f: 4, grip: [-0.12, -0.16, 0.0], yaw: 0, pitch: -70, roll: 0, ease: "out" },
    { f: DASH_BURST, grip: [-0.14, -0.14, -0.06], yaw: -4, pitch: -78, roll: 6, ease: "smooth" },
    { f: DASH_BURST + 8, ...GUARD, ease: "smooth" },
  ],
  keys(b) {
    b.key(fr(0), body({ hips: { py: -0.014, y: 3 }, spine: { x: 4, y: -2 }, head: { x: 5 } }), "smooth")
      .key(fr(2), body({ hips: { py: -0.06, pz: 0.06, y: 6 }, spine: { x: 26, y: -6 }, chest: { x: 8 }, neck: { x: -10 }, head: { x: -16 }, ...merge(leg("L", 54, -40, 3), leg("R", -36, -22, 4, 28), arm("L", -34, 16, 40, 0)) }, 36, 10), "out")
      .key(fr(DASH_BURST), body({ hips: { py: -0.05, pz: 0.08, y: 2 }, spine: { x: 22, y: -3 }, chest: { x: 8 }, neck: { x: -8 }, head: { x: -12 }, ...merge(leg("L", -30, -28, 3, 22), leg("R", 48, -34, 4), arm("L", 30, 18, 44, 0)) }, 28, -8), "smooth")
      .key(fr(DASH_BURST + 8), body({ hips: { py: -0.014, y: 3 }, spine: { x: 4, y: -2 }, head: { x: 5 } }), "smooth");
  },
};

// ------------------------------------------------------------------------------------------------------------------------------------ hurt

/** Struck from in front: the head snaps back, the chest caves, the sword arm is flung out, and he rocks back onto his heels and recovers. */
const HURT: StateSpec = {
  id: "hurt",
  frames: 30,
  sword: [
    { f: 0, ...GUARD },
    { f: 3, grip: [-0.34, -0.06, 0.1], yaw: -34, pitch: 70, roll: 30, ease: "out" },
    { f: 10, grip: [-0.3, -0.1, 0.16], yaw: -24, pitch: 54, roll: 22, ease: "smooth" },
    { f: 30, ...GUARD, ease: "smooth" },
  ],
  keys(b) {
    b.key(fr(0), body({ hips: { py: -0.014, y: 3 }, spine: { x: 4, y: -2 }, head: { x: 5 } }), "smooth")
      .key(fr(3), body({ hips: { py: 0.01, pz: -0.08, y: -8 }, spine: { x: -14, y: 8 }, chest: { x: -12, y: 10 }, neck: { x: 10 }, head: { x: 20, y: -8 }, ...merge(leg("L", 16, -22, 4), leg("R", -18, -10, 5, 14), arm("L", -30, 34, 30, 0)) }, 4, -18), "out")
      .key(fr(10), body({ hips: { py: -0.03, pz: -0.05, y: -4 }, spine: { x: -6, y: 4 }, chest: { x: -4, y: 4 }, neck: { x: 6 }, head: { x: 10, y: -4 }, ...merge(leg("L", 22, -30, 4), leg("R", -12, -14, 5, 10), arm("L", -14, 24, 34, 0)) }, 10, -8), "smooth")
      .key(fr(30), body({ hips: { py: -0.014, y: 3 }, spine: { x: 4, y: -2 }, head: { x: 5 } }), "smooth");
  },
};

const SPECS: StateSpec[] = [JUMP, FALL, LAND, DASH, HURT];

export interface KnightStates {
  clips: Record<string, Clip>;
  reports: Record<string, BakeReport>;
  /** Which of them hold their last frame. */
  holds: ReadonlySet<string>;
}

let cached: KnightStates | null = null;

/** Bakes every state clip (once; the result is shared). */
export function buildKnightStates(): KnightStates {
  if (cached) return cached;
  const rig = new Rig(humanoidSpec(KNIGHT));
  const clips: Record<string, Clip> = {};
  const reports: Record<string, BakeReport> = {};
  const holds = new Set<string>();
  for (const spec of SPECS) {
    const baked = bakeMoveClip(rig, {
      name: spec.id,
      frames: spec.frames,
      sword: spec.sword,
      body: spec.keys,
      phases: { anticipation: 0, strike: Math.floor(spec.frames * 0.2), impact: Math.floor(spec.frames * 0.3), followThrough: Math.floor(spec.frames * 0.6), recovery: Math.floor(spec.frames * 0.8) },
    });
    clips[spec.id] = baked.clip;
    reports[spec.id] = baked.report;
    if (spec.hold) holds.add(spec.id);
  }
  cached = { clips, reports, holds };
  return cached;
}
