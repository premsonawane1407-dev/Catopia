// The Fallen Sovereign's moves as data: how long each telegraphs, how long it can hurt, how long it takes to recover, what it carries her through, what it spawns
// and when. The animation (sprite/sovereign-clips.ts) is built from these lengths, and the simulation (sovereign-sim.ts) runs on them, so a telegraph the player
// sees is exactly as long as the one the simulation counts. `startup` is the telegraph: nothing hurts before it ends.
import type { HitProps, Motion } from "./types";

export interface BossMoveData {
  id: string;
  startup: number;
  active: number;
  recovery: number;
  /** What a staff blow carries; moves that hurt only through what they spawn (an orb, a wave) have `melee: false`. */
  hit: HitProps;
  melee: boolean;
  motion?: Motion[];
  /** Beats in frames from the move's start: spawn something, teleport, and so on. */
  events: { frame: number; name: string }[];
}

const H = (damage: number, kind: HitProps["kind"], push: number, lift: number, stun: number, hitstop: number, shake: number): HitProps => ({ damage, kind, push, lift, stun, hitstop, shake, gain: 0 });
const NONE = H(0, "light", 0, 0, 0, 0, 0);

export const BOSS_MOVES: BossMoveData[] = [
  // two staff sweeps, the second back the other way
  { id: "sweep1", startup: 22, active: 5, recovery: 16, hit: H(10, "light", 4, 0, 24, 6, 0.3), melee: true, motion: [{ from: 14, to: 24, forward: 0.8, curve: "out" }], events: [{ frame: 22, name: "swing" }] },
  { id: "sweep2", startup: 10, active: 5, recovery: 26, hit: H(12, "heavy", 6, 0, 28, 7, 0.4), melee: true, motion: [{ from: 4, to: 14, forward: 0.7, curve: "out" }], events: [{ frame: 10, name: "swing" }] },
  // the staff raised, then driven into the floor, throwing a line of crystals toward where he stood
  { id: "slam", startup: 32, active: 4, recovery: 30, hit: H(14, "heavy", 6, 0, 30, 8, 0.5), melee: true, events: [{ frame: 4, name: "spikes" }, { frame: 32, name: "impact" }] },
  // an orb of crimson light thrown from the staff
  { id: "orb", startup: 26, active: 2, recovery: 22, hit: NONE, melee: false, events: [{ frame: 26, name: "cast" }] },
  // she steps out of sight, and comes back behind him with a thrust
  { id: "blinkOut", startup: 16, active: 1, recovery: 1, hit: NONE, melee: false, events: [{ frame: 17, name: "blink" }] },
  { id: "blinkStrike", startup: 12, active: 5, recovery: 24, hit: H(14, "heavy", 6, 0, 30, 8, 0.45), melee: true, motion: [{ from: 6, to: 16, forward: 0.9, curve: "out" }], events: [{ frame: 12, name: "swing" }] },
  // she gathers herself and a ring of violet force runs out from her feet
  { id: "nova", startup: 42, active: 2, recovery: 36, hit: NONE, melee: false, events: [{ frame: 42, name: "nova" }] },
];

/** Plain clips that are not moves (they carry no frame data of their own). */
export const BOSS_STATES = {
  /** Frames of the stagger when her poise breaks, of the roar between phases, and of the fall at the end. */
  stagger: 56,
  phase: 72,
  death: 96,
} as const;
