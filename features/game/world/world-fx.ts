// A few things the world draws that change too fast, or are too small, to be React state: the fishing line, crumbs on the sand, a
// boat ride. The shell writes them (when the cat does something) and the scene reads them every frame, so nothing re-renders.
import type { FishingPhase } from "../progress/fishing";

export interface RideRequest {
  boat: string;
  /** The part of the sea the boat may go over (the shore and the piers stop it as well). */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Where the cat is put back when the ride is over (the spot it stepped into the boat from). */
  returnTo: { x: number; z: number };
}

export interface WorldFx {
  /** The line in the water: where the cat sits (the rod's tip), where the float lies, and what the float is doing. */
  fishing: { active: boolean; phase: FishingPhase; from: [number, number, number]; to: [number, number]; spot: string; castAt: number; reel: { at: number; item: string } | null };
  /** Crumbs scattered for the gulls: where, and when (milliseconds on the page's clock). */
  crumbs: { x: number; z: number; at: number } | null;
  /** A boat ride the player has asked for; the player rig takes it and clears it. */
  rideRequest: RideRequest | null;
  /** While riding: which boat, and where it is and which way it faces. */
  ride: { boat: string; x: number; z: number; heading: number; speed: number; /** Close enough to the mooring to tie up. */ canMoor: boolean; /** How many oar strokes have been made (the shell plays a sound for each). */ strokes: number } | null;
  /** Where the cat is now (set by the player rig each frame), for the animals that notice it. */
  cat: { x: number; z: number };
  /** The story flags that are set (kept in step with the player's progress by the shell): the world draws itself by them (the sleeping kitten wakes). */
  flags: ReadonlySet<string>;
}

export function createWorldFx(): WorldFx {
  return { fishing: { active: false, phase: "idle", from: [0, 0, 0], to: [0, 0], spot: "", castAt: -1e9, reel: null }, crumbs: null, rideRequest: null, ride: null, cat: { x: 0, z: 0 }, flags: new Set() };
}

/** Keeps the world's story flags in step with the player's progress (the shell calls this whenever the progress changes; the world reads `fx.flags` as it draws). */
export function setWorldFlags(fx: WorldFx, flags: Iterable<string>): void {
  fx.flags = new Set(flags);
}

/** How long the cast takes to fly (seconds), and how long a catch takes to be reeled in and shown. */
export const CAST_FLIGHT_SECONDS = 0.55;
export const REEL_SECONDS = 1.9;

/** How long crumbs on the sand draw the gulls, in seconds. */
export const CRUMB_SECONDS = 9;
