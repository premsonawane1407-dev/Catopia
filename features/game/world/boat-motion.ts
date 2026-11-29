// Rowing a boat by hand: a small, steady model with no screen in it. The player pushes toward where they want to go; the boat turns that
// way at a sensible rate, speeds up to a rowing pace, and glides to a stop when let go. It never leaves the water: a move into the shore,
// a pier or the edge of the sea is refused (the boat slides along the obstacle instead of stopping dead where it can).

export interface BoatState {
  x: number;
  z: number;
  /** Which way the bow points, in radians: 0 is +x, and it turns toward -z as it grows (the same as the boats are drawn). */
  heading: number;
  /** How fast it is going along its heading, in world units a second. */
  speed: number;
}

export interface BoatParams {
  /** Fastest rowing pace, and how quickly it is reached and lost. */
  maxSpeed: number;
  accel: number;
  drag: number;
  /** How fast the bow swings round, in radians a second. */
  turnRate: number;
  /** How far ahead and behind the middle the hull reaches (the bow and the stern are checked as well as the middle). */
  reach: number;
}

export const ROWBOAT: BoatParams = { maxSpeed: 2.8, accel: 1.6, drag: 1.1, turnRate: 2.1, reach: 0.75 };

/** The steering the player gives: a push (x right, z toward the camera), as long as it is firm. */
export interface Steer {
  x: number;
  z: number;
}

export type Passable = (x: number, z: number) => boolean;

const TAU = Math.PI * 2;
/** The shortest signed way round from one heading to another. */
export const turnBetween = (from: number, to: number): number => {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

/** The heading a push asks for: a push along +x is heading 0, along -z is a quarter turn. */
export const headingOf = (steer: Steer): number => Math.atan2(-steer.z, steer.x);

/** Whether the whole hull (bow, middle, stern) is on open water at a place and heading. */
export function hullClear(x: number, z: number, heading: number, reach: number, passable: Passable): boolean {
  const dx = Math.cos(heading) * reach;
  const dz = -Math.sin(heading) * reach;
  return passable(x, z) && passable(x + dx, z + dz) && passable(x - dx, z - dz);
}

export function stepBoat(s: BoatState, steer: Steer | null, dt: number, params: BoatParams, passable: Passable): BoatState {
  const push = steer ? Math.hypot(steer.x, steer.z) : 0;
  let heading = s.heading;
  let speed = s.speed;
  if (steer && push > 0.2) {
    const want = headingOf(steer);
    const diff = turnBetween(heading, want);
    const turn = Math.min(Math.abs(diff), params.turnRate * dt) * Math.sign(diff);
    heading += turn;
    // The more the boat points where it is wanted, the harder it pulls; rowing across the line is slow.
    const aligned = Math.max(0, Math.cos(turnBetween(heading, want)));
    const target = params.maxSpeed * Math.min(1, push) * (0.35 + 0.65 * aligned);
    speed = speed < target ? Math.min(target, speed + params.accel * dt) : Math.max(target, speed - params.drag * dt);
  } else {
    speed = Math.max(0, speed - params.drag * dt);
  }
  if (speed <= 0) return { x: s.x, z: s.z, heading, speed: 0 };
  const dx = Math.cos(heading) * speed * dt;
  const dz = -Math.sin(heading) * speed * dt;
  let x = s.x;
  let z = s.z;
  if (hullClear(x + dx, z + dz, heading, params.reach, passable)) {
    x += dx;
    z += dz;
  } else if (Math.abs(dx) > 1e-6 && hullClear(x + dx, z, heading, params.reach, passable)) {
    // Slide along the obstacle, losing some way.
    x += dx;
    speed *= 0.985;
  } else if (Math.abs(dz) > 1e-6 && hullClear(x, z + dz, heading, params.reach, passable)) {
    z += dz;
    speed *= 0.985;
  } else speed = 0;
  return { x, z, heading, speed };
}

/** Whether a boat at a place is close enough to its mooring to be tied up. */
export const nearMooring = (s: Pick<BoatState, "x" | "z">, mooring: { x: number; z: number }, within = 3.2): boolean => Math.hypot(s.x - mooring.x, s.z - mooring.z) <= within;
