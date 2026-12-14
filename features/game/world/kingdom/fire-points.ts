// Where each kind of fire's flames burn, so the iron that holds them (kit.ts, hall-geometry.ts) and the flames themselves (the fire system) agree.
// All of it is data and arithmetic: nothing here draws anything.
import type { Fire, XYZ } from "./layout";

/** How tall the gate's standing torches are to the rim of their cup. */
export const TORCH_STAND_HEIGHT = 2.1;
/** Candle stands: the height of the tray the candles stand on, and the candles' heights (the middle one, then the ring of four), at scale 1. */
export const CANDLE_TRAY = 1.45;
export const CANDLE_MIDDLE = 0.42;
export const CANDLE_RING = 0.26;
export const CANDLE_RING_RADIUS = 0.17;
/** A single taper in a small brass holder (on a table or a shelf): the height of the flame's base above the holder's foot, at scale 1. */
export const TAPER_HEIGHT = 0.36;

/** The flames' bases in a fire's own frame (y up from its position, z forward along its facing), before the facing turns them. */
export function localFlames(fire: Pick<Fire, "kind" | "scale">): XYZ[] {
  const s = fire.scale;
  switch (fire.kind) {
    case "torch":
      return [[0, TORCH_STAND_HEIGHT + 0.2, 0]];
    case "sconce":
      return [[0, 0.43, 0.32]];
    case "brazier":
      return [[0, 0.98 * s, 0]];
    case "candle": {
      const tray = CANDLE_TRAY * s;
      const r = CANDLE_RING_RADIUS * s;
      return [
        [0, tray + CANDLE_MIDDLE * s + 0.03, 0],
        [r, tray + CANDLE_RING * s + 0.03, 0],
        [-r, tray + CANDLE_RING * s + 0.03, 0],
        [0, tray + CANDLE_RING * s + 0.03, r],
        [0, tray + CANDLE_RING * s + 0.03, -r],
      ];
    }
    case "taper":
      return [[0, TAPER_HEIGHT * s + 0.03, 0]];
    case "chandelier":
      return [];
  }
}

/** The flames' bases in the world. */
export function flameBases(fire: Fire): XYZ[] {
  const cos = Math.cos(fire.facing);
  const sin = Math.sin(fire.facing);
  return localFlames(fire).map(([x, y, z]) => [fire.position[0] + x * cos + z * sin, fire.position[1] + y, fire.position[2] - x * sin + z * cos]);
}
