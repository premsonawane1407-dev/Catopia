// The Fallen Sovereign's animation library. She glides more than she walks: her legs barely show under the gown, so the weight is in her arms, her staff and her
// cloak. Every clip is keyed on the flat rig in degrees (see sovereign-rig.ts) with the staff arm solved from the staff's path (sprite-clip.ts). Lengths come from
// the move table (combat/sovereign-data.ts), so a telegraph on screen is as long as the one the simulation counts.
import type { Clip, ClipBuilder, KeyPose } from "../characters/clip";
import { merge } from "../characters/clip-kit";
import type { Rig } from "../characters/rig";
import { BOSS_MOVES, BOSS_STATES } from "../combat/sovereign-data";
import { bakeSpriteClip, fr, type BakeOptions, type SpriteBake, type SpriteClipSpec, type SwordKey2 } from "./sprite-clip";
import { staffSegment } from "./sovereign-draw";
import { S_BONES } from "./sovereign-rig";

const COS = (d: number) => Math.cos((d * Math.PI) / 180);

/** Both legs, bent by `k` degrees at the hip and twice that back at the knee, with the feet kept flat; the hips drop to keep her on the floor. */
const legs = (k: number, spread = 0): KeyPose => {
  const t = (side: 1 | -1) => k + side * spread;
  const leg = (name: "N" | "F", thigh: number) => ({ [`thigh${name}`]: { z: thigh }, [`shin${name}`]: { z: -thigh * 2 }, [`foot${name}`]: { z: thigh } });
  return merge(leg("N", t(1)), leg("F", t(-1)));
};
/** What differs between skeletons the same clips are baked on (see the Knight's profile): the leg bones, where the weapon rests, the retarget of grip keys, how far a crouch lowers the hips (a painted body with no legs of its own must not sink into the floor), and whether the tail is keyed curled or left as painted. */
export interface SovereignProfile {
  thigh: number;
  shin: number;
  guard: { grip: [number, number]; angle: number };
  gripShift: [number, number];
  gripScale: [number, number];
  crouchScale: number;
  /** 1 keys the tail curled (a procedural tail starts straight); 0 leaves it as painted and only sways it. */
  tailBase: number;
  tailSway: number;
}
export const PROCEDURAL_BOSS: SovereignProfile = { thigh: S_BONES.thigh, shin: S_BONES.shin, guard: { grip: [0.24, -0.42], angle: 78 }, gripShift: [0, 0], gripScale: [1, 1], crouchScale: 1, tailBase: 1, tailSway: 1 };
let P: SovereignProfile = PROCEDURAL_BOSS;
const guard = (): Pick<SwordKey2, "grip" | "angle"> => ({ grip: P.guard.grip, angle: P.guard.angle });
const extent = (thigh: number) => P.thigh * COS(thigh) + P.shin * COS(-thigh);
const drop = (k: number, spread = 0) => (Math.max(extent(k + spread), extent(k - spread)) - (P.thigh + P.shin)) * P.crouchScale;

const armF = (upper: number, fore: number): KeyPose => ({ upperF: { z: upper }, foreF: { z: fore } });
const TAIL = [-18, -32, -42, -48, -48, -40];
/** The curled tail, uncurled or curled further by `a` degrees (negative curls it up and over), each joint taking a share. */
const tail = (a: number): KeyPose => Object.fromEntries(TAIL.map((v, i) => [`tail${i + 1}`, { z: v * P.tailBase + a * P.tailSway * (0.4 + i * 0.12) }]));
const torso = (hips: number, chest: number, neck: number, head: number): KeyPose => ({ hips: { z: hips }, chest: { z: chest }, neck: { z: neck }, head: { z: head } });

interface P {
  crouch?: number;
  spread?: number;
  arm?: [number, number];
  tail?: number;
  torso?: [number, number, number, number];
  px?: number;
  py?: number;
}
/** A full body key. */
function body(p: P = {}): KeyPose {
  const k = p.crouch ?? 0;
  const t = p.torso ?? [0, 0, 0, 0];
  return merge(legs(k, p.spread ?? 0), torso(...t), armF(...(p.arm ?? [122, -30])), tail(p.tail ?? 0), { hips: { py: drop(k, p.spread ?? 0) + (p.py ?? 0), px: p.px ?? 0 } });
}

const key = (b: ClipBuilder, f: number, p: KeyPose, ease: Parameters<ClipBuilder["key"]>[2] = "smooth") => b.key(fr(f), p, ease);

function idle(): SpriteClipSpec {
  return {
    name: "idle",
    frames: 216,
    loop: true,
    sword: [
      { f: 0, ...guard() },
      { f: 108, grip: [0.26, -0.4], angle: 80, ease: "smooth" },
      { f: 216, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body({ torso: [0, 1, 0, -1], tail: 0, py: 0.0, arm: [122, -30] }));
      key(b, 108, body({ torso: [0, -1, 1, 1], tail: 8, py: 0.03, arm: [118, -26] }));
    },
  };
}

function walk(): SpriteClipSpec {
  return {
    name: "walk",
    frames: 72,
    loop: true,
    sword: [
      { f: 0, ...guard() },
      { f: 36, grip: [0.28, -0.4], angle: 84, ease: "smooth" },
      { f: 72, ...guard(), ease: "smooth" },
    ],
    events: [
      { f: 0, name: "footstepL" },
      { f: 36, name: "footstepR" },
    ],
    body(b) {
      for (let i = 0; i < 4; i++) {
        const c = Math.cos((i / 4) * Math.PI * 2);
        key(b, i * 18, body({ crouch: 4, spread: 10 * c, torso: [-1, -3, 0, 1], tail: -6 * c, py: 0.02 * Math.abs(c), arm: [120 + 3 * c, -28] }));
      }
    },
  };
}

// the lengths of the moves come from the data table
const data = (id: string) => {
  const m = BOSS_MOVES.find((x) => x.id === id);
  if (!m) throw new Error(`No boss move ${id}`);
  return { frames: m.startup + m.active + m.recovery, m };
};

const movesFor = (): Record<string, { sword: SwordKey2[]; body: SpriteClipSpec["body"] }> => ({
  sweep1: {
    sword: [
      { f: 0, ...guard() },
      { f: 8, grip: [0.1, -0.2], angle: 120, ease: "smooth" },
      { f: 16, grip: [-0.22, -0.1], angle: 165, ease: "smooth" },
      { f: 21, grip: [-0.24, -0.08], angle: 168, ease: "smooth" },
      { f: 24, grip: [0.3, -0.12], angle: 40, ease: "smooth" },
      { f: 27, grip: [0.46, -0.28], angle: -30, ease: "out" },
      { f: 32, grip: [0.44, -0.32], angle: -38, ease: "out" },
      { f: 43, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body());
      key(b, 16, body({ torso: [4, 8, 4, 6], arm: [60, -20], tail: 12, crouch: 8 }), "out");
      key(b, 21, body({ torso: [5, 9, 4, 6], arm: [58, -20], tail: 14, crouch: 8 }));
      key(b, 27, body({ torso: [-6, -12, -4, -6], arm: [150, -40], tail: -16, crouch: 14, px: 0.05 }), "out");
      key(b, 43, body());
    },
  },
  sweep2: {
    sword: [
      { f: 0, grip: [0.44, -0.32], angle: -38 },
      { f: 4, grip: [0.4, -0.3], angle: -38, ease: "smooth" },
      { f: 8, grip: [0.3, -0.3], angle: -20, ease: "smooth" },
      { f: 11, grip: [0.28, 0.0], angle: 30, ease: "smooth" },
      { f: 14, grip: [0.0, 0.15], angle: 110, ease: "out" },
      { f: 18, grip: [-0.1, 0.1], angle: 125, ease: "out" },
      { f: 41, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body({ torso: [-6, -12, -4, -6], arm: [150, -40], tail: -16, crouch: 14 }));
      key(b, 6, body({ torso: [-8, -14, -4, -6], arm: [160, -40], tail: -18, crouch: 16 }));
      key(b, 14, body({ torso: [4, 6, 3, 4], arm: [90, -30], tail: 8, crouch: 10 }), "out");
      key(b, 41, body());
    },
  },
  slam: {
    sword: [
      { f: 0, ...guard() },
      { f: 12, grip: [0.0, 0.3], angle: 100, ease: "smooth" },
      { f: 22, grip: [-0.1, 0.36], angle: 112, ease: "smooth" },
      { f: 26, grip: [-0.1, 0.38], angle: 120, ease: "smooth" },
      { f: 33, grip: [0.34, -0.1], angle: -38, ease: "in" },
      { f: 37, grip: [0.34, -0.12], angle: -42, ease: "out" },
      { f: 66, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body());
      key(b, 26, body({ torso: [6, 12, 6, 8], arm: [170, -30], tail: 18 }), "out");
      key(b, 33, body({ crouch: 22, torso: [-8, -18, -8, -8], arm: [60, -30], tail: -24 }), "in");
      key(b, 37, body({ crouch: 26, torso: [-9, -20, -8, -8], arm: [56, -30], tail: -26 }), "out");
      key(b, 66, body());
    },
  },
  orb: {
    sword: [
      { f: 0, ...guard() },
      { f: 12, grip: [0.3, 0.05], angle: 40, ease: "smooth" },
      { f: 26, grip: [0.46, 0.1], angle: 24, ease: "smooth" },
      { f: 32, grip: [0.4, 0.04], angle: 30, ease: "smooth" },
      { f: 50, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body());
      key(b, 20, body({ torso: [3, 6, 2, 0], arm: [150, -20], tail: 6 }));
      key(b, 26, body({ torso: [-3, -8, -2, -2], arm: [100, -6], tail: -10, crouch: 6 }), "out");
      key(b, 50, body());
    },
  },
  blinkOut: {
    sword: [
      { f: 0, ...guard() },
      { f: 18, grip: [0.1, -0.3], angle: 90, ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body());
      key(b, 16, body({ crouch: 18, torso: [-6, -12, -6, -8], arm: [60, -30], tail: 14 }));
      key(b, 18, body({ crouch: 20, torso: [-6, -12, -6, -8], arm: [60, -30], tail: 14 }));
    },
  },
  blinkStrike: {
    sword: [
      { f: 0, grip: [0.0, -0.3], angle: 170 },
      { f: 5, grip: [-0.2, -0.2], angle: 172, ease: "smooth" },
      { f: 9, grip: [-0.2, -0.2], angle: 170, ease: "smooth" },
      { f: 14, grip: [0.5, -0.05], angle: 0, ease: "in" },
      { f: 18, grip: [0.54, -0.06], angle: -2, ease: "out" },
      { f: 24, grip: [0.5, -0.1], angle: 0, ease: "smooth" },
      { f: 41, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body({ crouch: 20, torso: [-6, -12, -6, -8], arm: [60, -30], tail: 14 }));
      key(b, 11, body({ crouch: 20, torso: [6, 12, 5, 6], arm: [50, -30], tail: 18 }));
      key(b, 17, body({ crouch: 18, torso: [-12, -22, -9, -9], arm: [160, -40], tail: -24, px: 0.05 }), "out");
      key(b, 41, body());
    },
  },
  nova: {
    sword: [
      { f: 0, ...guard() },
      { f: 20, grip: [0.2, -0.3], angle: 90, ease: "smooth" },
      { f: 42, grip: [0.0, 0.35], angle: 95, ease: "smooth" },
      { f: 46, grip: [0.0, 0.36], angle: 95, ease: "smooth" },
      { f: 80, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body());
      key(b, 22, body({ crouch: 22, torso: [-6, -12, -4, -6], arm: [70, -30], tail: 14 }));
      key(b, 42, body({ crouch: 2, torso: [6, 12, 8, 10], arm: [170, -10], tail: -14 }), "out");
      key(b, 80, body());
    },
  },
});

function attack(id: string): SpriteClipSpec {
  const { frames, m } = data(id);
  const spec = movesFor()[id];
  return {
    name: id,
    frames,
    sword: spec.sword,
    body: spec.body,
    phases: { anticipation: 0, strike: Math.max(0, m.startup - 6), impact: m.startup + 1, followThrough: m.startup + m.active, recovery: m.startup + m.active + 2 },
    events: m.events.map((e) => ({ f: e.frame, name: e.name })),
  };
}

function stagger(): SpriteClipSpec {
  const n = BOSS_STATES.stagger;
  return {
    name: "stagger",
    frames: n,
    sword: [
      { f: 0, ...guard() },
      { f: 5, grip: [-0.1, -0.2], angle: 130, ease: "smooth" },
      { f: n, grip: [-0.06, -0.3], angle: 118, ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body());
      key(b, 5, body({ torso: [8, 18, 10, 24], arm: [40, -20], tail: 20, crouch: 10 }), "out");
      key(b, n, body({ torso: [4, 10, 6, 14], arm: [60, -30], tail: 10, crouch: 14 }));
    },
  };
}

function phase(): SpriteClipSpec {
  const n = BOSS_STATES.phase;
  return {
    name: "phase",
    frames: n,
    sword: [
      { f: 0, ...guard() },
      { f: 18, grip: [0.0, 0.34], angle: 96, ease: "smooth" },
      { f: n - 10, grip: [0.02, 0.36], angle: 98, ease: "smooth" },
      { f: n, ...guard(), ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body());
      key(b, 18, body({ torso: [8, 16, 12, 22], arm: [175, 5], tail: -20 }), "out");
      key(b, n - 10, body({ torso: [6, 14, 10, 20], arm: [170, 0], tail: -24 }));
      key(b, n, body());
    },
  };
}

function death(): SpriteClipSpec {
  const n = BOSS_STATES.death;
  return {
    name: "death",
    frames: n,
    sword: [
      { f: 0, ...guard() },
      { f: 20, grip: [0.2, -0.44], angle: 30, ease: "smooth" },
      { f: n, grip: [0.28, -0.46], angle: 8, ease: "smooth" },
    ],
    body(b) {
      key(b, 0, body());
      key(b, 24, body({ crouch: 38, torso: [8, 14, 8, 16], arm: [50, -30], tail: 18 }));
      key(b, n, body({ crouch: 46, torso: [10, 20, 12, 28], arm: [20, -20], tail: 30 }), "smooth");
    },
  };
}

export interface SovereignClips {
  clips: Record<string, Clip>;
  reports: Record<string, SpriteBake["report"]>;
  blades: Record<string, SpriteBake["blade"]>;
  holds: ReadonlySet<string>;
}

const cache = new WeakMap<Rig, SovereignClips>();

export function buildSovereignClips(rig: Rig, profile: SovereignProfile = PROCEDURAL_BOSS, segment: BakeOptions["segment"] = staffSegment): SovereignClips {
  const hit = cache.get(rig);
  if (hit) return hit;
  P = profile;
  const specs = [idle(), walk(), ...BOSS_MOVES.map((m) => attack(m.id)), stagger(), phase(), death()];
  const clips: Record<string, Clip> = {};
  const reports: SovereignClips["reports"] = {};
  const blades: SovereignClips["blades"] = {};
  for (const spec of specs) {
    const baked = bakeSpriteClip(rig, { ...spec, gripShift: profile.gripShift, gripScale: profile.gripScale }, { segment });
    clips[spec.name] = baked.clip;
    reports[spec.name] = baked.report;
    blades[spec.name] = baked.blade;
  }
  const out = { clips, reports, blades, holds: new Set(["stagger", "death"]) };
  cache.set(rig, out);
  return out;
}
