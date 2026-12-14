// Where things are in the throne hall, in world units (x across, y up, z along the hall toward the throne). The fight's arena uses the same places
// (the Knight at z = -2.5 facing the throne, the Sovereign at z = 4), so the story hands over to the fight without anyone moving.
export const HALL = {
  /** Where the player's cat comes in, and where the Knight stands for the fight. */
  start: [0, 0, -9] as const,
  fightKnight: [0, 0, -2.5] as const,
  fightBoss: [0, 0, 4] as const,
  /** The throne's seat, and the top of the dais it stands on (the steps run from z = 4.6 up to z = 7). */
  throne: [0, 1.15, 9] as const,
  daisTop: 1.15,
  daisFront: 4.6,
  daisBack: 10,
  /** Half the hall's width, and how far it runs behind the player and past the throne. */
  halfWidth: 7.5,
  zMin: -13,
  zMax: 12,
  /** The cat can use the throne from this stretch of the hall. */
  useFrom: -5.5,
  useTo: 2.5,
} as const;

export type Vec3 = [number, number, number];

/**
 * How high the floor is at a point along the hall: flat, then three steps up to the dais. Each riser is a short ramp (a third of a unit) rather than a cliff, so a
 * character climbing it rises smoothly instead of popping. The steps: z 4.6 to 5.8 is the first (0.38), 5.8 to 7.0 the second (0.76), and 7.0 on is the dais top.
 */
export function daisHeight(z: number): number {
  const RAMP = 0.3;
  const up = (edge: number, from: number, to: number) => {
    const t = Math.min(1, Math.max(0, (z - (edge - RAMP)) / RAMP));
    return from + (to - from) * t * t * (3 - 2 * t);
  };
  if (z < 4.6 - RAMP) return 0;
  if (z < 5.8 - RAMP) return up(4.6, 0, 0.38);
  if (z < 7.0 - RAMP) return up(5.8, 0.38, 0.76);
  return up(7.0, 0.76, HALL.daisTop);
}
