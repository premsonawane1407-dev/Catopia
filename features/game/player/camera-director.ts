// The camera director: what the camera does in each situation and in each part of the world. The camera is still the game's tilted
// diorama camera (so the cat's pixels stay crisp and the ground keeps its scale); the director only moves what can move without breaking
// that: how steeply it looks down (a few degrees), where the focus sits (ahead of the cat, or past it toward the water), how high it looks,
// and how quickly it follows. It is designed on the lines the camera guides agree on:
//   - the player is never fought: the cat stays on screen in every shot (the shots are small and clamped, and are tested to be);
//   - changes are eased, never cut, and a situation must hold for a moment before the camera answers it (no flicker between shots);
//   - speed is shown by looking further ahead and following a little looser; calm is shown by settling low and slow;
//   - places can ask for their own framing (a bridge over a ravine, a stair up to a castle, the end of a pier) as zones with soft edges, so
//     there is never a pop at a border;
//   - reduced motion switches all of it off: the camera is then the plain, rigid one.
import type { Bounds } from "./colliders";

export type Situation = "explore" | "run" | "climb" | "rest" | "sleep" | "look" | "emote" | "fish" | "ride";

/** A camera shot as differences from the map's own camera. */
export interface Shot {
  /** Degrees more (positive) or less steeply looking down. */
  pitch: number;
  /** World units higher the camera looks. */
  height: number;
  /** How much of the look-ahead is used: 0 none, 1 the plain amount. */
  ahead: number;
  /** World units the focus sits from the cat: x to the east, z toward the camera (positive puts the cat higher on the screen). */
  bias: { x: number; z: number };
  /** The follow's time constant in seconds: larger is looser and lazier. */
  tau: number;
}

export const NEUTRAL: Shot = { pitch: 0, height: 0, ahead: 1, bias: { x: 0, z: 0 }, tau: 0.32 };

const shot = (s: Partial<Omit<Shot, "bias">> & { bias?: Partial<Shot["bias"]> }): Shot => ({ ...NEUTRAL, ...s, bias: { ...NEUTRAL.bias, ...s.bias } });

/** The shot for each situation. */
export const SHOTS: Record<Situation, Shot> = {
  // Walking about: the plain camera.
  explore: shot({}),
  // Running: it looks further ahead and follows a little looser, so speed shows, and it tips a touch flatter.
  run: shot({ pitch: -1.5, ahead: 1.9, tau: 0.42 }),
  // On a stair or a slope: it looks up a little higher and leads, to show the way on.
  climb: shot({ pitch: 4, ahead: 1.4, tau: 0.45, bias: { z: -0.5 } }),
  // Sitting: it settles low and calm.
  rest: shot({ pitch: -3, height: 0.05, ahead: 0, tau: 0.7 }),
  // Curled up asleep: lower and slower still, close to the ground, cosy.
  sleep: shot({ pitch: -5, height: 0.1, ahead: 0, tau: 1.1 }),
  // Reading a sign or talking: a little lower and nearer to the cat, which sits higher in the picture so the words below do not cover it.
  look: shot({ pitch: -3.5, height: 0.12, ahead: 0, tau: 0.55, bias: { z: 0.55 } }),
  emote: shot({ pitch: -2, ahead: 0, tau: 0.5 }),
  // Fishing: it looks past the cat to the water, to see the float, and holds steady.
  fish: shot({ pitch: 3, ahead: 0, tau: 0.8, bias: { z: -1.1 } }),
  // Rowing: higher and leading, to see the water ahead of the bow.
  ride: shot({ pitch: 2.5, ahead: 2.2, tau: 0.6 }),
};

/** The limits every shot (with the zone added) is kept inside, so the cat is always on screen and the picture never tips over. */
export const LIMITS = { pitch: 9, height: 0.8, bias: 1.8, aheadMax: 2.5, tauMin: 0.2, tauMax: 1.5 } as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth01 = (t: number) => t * t * (3 - 2 * t);

/** A part of the world that asks for its own framing. The numbers are added to the situation's shot, fading in over `margin` from the edge. */
export interface CameraZone {
  id: string;
  rect: Bounds;
  shot: Partial<Omit<Shot, "bias">> & { bias?: Partial<Shot["bias"]> };
  /** How far inside the edge the zone reaches full strength, in world units. */
  margin?: number;
}

/** How strongly a zone applies at a spot: 0 outside, rising smoothly to 1 a `margin` inside its edge. */
export function zoneWeight(zone: CameraZone, x: number, z: number): number {
  const r = zone.rect;
  const inside = Math.min(x - r.minX, r.maxX - x, z - r.minZ, r.maxZ - z);
  if (inside <= 0) return 0;
  const margin = zone.margin ?? 3;
  return smooth01(clamp(inside / margin, 0, 1));
}

/** The shot a situation wants at a spot, with every zone there added in proportion to how deep inside it the cat is. */
export function wantedShot(situation: Situation, zones: readonly CameraZone[], x: number, z: number): Shot {
  const base = SHOTS[situation];
  let pitch = base.pitch;
  let height = base.height;
  let ahead = base.ahead;
  let bx = base.bias.x;
  let bz = base.bias.z;
  let tau = base.tau;
  for (const zone of zones) {
    const w = zoneWeight(zone, x, z);
    if (w <= 0) continue;
    pitch += (zone.shot.pitch ?? 0) * w;
    height += (zone.shot.height ?? 0) * w;
    ahead += (zone.shot.ahead ?? 0) * w;
    bx += (zone.shot.bias?.x ?? 0) * w;
    bz += (zone.shot.bias?.z ?? 0) * w;
    tau += (zone.shot.tau ?? 0) * w;
  }
  return {
    pitch: clamp(pitch, -LIMITS.pitch, LIMITS.pitch),
    height: clamp(height, -LIMITS.height, LIMITS.height),
    ahead: clamp(ahead, 0, LIMITS.aheadMax),
    bias: { x: clamp(bx, -LIMITS.bias, LIMITS.bias), z: clamp(bz, -LIMITS.bias, LIMITS.bias) },
    tau: clamp(tau, LIMITS.tauMin, LIMITS.tauMax),
  };
}

/** What the director needs to know about the cat to choose a situation. */
export interface SituationInput {
  /** The cat's mode (idle, walk, run, sit, sleep, jump, emote, and the changes between). */
  mode: string;
  /** Words are on the screen (a sign, someone talking). */
  speaking: boolean;
  fishing: boolean;
  riding: boolean;
  /** How fast the floor under the cat is rising or falling, in units a second, smoothed (a stair gives about 0.3). */
  climbing: number;
}

export const CLIMB_RATE = 0.16;

/** The situation the cat is in, most specific first. */
export function pickSituation(i: SituationInput): Situation {
  if (i.riding) return "ride";
  if (i.fishing) return "fish";
  if (i.speaking) return "look";
  if (i.mode === "sleep" || i.mode === "lieDown" || i.mode === "wake") return "sleep";
  if (i.mode === "sit" || i.mode === "sitDown" || i.mode === "standUp") return "rest";
  if (i.mode === "emote") return "emote";
  if (Math.abs(i.climbing) > CLIMB_RATE && (i.mode === "walk" || i.mode === "run")) return "climb";
  if (i.mode === "run") return "run";
  return "explore";
}

/** The director's state: the shot it is easing toward and the shot it is showing, and which situation has held for how long. */
export interface Director {
  shown: Shot;
  situation: Situation;
  /** A different situation that has been wanted, and for how many seconds it has been wanted. */
  candidate: Situation | null;
  candidateFor: number;
  /** The floor's smoothed vertical speed and the last floor height. */
  climbing: number;
  lastLift: number | null;
}

export const createDirector = (): Director => ({ shown: structuredClone(NEUTRAL), situation: "explore", candidate: null, candidateFor: 0, climbing: 0, lastLift: null });

/** How long a different situation must be wanted before the camera answers it (the fishing line, a boat and a conversation answer at once). */
export const HOLD_SECONDS = 0.3;
const IMMEDIATE: readonly Situation[] = ["ride", "fish", "look"];

/** How the floor's rise is tracked: smoothed over about a third of a second so stair treads become a steady climb. */
export function trackClimb(d: Director, lift: number, airborne: boolean, dt: number): void {
  if (d.lastLift === null || dt <= 0) {
    d.lastLift = lift;
    return;
  }
  const raw = airborne ? 0 : (lift - d.lastLift) / dt;
  d.lastLift = lift;
  const k = 1 - Math.exp(-dt / 0.35);
  d.climbing += (raw - d.climbing) * k;
}

/** Chooses the situation (with the hold) and eases the shown shot toward the wanted one. With `smooth` false (reduced motion) the plain camera is shown at once. */
export function stepDirector(d: Director, input: Omit<SituationInput, "climbing">, zones: readonly CameraZone[], at: { x: number; z: number }, dt: number, smooth: boolean): Shot {
  if (!smooth) {
    d.shown = structuredClone(NEUTRAL);
    d.situation = "explore";
    return d.shown;
  }
  const wanted = pickSituation({ ...input, climbing: d.climbing });
  if (wanted === d.situation) {
    d.candidate = null;
    d.candidateFor = 0;
  } else if (IMMEDIATE.includes(wanted) || IMMEDIATE.includes(d.situation)) {
    d.situation = wanted;
    d.candidate = null;
    d.candidateFor = 0;
  } else if (d.candidate === wanted) {
    d.candidateFor += dt;
    if (d.candidateFor >= HOLD_SECONDS) {
      d.situation = wanted;
      d.candidate = null;
      d.candidateFor = 0;
    }
  } else {
    d.candidate = wanted;
    d.candidateFor = 0;
  }
  const want = wantedShot(d.situation, zones, at.x, at.z);
  // Each quantity eases at its own pace: the tipping and the height settle slowly, the look-ahead and the follow answer sooner.
  const ease = (from: number, to: number, tau: number) => from + (to - from) * (1 - Math.exp(-dt / tau));
  const s = d.shown;
  d.shown = {
    pitch: ease(s.pitch, want.pitch, 0.65),
    height: ease(s.height, want.height, 0.55),
    ahead: ease(s.ahead, want.ahead, 0.4),
    bias: { x: ease(s.bias.x, want.bias.x, 0.7), z: ease(s.bias.z, want.bias.z, 0.7) },
    tau: ease(s.tau, want.tau, 0.5),
  };
  return d.shown;
}
