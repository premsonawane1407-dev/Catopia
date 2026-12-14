// The camera for each cinematic, as keyed shots: where it is, what it looks at and how wide it sees, at times through the state. Between keys it eases, so a shot is
// always smooth, and each state's last key sits where the next state's first key begins (the tests check it), so a cut is never a jump. The two states with no
// fixed shot (exploring, and the fight, whose own camera frames both fighters) have none. Side-on like the fight: the camera looks along +x, so z runs left to right.
import { ease, lerp } from "../timeline";
import type { EncounterState } from "../states";
import { HALL, type Vec3 } from "./layout";

export interface Shot {
  position: Vec3;
  target: Vec3;
  fov: number;
}

interface Key extends Shot {
  t: number;
}

const k = (t: number, position: Vec3, target: Vec3, fov: number): Key => ({ t, position, target, fov });

/** Where the camera is for the fight's opening (the fight's own camera takes over from exactly here). */
export const COMBAT_SHOT: Shot = { position: [-10.5, 2.6, HALL.fightKnight[2]], target: [0, 1.1, (HALL.fightKnight[2] + HALL.fightBoss[2]) / 2], fov: 42 };

const SHOTS: Partial<Record<EncounterState, Key[]>> = {
  THRONE_INTERACTION: [k(0, [-9, 2.2, -1], [0, 1.1, 0.5], 40), k(0.9, [-7, 2.6, 2.5], [0, 1.8, 8.5], 38)],
  AWAKENING: [k(0, [-7, 2.6, 2.5], [0, 1.8, 8.5], 38), k(10, [-4.2, 2.1, 5.2], [0, 1.6, 9], 32)],
  BOSS_TRANSFORMATION: [k(0, [-4.2, 2.1, 5.2], [0, 1.6, 9], 32), k(1.5, [-5, 1.6, 1.5], [0, 1.8, 4.5], 40), k(3.2, [-6.5, 0.6, 1], [0, 2.3, 4], 46), k(7, [-8, 1.4, -0.5], [0, 1.6, 4], 40)],
  PLAYER_DEATH: [k(0, [-8, 1.4, -0.5], [0, 1.6, 4], 40), k(1, [-4, 1.3, -1], [0, 0.6, -2.5], 30), k(5, [-3.2, 0.9, -1.8], [0, 0.3, -2.5], 26)],
  ACT_TITLE: [k(0, [-3.2, 0.9, -1.8], [0, 0.3, -2.5], 26), k(5.5, [-3.2, 0.9, -1.8], [0, 0.3, -2.5], 26)],
  PLAYER_REVIVAL: [k(0, [-3.2, 0.9, -1.8], [0, 0.3, -2.5], 26), k(6, [-3.8, 1.2, -2.2], [0, 1.0, -2.5], 30)],
  CHARACTER_TRANSFORMATION: [k(0, [-3.8, 1.2, -2.2], [0, 1.0, -2.5], 30), k(3, [-3.2, 1.4, -4.2], [0, 1.1, -2.5], 32), k(6, [-8.5, 1.9, -1.2], [0, 1.5, 0.8], 38)],
  DIALOGUE: [k(0, [-8.5, 1.9, -1.2], [0, 1.5, 0.8], 38), k(40, [-8, 1.9, 0.2], [0, 1.5, 0.9], 36)],
  WORLD_COLLAPSE: [k(0, [-8, 1.9, 0.2], [0, 1.5, 0.9], 36), k(8, [-13, 5.5, -1], [0, 1.2, 1.2], 44)],
  VOID_REVEAL: [k(0, [-13, 5.5, -1], [0, 1.2, 1.2], 44), k(3.5, [-11, 1.2, 0], [0, 14, 6], 50), k(7, COMBAT_SHOT.position, COMBAT_SHOT.target, COMBAT_SHOT.fov)],
  BOSS_DEFEAT: [k(0, COMBAT_SHOT.position, COMBAT_SHOT.target, COMBAT_SHOT.fov), k(1.2, [-7, 1.6, 1], [0, 1.8, 4], 34), k(5, [-5, 1.2, 2.5], [0, 2, 4], 28), k(8, [-9, 3, 0.5], [0, 2, 4], 40)],
  VOID_COLLAPSE: [k(0, [-9, 3, 0.5], [0, 2, 4], 40), k(8, [-12, 6, -1], [0, 1, 2], 46)],
  CASTLE_RETURN: [k(0, [-12, 6, -1], [0, 1, 2], 46), k(3, [-10, 3.5, -3], [0, 1.5, 3], 40), k(7, [-7, 2.2, 0], [0, 1.8, 6], 36)],
};

/** The camera while the knight sits: from the side of the dais to in front of the throne, as he sits down. */
const AFTER_STAND: Shot = { position: [-7, 2.2, 0], target: [0, 1.8, 6], fov: 36 };
const AFTER_SEATED: Shot = { position: [-4, 2.3, 4.2], target: [0, 2.1, 9], fov: 32 };

const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** The camera for a cinematic state at `t` seconds into it (a state with no keyed shot returns null). */
export function shotFor(state: EncounterState, t: number, sit = 0): Shot | null {
  if (state === "THRONE_INTERACTION_AFTER_VICTORY") {
    const u = ease.smooth(Math.min(1, Math.max(0, sit)));
    return { position: mix(AFTER_STAND.position, AFTER_SEATED.position, u), target: mix(AFTER_STAND.target, AFTER_SEATED.target, u), fov: lerp(AFTER_STAND.fov, AFTER_SEATED.fov, u) };
  }
  const keys = SHOTS[state];
  if (!keys) return null;
  if (t <= keys[0].t) return keys[0];
  const last = keys[keys.length - 1];
  if (t >= last.t) return last;
  let i = 0;
  while (keys[i + 1].t < t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const u = ease.smooth((t - a.t) / (b.t - a.t));
  return { position: mix(a.position, b.position, u), target: mix(a.target, b.target, u), fov: lerp(a.fov, b.fov, u) };
}

/** The first and last shot of a state, for the tests. */
export function shotEnds(state: EncounterState): { first: Shot; last: Shot } | null {
  const keys = SHOTS[state];
  return keys ? { first: keys[0], last: keys[keys.length - 1] } : null;
}

export { AFTER_STAND };
