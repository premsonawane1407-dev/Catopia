// The flat Knight's animation library. Every clip is keyed in degrees on the side-on rig (see knight-rig.ts: positive z swings a downward limb forward, leans a
// standing spine back, and drops a rearward tail), and the sword arm is always solved from the sword's path (sprite-clip.ts), never keyed by hand. The three
// attacks take their frame data from the same table the 3D Knight uses (combat/knight-moves.ts), so the simulation does not know which one it is driving.
import type { Clip, ClipBuilder, KeyPose } from "../characters/clip";
import { merge } from "../characters/clip-kit";
import type { Rig } from "../characters/rig";
import { SPECS } from "../combat/knight-moves";
import { KNIGHT_TUNING } from "../combat/tuning";
import { bakeSpriteClip, fr, type BakeOptions, type SpriteBake, type SpriteClipSpec, type SwordKey2 } from "./sprite-clip";

// ------------------------------------------------------------------------------------------------------------------------------------ pose helpers

const COS = (d: number) => Math.cos((d * Math.PI) / 180);

/** One leg: thigh swing and knee bend (negative bends the knee), with the foot kept flat to the floor unless `toe` lifts the heel. */
const leg = (side: "N" | "F", thigh: number, shin: number, toe = 0): KeyPose => ({
  [`thigh${side}`]: { z: thigh },
  [`shin${side}`]: { z: shin },
  [`foot${side}`]: { z: -(thigh + shin) + toe },
});

/** How high the hips must be for the lower of two legs to stand on the floor (a deeper bend lowers them), as the offset from their standing height. */
const ground = (a: [number, number], b: [number, number]): number => {
  const extent = (t: number, s: number) => P.thigh * COS(t) + P.shin * COS(t + s);
  return Math.max(extent(...a), extent(...b)) - (P.thigh + P.shin);
};

/** The far arm: shoulder swing and elbow bend. */
const armF = (upper: number, fore: number): KeyPose => ({ upperF: { z: upper }, foreF: { z: fore } });

/** The tail, curled by `a` degrees (negative lifts it): each joint turns a little less than the one before. */
const tail = (a: number): KeyPose => ({ tail1: { z: a - 8 }, tail2: { z: a * 0.8 - 6 }, tail3: { z: a * 0.6 - 4 }, tail4: { z: a * 0.5 - 2 }, tail5: { z: a * 0.4 } });

/** The torso: how far each joint leans back (positive) or forward (negative). */
const torso = (hips: number, chest: number, neck: number, head: number): KeyPose => ({ hips: { z: hips }, chest: { z: chest }, neck: { z: neck }, head: { z: head } });

/** A lean of `f` degrees forward spread down the spine, with the head held up against it. */
const lean = (f: number): KeyPose => torso(-f * 0.3, -f * 0.5, f * 0.05, f * 0.15);

/** A body key: legs on the floor, the torso, the far arm, the tail. The hips' height follows the legs. */
function pose(n: [number, number, number?], f: [number, number, number?], p: { lean?: number; torso?: KeyPose; arm?: [number, number]; tail?: number; drop?: number; px?: number } = {}): KeyPose {
  return merge(
    leg("N", n[0], n[1], n[2] ?? 0),
    leg("F", f[0], f[1], f[2] ?? 0),
    p.torso ?? lean(p.lean ?? 0),
    armF(...(p.arm ?? [6, 24])),
    tail(p.tail ?? -4),
    { hips: { py: ground([n[0], n[1]], [f[0], f[1]]) + (p.drop ?? 0), px: p.px ?? 0 } },
  );
}

const key = (b: ClipBuilder, f: number, p: KeyPose, ease: Parameters<ClipBuilder["key"]>[2] = "smooth") => b.key(fr(f), p, ease);

/** What differs between skeletons the same clips are baked on: the bones of the leg (for keeping the feet on the floor), where the sword rests, and a shift for every grip key. */
export interface KnightProfile {
  thigh: number;
  shin: number;
  /** Where the hand and blade are when he stands at ease (relative to the designed shoulder). */
  guard: { grip: [number, number]; angle: number };
  gripShift: [number, number];
  gripScale: [number, number];
}
export const PROCEDURAL_PROFILE: KnightProfile = { thigh: 0.4, shin: 0.4, guard: { grip: [0.2, -0.3], angle: -62 }, gripShift: [0, 0], gripScale: [1, 1] };
/** The profile in force while a library is being baked (the builders are synchronous). */
let P: KnightProfile = PROCEDURAL_PROFILE;
/** The resting guard, read when a clip is built. */
const guard = (): Pick<SwordKey2, "grip" | "angle"> => ({ grip: P.guard.grip, angle: P.guard.angle });

// ----------------------------------------------------------------------------------------------------------------------------------------- loops

function idle(): SpriteClipSpec {
  return {
    name: "idle",
    frames: 192,
    loop: true,
    sword: [
      { f: 0, ...guard() },
      { f: 96, grip: [guard().grip[0] + 0.01, guard().grip[1] + 0.015], angle: guard().angle + 3, ease: "smooth" },
      { f: 192, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, pose([8, -12], [-6, -7], { torso: torso(1, 3, -2, 1), arm: [8, 22], tail: -2 }));
      key(b, 96, pose([7, -10], [-6, -8], { torso: torso(-1, 1, 1, -1), arm: [6, 26], tail: 6, drop: -0.006 }));
    },
  };
}

interface Gait {
  frames: number;
  swing: number;
  lift: number;
  knee: number;
  leanDeg: number;
  arm: number;
  /** The sword rides over the shoulder (run) or hangs low (walk). */
  carry: "shoulder" | "low";
  tail: number;
}

/** A gait from four key poses of one stride for the near leg, the mirror for the other, and the arms and torso following as cosines. */
function gait(name: string, g: Gait): SpriteClipSpec {
  const half = g.frames / 2;
  const legs = (i: number): { n: [number, number, number]; f: [number, number, number] } => {
    const q = i % 4;
    const set =
      q === 0
        ? { n: [g.swing, -g.lift * 0.3, 0], f: [-g.swing * 0.8, -g.knee * 0.4, 22] }
        : q === 1
          ? { n: [g.swing * 0.2, -g.lift, 0], f: [-g.swing * 0.3, -g.knee * 0.85, 38] }
          : q === 2
            ? { n: [-g.swing * 0.3, -g.lift * 0.25, 6], f: [g.swing * 0.55, -g.knee, 40] }
            : { n: [-g.swing * 0.85, -g.knee * 0.35, 24], f: [g.swing * 0.95, -g.knee * 0.55, 0] };
    return i < 4 ? (set as never) : ({ n: set.f, f: set.n } as never);
  };
  const sword: SwordKey2[] = [];
  for (let i = 0; i < 8; i++) {
    const c = Math.cos((i / 8) * Math.PI * 2);
    const at = Math.round((i / 8) * g.frames);
    sword.push(g.carry === "shoulder" ? { f: at, grip: [0.08, 0.06 + 0.022 * c], angle: 124 + 6 * c } : { f: at, grip: [0.2 + 0.03 * c, -0.3], angle: -64 + 3 * c });
  }
  sword.push({ ...sword[0], f: g.frames });
  return {
    name,
    frames: g.frames,
    loop: true,
    sword,
    events: [
      { f: 0, name: "footstepL" },
      { f: half, name: "footstepR" },
    ],
    body(b) {
      for (let i = 0; i < 8; i++) {
        const c = Math.cos((i / 8) * Math.PI * 2);
        const l = legs(i);
        key(b, Math.round((i / 8) * g.frames), pose(l.n, l.f, { lean: g.leanDeg, arm: [g.arm * c, 46 + 10 * c], tail: g.tail + 6 * c, torso: merge(lean(g.leanDeg), { chest: { z: -g.leanDeg * 0.5 - c * 2 } }) }));
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------- the air states

function jump(): SpriteClipSpec {
  return {
    name: "jump",
    frames: 24,
    sword: [
      { f: 0, ...guard() },
      { f: 4, grip: [0.1, -0.18], angle: -28, ease: "smooth" },
      { f: 8, grip: [0.14, 0.0], angle: 40, ease: "out" },
      { f: 16, grip: [0.1, 0.16], angle: 80, ease: "smooth" },
      { f: 24, grip: [0.1, 0.12], angle: 76, ease: "smooth" },
    ],
    body(b) {
      key(b, 0, pose([8, -12], [-6, -7], { torso: torso(1, 3, -2, 1) }));
      key(b, 4, pose([56, -104], [50, -96], { lean: 14, arm: [-24, 40], tail: 12 }));
      key(b, 8, pose([-4, -6, 38], [-12, -4, 40], { lean: -6, arm: [70, 30], tail: -18 }), "out");
      key(b, 15, pose([44, -86, 16], [30, -70, 18], { lean: 8, arm: [44, 52], tail: -6, drop: 0.2 }));
      key(b, 24, pose([36, -72, 12], [24, -60, 14], { lean: 6, arm: [34, 54], tail: -2, drop: 0.18 }));
    },
  };
}

function fall(): SpriteClipSpec {
  return {
    name: "fall",
    frames: 20,
    sword: [
      { f: 0, grip: [0.1, 0.12], angle: 76 },
      { f: 10, grip: [0.12, 0.2], angle: 96, ease: "smooth" },
      { f: 20, grip: [0.1, 0.24], angle: 104, ease: "smooth" },
    ],
    body(b) {
      key(b, 0, pose([36, -72, 12], [24, -60, 14], { lean: 6, arm: [34, 54], tail: -2, drop: 0.18 }));
      key(b, 20, pose([16, -30, 10], [8, -22, 12], { lean: 2, arm: [60, 26], tail: -22, drop: 0.1 }));
    },
  };
}

function land(): SpriteClipSpec {
  return {
    name: "land",
    frames: 12,
    sword: [
      { f: 0, grip: [0.1, 0.24], angle: 104 },
      { f: 5, grip: [0.16, -0.3], angle: -40, ease: "smooth" },
      { f: 12, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, pose([16, -30, 10], [8, -22, 12], { lean: 2, arm: [60, 26], tail: -22, drop: 0.1 }));
      key(b, 4, pose([54, -98], [46, -92, 4], { lean: 18, arm: [30, 50], tail: 10 }), "out");
      key(b, 12, pose([8, -12], [-6, -7], { torso: torso(1, 3, -2, 1) }));
    },
  };
}

// --------------------------------------------------------------------------------------------------------------------------------- dash and hurt

function dash(): SpriteClipSpec {
  const burst = KNIGHT_TUNING.dashFrames;
  return {
    name: "dash",
    frames: burst + KNIGHT_TUNING.dashRecovery,
    sword: [
      { f: 0, ...guard() },
      { f: 5, grip: [-0.1, -0.16], angle: 168, ease: "smooth" },
      { f: burst, grip: [-0.14, -0.2], angle: 172, ease: "smooth" },
      { f: burst + 8, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, pose([8, -12], [-6, -7], { torso: torso(1, 3, -2, 1) }));
      key(b, 2, pose([56, -44, 0], [-38, -20, 30], { lean: 38, arm: [-40, 36], tail: -26 }), "out");
      key(b, burst, pose([-34, -26, 24], [50, -38], { lean: 34, arm: [34, 40], tail: -22 }));
      key(b, burst + 8, pose([8, -12], [-6, -7], { torso: torso(1, 3, -2, 1) }));
    },
  };
}

function hurt(): SpriteClipSpec {
  return {
    name: "hurt",
    frames: 30,
    sword: [
      { f: 0, ...guard() },
      { f: 5, grip: [-0.18, -0.04], angle: 104, ease: "smooth" },
      { f: 11, grip: [-0.1, -0.12], angle: 96, ease: "smooth" },
      { f: 30, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, pose([8, -12], [-6, -7], { torso: torso(1, 3, -2, 1) }));
      key(b, 3, pose([20, -26], [-14, -8, 12], { torso: torso(8, 16, 8, 26), arm: [-34, 20], tail: -30 }), "out");
      key(b, 10, pose([18, -26], [-8, -10, 6], { torso: torso(4, 8, 4, 12), arm: [-14, 28], tail: -12 }));
      key(b, 30, pose([8, -12], [-6, -7], { torso: torso(1, 3, -2, 1) }));
    },
  };
}

// ----------------------------------------------------------------------------------------------------------------------------------- the attacks

/** The sword's path and the body's keys for each move of the chain. The frame counts come from the shared move table. */
const movesFor = (): Record<string, { sword: SwordKey2[]; body: SpriteClipSpec["body"] }> => ({
  // high behind the shoulder, down across the front to low
  light1: {
    sword: [
      { f: 0, ...guard() },
      { f: 2, grip: [0.16, 0.0], angle: 10, ease: "smooth" },
      { f: 5, grip: [-0.14, 0.34], angle: 125, ease: "smooth" },
      { f: 6, grip: [-0.12, 0.34], angle: 120, ease: "smooth" },
      { f: 8, grip: [0.24, 0.1], angle: 40, ease: "smooth" },
      { f: 10, grip: [0.36, -0.25], angle: -38, ease: "out" },
      { f: 14, grip: [0.37, -0.28], angle: -46, ease: "out" },
      { f: 24, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, pose([8, -12], [-6, -7], { torso: torso(1, 3, -2, 1) }));
      key(b, 5, pose([-8, -10], [10, -14], { torso: torso(4, 8, 3, 6), arm: [-26, 30], tail: 10 }), "out");
      key(b, 6, pose([-8, -10], [10, -14], { torso: torso(4, 8, 3, 6), arm: [-26, 30], tail: 10 }));
      key(b, 10, pose([42, -34], [-30, -12, 30], { lean: 20, arm: [-40, 24], tail: -20 }));
      key(b, 14, pose([42, -34], [-30, -12, 30], { lean: 22, arm: [-36, 26], tail: -24 }), "out");
      key(b, 24, pose([14, -16], [-10, -10], { torso: torso(1, 3, -2, 1), arm: [8, 22], tail: -2 }));
    },
  },
  // back up across the body, from low to high
  light2: {
    sword: [
      { f: 0, grip: [0.37, -0.28], angle: -46 },
      { f: 3, grip: [0.34, -0.32], angle: -58, ease: "out" },
      { f: 6, grip: [0.32, -0.29], angle: -52, ease: "smooth" },
      { f: 8, grip: [0.26, -0.04], angle: 20, ease: "smooth" },
      { f: 10, grip: [0.16, 0.3], angle: 95, ease: "out" },
      { f: 14, grip: [0.12, 0.34], angle: 105, ease: "out" },
      { f: 26, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, pose([42, -34], [-30, -12, 30], { lean: 22, arm: [-36, 26], tail: -24 }));
      key(b, 3, pose([46, -38], [-32, -12, 30], { lean: 26, arm: [-44, 30], tail: -26 }), "out");
      key(b, 6, pose([40, -32], [-26, -12, 26], { lean: 22, arm: [-36, 28], tail: -20 }));
      key(b, 10, pose([30, -26], [-18, -10, 20], { lean: 2, arm: [20, 44], tail: -4 }));
      key(b, 14, pose([30, -26], [-18, -10, 20], { lean: -4, arm: [30, 46], tail: 4 }), "out");
      key(b, 26, pose([14, -16], [-10, -10], { torso: torso(1, 3, -2, 1), arm: [8, 22], tail: -2 }));
    },
  },
  // a heavy overhead chop: drawn far back, brought down hard
  light3: {
    sword: [
      { f: 0, grip: [0.12, 0.34], angle: 105 },
      { f: 6, grip: [-0.18, 0.36], angle: 150, ease: "smooth" },
      { f: 9, grip: [-0.2, 0.34], angle: 155, ease: "smooth" },
      { f: 12, grip: [0.22, 0.28], angle: 60, ease: "smooth" },
      { f: 15, grip: [0.42, -0.05], angle: -5, ease: "out" },
      { f: 20, grip: [0.44, -0.22], angle: -30, ease: "out" },
      { f: 37, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, pose([30, -26], [-18, -10, 20], { lean: -4, arm: [30, 46], tail: 4 }));
      key(b, 6, pose([-12, -12], [14, -18], { torso: torso(6, 14, 6, 8), arm: [-34, 34], tail: 16 }), "out");
      key(b, 9, pose([-12, -12], [14, -18], { torso: torso(7, 15, 6, 8), arm: [-36, 34], tail: 18 }));
      key(b, 15, pose([48, -40], [-34, -14, 34], { lean: 30, arm: [-50, 24], tail: -30 }));
      key(b, 20, pose([50, -42], [-36, -14, 36], { lean: 34, arm: [-46, 26], tail: -32 }), "out");
      key(b, 37, pose([14, -16], [-10, -10], { torso: torso(1, 3, -2, 1), arm: [8, 22], tail: -2 }));
    },
  },
});

function attack(id: string): SpriteClipSpec {
  const data = SPECS.find((s) => s.id === id);
  if (!data) throw new Error(`No frame data for ${id}`);
  const frames = data.startup + data.active + data.recovery;
  const m = movesFor()[id];
  return {
    name: id,
    frames,
    sword: m.sword,
    body: m.body,
    phases: { anticipation: 0, strike: Math.max(0, data.startup - 4), impact: data.startup + 1, followThrough: data.startup + data.active, recovery: data.startup + data.active + 2 },
    events: data.events?.map((e) => ({ f: e.frame, name: e.name })),
  };
}

// ------------------------------------------------------------------------------------------------------------------------------------- building

export interface SpriteKnightClips {
  clips: Record<string, Clip>;
  reports: Record<string, SpriteBake["report"]>;
  /** The blade at each frame of each clip. */
  blades: Record<string, SpriteBake["blade"]>;
  /** The clips that keep their last frame when they end. */
  holds: ReadonlySet<string>;
}

const cache = new WeakMap<Rig, SpriteKnightClips>();

/** Bakes the whole library on a rig (a few milliseconds a clip). */
export function buildSpriteKnightClips(rig: Rig, profile: KnightProfile = PROCEDURAL_PROFILE, options: BakeOptions = {}): SpriteKnightClips {
  const hit = cache.get(rig);
  if (hit) return hit;
  P = profile;
  const specs: SpriteClipSpec[] = [
    idle(),
    gait("walk", { frames: 59, swing: 22, lift: 10, knee: 26, leanDeg: 3, arm: 14, carry: "low", tail: -4 }),
    gait("run", { frames: 28, swing: 44, lift: 26, knee: 84, leanDeg: 14, arm: 40, carry: "shoulder", tail: -22 }),
    jump(),
    fall(),
    land(),
    dash(),
    hurt(),
    attack("light1"),
    attack("light2"),
    attack("light3"),
  ];
  const clips: Record<string, Clip> = {};
  const reports: SpriteKnightClips["reports"] = {};
  const blades: SpriteKnightClips["blades"] = {};
  for (const spec of specs) {
    const baked = bakeSpriteClip(rig, { ...spec, gripShift: profile.gripShift, gripScale: profile.gripScale }, options);
    clips[spec.name] = baked.clip;
    reports[spec.name] = baked.report;
    blades[spec.name] = baked.blade;
  }
  const out = { clips, reports, blades, holds: new Set(["jump", "fall"]) };
  cache.set(rig, out);
  return out;
}
