// Fishing as a small state machine, with no screen and no clock of its own: the game feeds it the time that passed and the presses
// of the action button, and it says what happened. Cast (with bait), wait for a nibble, press when the float dips, and reel in.
import { fishingSpot } from "./items";

export type FishingPhase = "idle" | "waiting" | "bite";

export interface FishingState {
  phase: FishingPhase;
  spot: string;
  /** Seconds in this phase. */
  t: number;
  /** How long to wait for a nibble (while waiting) and how long the float stays down (while biting). */
  biteAfter: number;
  biteFor: number;
}

export type FishingEvent = { kind: "none" } | { kind: "cast" } | { kind: "nibble" } | { kind: "caught"; item: string } | { kind: "early" } | { kind: "missed" };

/** How long a nibble lasts: long enough to react to. */
export const BITE_WINDOW = 1.15;
export const WAIT_MIN = 1.8;
export const WAIT_MAX = 5.2;

export const idleFishing = (spot = "pier"): FishingState => ({ phase: "idle", spot, t: 0, biteAfter: 0, biteFor: BITE_WINDOW });

/** A random number from 0 up to (not including) 1. Injectable, so tests are exact. */
export type Rand = () => number;

/** Picks what is on the line from a spot's catches, by weight. */
export function pickCatch(spotId: string, rand: Rand): string {
  const spot = fishingSpot(spotId);
  if (!spot) return "old-boot";
  const total = spot.catches.reduce((n, c) => n + c.weight, 0);
  let roll = rand() * total;
  for (const c of spot.catches) {
    roll -= c.weight;
    if (roll < 0) return c.item;
  }
  return spot.catches[spot.catches.length - 1].item;
}

/** The action button. Casts when idle; reels in when the float is down; pulls the line too early otherwise. */
export function press(s: FishingState, rand: Rand): { state: FishingState; event: FishingEvent } {
  if (s.phase === "idle") return { state: { ...s, phase: "waiting", t: 0, biteAfter: WAIT_MIN + rand() * (WAIT_MAX - WAIT_MIN), biteFor: BITE_WINDOW }, event: { kind: "cast" } };
  if (s.phase === "bite") return { state: { ...s, phase: "idle", t: 0 }, event: { kind: "caught", item: pickCatch(s.spot, rand) } };
  return { state: { ...s, phase: "idle", t: 0 }, event: { kind: "early" } };
}

/** Time passing. A nibble comes after the wait; if it is not answered in time the fish is gone. */
export function tick(s: FishingState, dt: number): { state: FishingState; event: FishingEvent } {
  if (s.phase === "idle") return { state: s, event: { kind: "none" } };
  const t = s.t + dt;
  if (s.phase === "waiting" && t >= s.biteAfter) return { state: { ...s, phase: "bite", t: 0 }, event: { kind: "nibble" } };
  if (s.phase === "bite" && t >= s.biteFor) return { state: { ...s, phase: "idle", t: 0 }, event: { kind: "missed" } };
  return { state: { ...s, t }, event: { kind: "none" } };
}

/** Putting the rod away (the cat got up, or left): whatever was happening stops. */
export const stopFishing = (s: FishingState): FishingState => ({ ...s, phase: "idle", t: 0 });
