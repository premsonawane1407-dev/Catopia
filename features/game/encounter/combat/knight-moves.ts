// The Forgotten Knight's move set. Each move is two things kept together here so they cannot drift apart: the frame data the simulation runs on (how long it
// winds up, how long it can hurt, how long it takes to recover, what it carries him through, when the next move may begin) and the animation that shows it,
// whose length and beats are built from the same numbers. The blade's path through each move is designed as sword keys; the hit volumes are read back from
// the baked animation, so what hurts is what is drawn.
import { Clip } from "../characters/clip";
import { arm, leg, merge } from "../characters/clip-kit";
import { humanoidSpec } from "../characters/humanoid";
import { bakeMoveClip, fr, type BakeReport, type MoveClipSpec } from "../characters/move-clip";
import { KNIGHT } from "../characters/proportions";
import { Rig } from "../characters/rig";
import type { SwordKey } from "../characters/sword-path";
import type { Button } from "./input";
import { body } from "./knight-stance";
import type { MoveContext, MoveSet } from "./knight-sim";
import type { Cancel, HitProps, HitSegment, MoveDef, Motion } from "./types";


export interface MoveSpec {
  id: string;
  startup: number;
  active: number;
  recovery: number;
  hit: HitProps;
  ground: boolean;
  air: boolean;
  motion?: Motion[];
  cancels?: Cancel[];
  gravityScale?: number;
  stopFall?: boolean;
  charge?: MoveDef["charge"];
  events?: { frame: number; name: string }[];
  cost?: number;
  /** The animation: the sword's path and the body's keys (times in frames; the keys are given to the builder in seconds). */
  sword: SwordKey[];
  keys: (b: import("../characters/clip").ClipBuilder) => void;
  /** The beats of the animation, in frames. Defaults follow the frame data. */
  beats?: Partial<MoveClipSpec["phases"]>;
}

const total = (m: MoveSpec) => m.startup + m.active + m.recovery;

const H = (damage: number, kind: HitProps["kind"], push: number, lift: number, stun: number, hitstop: number, shake: number, gain: number): HitProps => ({ damage, kind, push, lift, stun, hitstop, shake, gain });

// -------------------------------------------------------------------------------------------------------------------------------- the light chain

const LIGHT1: MoveSpec = {
  id: "light1",
  startup: 6,
  active: 4,
  recovery: 14,
  hit: H(8, "light", 2.6, 0, 16, 4, 0.15, 4),
  ground: true,
  air: false,
  motion: [{ from: 2, to: 9, forward: 0.9, curve: "out", adapt: 1.6 }],
  cancels: [
    { from: 12, to: 24, button: "light" },
    { from: 9, to: 24, button: "dash", into: "dash" },
    { from: 8, to: 24, button: "jump", into: "jump" },
  ],
  events: [{ frame: 5, name: "swing" }],
  // high on the right shoulder, down across the body to low on the left
  sword: [
    { f: 0, grip: [-0.11, -0.39, 0.14], yaw: 0, pitch: -75, roll: 0 },
    // up and out to the right in an arc, not straight through the shoulder
    { f: 2, grip: [-0.27, -0.02, 0.3], yaw: -14, pitch: 22, roll: -10, ease: "smooth" },
    { f: 5, grip: [-0.2, 0.4, 0.04], yaw: -8, pitch: 110, roll: -25, ease: "smooth" },
    { f: 6, grip: [-0.14, 0.36, 0.1], yaw: -6, pitch: 96, roll: 5, ease: "smooth" },
    { f: 8, grip: [0.14, 0.06, 0.4], yaw: 18, pitch: 30, roll: 55, ease: "smooth" },
    { f: 10, grip: [0.28, -0.24, 0.3], yaw: 42, pitch: -22, roll: 70, ease: "out" },
    { f: 14, grip: [0.3, -0.28, 0.22], yaw: 55, pitch: -34, roll: 75, ease: "out" },
    { f: 24, grip: [-0.11, -0.2, 0.3], yaw: 6, pitch: 22, roll: 0, ease: "smooth" },
  ],
  keys(b) {
    b.key(fr(0), body({ hips: { py: -0.014, y: 3 }, spine: { x: 4, y: -2 }, chest: { x: 1.5 }, head: { x: 5, y: 4 } }), "smooth")
      .key(fr(5), body({ hips: { y: -14, py: -0.03, pz: -0.03 }, spine: { x: 2, y: -12 }, chest: { x: -4, y: -18 }, neck: { x: 2 }, head: { y: 12 }, ...merge(leg("L", 10, -14, 4), leg("R", -10, -20, 5, 10), arm("L", 24, 14, 60, 0)) }, 22, 12), "out")
      .key(fr(6), body({ hips: { y: -2, py: -0.05, pz: 0.05 }, spine: { x: 6, y: -6 }, chest: { x: 8, y: -6 }, head: { x: 6, y: 6 }, ...merge(leg("L", 32, -24, 4), leg("R", -20, -14, 5, 16), arm("L", 30, 16, 66, 0)) }, 16, 6), "smooth")
      .key(fr(10), body({ hips: { y: 24, py: -0.08, pz: 0.12 }, spine: { x: 12, y: 16 }, chest: { x: 10, y: 26 }, head: { x: 8, y: -14 }, ...merge(leg("L", 42, -34, 4), leg("R", -26, -10, 6, 22), arm("L", -34, 22, 20, 0)) }, 8, -22), "smooth")
      .key(fr(14), body({ hips: { y: 28, py: -0.09, pz: 0.12 }, spine: { x: 12, y: 18 }, chest: { x: 8, y: 28 }, head: { x: 6, y: -16 }, ...merge(leg("L", 42, -34, 4), leg("R", -26, -10, 6, 22), arm("L", -30, 24, 24, 0)) }, 6, -20), "out")
      .key(fr(24), body({ hips: { py: -0.01, y: 6 }, spine: { x: 4, y: 2 }, chest: { x: 2, y: 4 }, head: { x: 4, y: -2 }, ...merge(leg("L", 14, -16, 3), leg("R", -12, -12, 4, 6)) }, 14, -4), "smooth");
  },
};

const LIGHT2: MoveSpec = {
  id: "light2",
  startup: 6,
  active: 4,
  recovery: 16,
  hit: H(9, "light", 2.8, 0, 17, 4, 0.17, 4),
  ground: true,
  air: false,
  motion: [{ from: 2, to: 9, forward: 0.7, curve: "out", adapt: 1.5 }],
  cancels: [
    { from: 13, to: 26, button: "light" },
    { from: 9, to: 26, button: "dash", into: "dash" },
    { from: 8, to: 26, button: "jump", into: "jump" },
  ],
  events: [{ frame: 5, name: "swing" }],
  // from low on the left, back up across the body to high on the right (the reverse of the first cut)
  sword: [
    { f: 0, grip: [0.3, -0.28, 0.22], yaw: 55, pitch: -34, roll: 75 },
    { f: 3, grip: [0.34, -0.32, 0.14], yaw: 62, pitch: -42, roll: 82, ease: "out" },
    { f: 6, grip: [0.26, -0.26, 0.24], yaw: 48, pitch: -30, roll: 80, ease: "smooth" },
    { f: 8, grip: [0.02, -0.02, 0.42], yaw: 4, pitch: 8, roll: 70, ease: "smooth" },
    { f: 10, grip: [-0.22, 0.12, 0.34], yaw: -34, pitch: 42, roll: 55, ease: "out" },
    { f: 14, grip: [-0.26, 0.18, 0.26], yaw: -42, pitch: 52, roll: 50, ease: "out" },
    { f: 26, grip: [-0.11, -0.2, 0.3], yaw: 6, pitch: 22, roll: 0, ease: "smooth" },
  ],
  keys(b) {
    b.key(fr(0), body({ hips: { y: 28, py: -0.09, pz: 0.1 }, spine: { x: 12, y: 18 }, chest: { x: 8, y: 28 }, head: { x: 6, y: -16 }, ...merge(leg("L", 42, -34, 4), leg("R", -26, -10, 6, 22), arm("L", -30, 24, 24, 0)) }, 6, -20), "smooth")
      .key(fr(3), body({ hips: { y: 34, py: -0.07, pz: 0.04 }, spine: { x: 8, y: 20 }, chest: { x: 4, y: 30 }, head: { x: 4, y: -18 }, ...merge(leg("L", 30, -28, 4), leg("R", -18, -14, 6, 14), arm("L", -36, 26, 30, 0)) }, 10, -24), "out")
      .key(fr(6), body({ hips: { y: 24, py: -0.06, pz: 0.08 }, spine: { x: 8, y: 12 }, chest: { x: 6, y: 18 }, head: { x: 4, y: -10 }, ...merge(leg("L", 34, -30, 4), leg("R", -22, -12, 6, 18), arm("L", -20, 22, 30, 0)) }, 10, -14), "smooth")
      .key(fr(10), body({ hips: { y: -20, py: -0.08, pz: 0.14 }, spine: { x: 8, y: -14 }, chest: { x: 6, y: -24 }, head: { x: 4, y: 12 }, ...merge(leg("R", 40, -30, 4), leg("L", -26, -12, 6, 22), arm("L", 30, 18, 62, 0)) }, 16, 18), "smooth")
      .key(fr(14), body({ hips: { y: -24, py: -0.08, pz: 0.14 }, spine: { x: 8, y: -16 }, chest: { x: 6, y: -26 }, head: { x: 4, y: 14 }, ...merge(leg("R", 40, -30, 4), leg("L", -26, -12, 6, 22), arm("L", 30, 18, 62, 0)) }, 16, 18), "out")
      .key(fr(26), body({ hips: { py: -0.01, y: -4 }, spine: { x: 4, y: -2 }, chest: { x: 2, y: -4 }, head: { x: 4, y: 2 }, ...merge(leg("R", 14, -16, 3), leg("L", -12, -12, 4, 6)) }, 14, 4), "smooth");
  },
};

const LIGHT3: MoveSpec = {
  id: "light3",
  startup: 9,
  active: 6,
  recovery: 22,
  hit: H(14, "heavy", 6.5, 0, 26, 8, 0.4, 6),
  ground: true,
  air: false,
  motion: [{ from: 3, to: 14, forward: 1.1, curve: "out", adapt: 1.5 }],
  cancels: [
    { from: 24, to: 37, button: "light" },
    { from: 15, to: 37, button: "dash", into: "dash" },
    { from: 12, to: 37, button: "jump", into: "jump" },
  ],
  events: [{ frame: 8, name: "swing" }],
  // a wide sweep right across the front, the whole body turning with it
  sword: [
    { f: 0, grip: [-0.26, 0.18, 0.26], yaw: -42, pitch: 52, roll: 50 },
    { f: 6, grip: [-0.34, -0.02, 0.0], yaw: -82, pitch: 8, roll: -88, ease: "smooth" },
    { f: 9, grip: [-0.34, -0.02, 0.1], yaw: -76, pitch: 6, roll: -90, ease: "smooth" },
    { f: 12, grip: [0.0, -0.05, 0.44], yaw: 0, pitch: 2, roll: -90, ease: "smooth" },
    { f: 15, grip: [0.3, -0.06, 0.3], yaw: 78, pitch: -2, roll: -90, ease: "out" },
    { f: 20, grip: [0.34, -0.08, 0.16], yaw: 108, pitch: -6, roll: -90, ease: "out" },
    { f: 37, grip: [-0.11, -0.2, 0.3], yaw: 6, pitch: 22, roll: 0, ease: "smooth" },
  ],
  keys(b) {
    b.key(fr(0), body({ hips: { y: -24, py: -0.08 }, spine: { x: 8, y: -16 }, chest: { x: 6, y: -26 }, head: { x: 4, y: 14 }, ...merge(leg("R", 40, -30, 4), leg("L", -26, -12, 6, 22), arm("L", 30, 18, 62, 0)) }, 16, 18), "smooth")
      .key(fr(6), body({ hips: { y: -40, py: -0.1, pz: -0.05 }, spine: { x: 4, y: -22 }, chest: { x: 2, y: -34 }, head: { x: 2, y: 22 }, ...merge(leg("R", 26, -34, 6), leg("L", -14, -26, 6, 14), arm("L", 40, 20, 70, 0)) }, 24, 24), "out")
      .key(fr(9), body({ hips: { y: -42, py: -0.11, pz: -0.03 }, spine: { x: 6, y: -24 }, chest: { x: 2, y: -36 }, head: { x: 2, y: 24 }, ...merge(leg("R", 26, -34, 6), leg("L", -14, -26, 6, 14), arm("L", 40, 20, 70, 0)) }, 24, 24), "smooth")
      .key(fr(15), body({ hips: { y: 44, py: -0.1, pz: 0.16 }, spine: { x: 10, y: 24 }, chest: { x: 8, y: 40 }, head: { x: 6, y: -26 }, ...merge(leg("L", 40, -30, 6), leg("R", -28, -10, 8, 26), arm("L", -42, 28, 14, 0)) }, 4, -30), "smooth")
      .key(fr(20), body({ hips: { y: 52, py: -0.1, pz: 0.16 }, spine: { x: 10, y: 28 }, chest: { x: 8, y: 46 }, head: { x: 6, y: -30 }, ...merge(leg("L", 40, -30, 6), leg("R", -28, -10, 8, 26), arm("L", -40, 30, 16, 0)) }, 2, -32), "out")
      .key(fr(37), body({ hips: { py: -0.01, y: 4 }, spine: { x: 4, y: 2 }, chest: { x: 2, y: 4 }, head: { x: 4, y: -2 }, ...merge(leg("L", 14, -16, 3), leg("R", -12, -12, 4, 6)) }, 14, -4), "smooth");
  },
};

export const SPECS: MoveSpec[] = [LIGHT1, LIGHT2, LIGHT3];

// ------------------------------------------------------------------------------------------------------------------------------------- building

export interface KnightMoves {
  moves: Record<string, MoveDef>;
  clips: Record<string, Clip>;
  reports: Record<string, BakeReport>;
  set: MoveSet;
}

/** The radius of the hurt volume around the blade, a little generous: a sword that visibly passes through someone should hit them. */
export const BLADE_RADIUS = 0.1;

let cached: KnightMoves | null = null;

/** Bakes every move (once; the result is shared). Takes a few milliseconds a move. */
export function buildKnightMoves(): KnightMoves {
  if (cached) return cached;
  const rig = new Rig(humanoidSpec(KNIGHT));
  const moves: Record<string, MoveDef> = {};
  const clips: Record<string, Clip> = {};
  const reports: Record<string, BakeReport> = {};
  for (const spec of SPECS) {
    const frames = total(spec);
    const baked = bakeMoveClip(rig, {
      name: spec.id,
      frames,
      sword: spec.sword,
      body: spec.keys,
      phases: {
        anticipation: 0,
        strike: Math.max(0, spec.startup - 4),
        impact: spec.startup + 1,
        followThrough: spec.startup + spec.active,
        recovery: spec.startup + spec.active + 2,
        ...spec.beats,
      },
      events: spec.events?.map((e) => ({ f: e.frame, name: e.name })),
    });
    clips[spec.id] = baked.clip;
    reports[spec.id] = baked.report;
    const segments: (HitSegment[] | null)[] = baked.blade.map((s) => [{ a: { x: s.a[0], y: s.a[1], z: s.a[2] }, b: { x: s.b[0], y: s.b[1], z: s.b[2] }, r: BLADE_RADIUS }]);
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
  cached = { moves, clips, reports, set: makeMoveSet(moves) };
  return cached;
}

/** Which move a button starts, from what he is doing: the chain follows from the move he is in, and starts over from anything else. */
export function makeMoveSet(moves: Record<string, MoveDef>): MoveSet {
  return {
    choose(button: Button, ctx: MoveContext): MoveDef | null {
      if (button === "light") {
        if (!ctx.grounded) return null;
        const prev = ctx.prev?.id;
        if (prev === "light1") return moves.light2;
        if (prev === "light2") return moves.light3;
        return moves.light1;
      }
      return null;
    },
  };
}
