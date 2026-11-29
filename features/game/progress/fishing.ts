// Fishing as a small state machine, with no screen and no clock of its own: the game feeds it the time that passed and the presses
// of the action button, and it says what happened. Cast (with bait), wait for a nibble, press when the float dips, and reel in.
import { fishingSpot, itemInfo } from "./items";

export type FishingPhase = "idle" | "waiting" | "bite";

/** What the angler has: a plain rod or a silver one (shorter waits, a longer bite), and a lure on this cast (better odds of a rare fish, no junk). */
export interface Gear {
  /** Multiplies the wait for a nibble. */
  waitScale: number;
  /** How long a nibble lasts, in seconds. */
  biteWindow: number;
}

export const PLAIN_ROD: Gear = { waitScale: 1, biteWindow: 1.15 };
export const SILVER_ROD: Gear = { waitScale: 0.6, biteWindow: 1.6 };

/** How much likelier a rare fish is on a cast with a lure. */
export const LURE_LUCK = 4;

export interface FishingState {
  phase: FishingPhase;
  spot: string;
  /** Seconds in this phase. */
  t: number;
  /** How long to wait for a nibble (while waiting) and how long the float stays down (while biting). */
  biteAfter: number;
  biteFor: number;
  /** This cast was made with a lure. */
  lure: boolean;
}

export type FishingEvent = { kind: "none" } | { kind: "cast" } | { kind: "nibble" } | { kind: "caught"; item: string } | { kind: "early" } | { kind: "missed" };

/** The shortest and longest wait for a nibble with a plain rod, in seconds. */
export const WAIT_MIN = 2.4;
export const WAIT_MAX = 6.4;
/** A nibble lasts this long with a plain rod. */
export const BITE_WINDOW = PLAIN_ROD.biteWindow;

export const idleFishing = (spot = "pier"): FishingState => ({ phase: "idle", spot, t: 0, biteAfter: 0, biteFor: BITE_WINDOW, lure: false });

/** A random number from 0 up to (not including) 1. Injectable, so tests are exact. */
export type Rand = () => number;

/** Fish this valuable count as rare (a lure makes them likelier). */
export const RARE_FROM = 15;

/** Picks what is on the line from a spot's catches, by weight; a lure makes the rare ones likelier and takes the junk out. */
export function pickCatch(spotId: string, rand: Rand, lure = false): string {
  const spot = fishingSpot(spotId);
  if (!spot) return "old-boot";
  const weights = spot.catches.map((c) => {
    const info = itemInfo(c.item);
    if (lure && info?.kind === "junk") return 0;
    return c.weight * (lure && (info?.sell ?? 0) >= RARE_FROM ? LURE_LUCK : 1);
  });
  const total = weights.reduce((n, w) => n + w, 0);
  let roll = rand() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return spot.catches[i].item;
  }
  return spot.catches[spot.catches.length - 1].item;
}

/** The action button. Casts when idle; reels in when the float is down; pulls the line too early otherwise. */
export function press(s: FishingState, rand: Rand, gear: Gear = PLAIN_ROD, lure = false): { state: FishingState; event: FishingEvent } {
  if (s.phase === "idle") return { state: { ...s, phase: "waiting", t: 0, biteAfter: (WAIT_MIN + rand() * (WAIT_MAX - WAIT_MIN)) * gear.waitScale, biteFor: gear.biteWindow, lure }, event: { kind: "cast" } };
  if (s.phase === "bite") return { state: { ...s, phase: "idle", t: 0, lure: false }, event: { kind: "caught", item: pickCatch(s.spot, rand, s.lure) } };
  return { state: { ...s, phase: "idle", t: 0, lure: false }, event: { kind: "early" } };
}

/** Time passing. A nibble comes after the wait; if it is not answered in time the fish is gone. */
export function tick(s: FishingState, dt: number): { state: FishingState; event: FishingEvent } {
  if (s.phase === "idle") return { state: s, event: { kind: "none" } };
  const t = s.t + dt;
  if (s.phase === "waiting" && t >= s.biteAfter) return { state: { ...s, phase: "bite", t: 0 }, event: { kind: "nibble" } };
  if (s.phase === "bite" && t >= s.biteFor) return { state: { ...s, phase: "idle", t: 0, lure: false }, event: { kind: "missed" } };
  return { state: { ...s, t }, event: { kind: "none" } };
}

/** Putting the rod away (the cat got up, or left): whatever was happening stops. */
export const stopFishing = (s: FishingState): FishingState => ({ ...s, phase: "idle", t: 0, lure: false });
