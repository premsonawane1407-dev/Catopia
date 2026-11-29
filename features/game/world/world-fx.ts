// A few things the world draws that change too fast, or are too small, to be React state: the fishing line, crumbs on the sand, a
// boat ride. The shell writes them (when the cat does something) and the scene reads them every frame, so nothing re-renders.
import type { FishingPhase } from "../progress/fishing";

export interface RideRequest {
  boat: string;
  route: [number, number][];
  seconds: number;
  /** Where the cat is put back when the ride is over (the spot it stepped into the boat from). */
  returnTo: { x: number; z: number };
}

export interface WorldFx {
  /** The line in the water: where the cat sits (the rod's tip), where the float lies, and what the float is doing. */
  fishing: { active: boolean; phase: FishingPhase; from: [number, number, number]; to: [number, number]; spot: string };
  /** Crumbs scattered for the gulls: where, and when (milliseconds on the page's clock). */
  crumbs: { x: number; z: number; at: number } | null;
  /** A boat ride the player has asked for; the player rig takes it and clears it. */
  rideRequest: RideRequest | null;
  /** While riding: which boat, and where it is and which way it faces. */
  ride: { boat: string; x: number; z: number; heading: number } | null;
  /** Where the cat is now (set by the player rig each frame), for the animals that notice it. */
  cat: { x: number; z: number };
}

export function createWorldFx(): WorldFx {
  return { fishing: { active: false, phase: "idle", from: [0, 0, 0], to: [0, 0], spot: "" }, crumbs: null, rideRequest: null, ride: null, cat: { x: 0, z: 0 } };
}

/** How long crumbs on the sand draw the gulls, in seconds. */
export const CRUMB_SECONDS = 9;

/** The point a fraction (0 to 1) of the way along a route (a line through points, by length), and which way it is heading. */
export function pointAlong(route: readonly (readonly [number, number])[], fraction: number): { x: number; z: number; heading: number } {
  if (route.length === 1) return { x: route[0][0], z: route[0][1], heading: 0 };
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i + 1 < route.length; i++) {
    const l = Math.hypot(route[i + 1][0] - route[i][0], route[i + 1][1] - route[i][1]);
    lengths.push(l);
    total += l;
  }
  let left = Math.min(1, Math.max(0, fraction)) * total;
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] === 0 ? 0 : Math.min(1, left / lengths[i]);
      const dx = route[i + 1][0] - route[i][0];
      const dz = route[i + 1][1] - route[i][1];
      return { x: route[i][0] + dx * t, z: route[i][1] + dz * t, heading: Math.atan2(-dz, dx) };
    }
    left -= lengths[i];
  }
  const end = route[route.length - 1];
  return { x: end[0], z: end[1], heading: 0 };
}

/** A smooth start and stop for a ride: slow, then steady, then slow. */
export const easeRide = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
