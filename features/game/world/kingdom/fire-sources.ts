// The flames of the Forgotten Kingdom as data: for each torch, sconce, brazier and candle, where every flame burns, how big it is, and what it throws off (embers,
// sparks, smoke, a pool of warm light on the stone near it). Pure arithmetic over `fires` from layout.ts and `fire-points.ts`; the fire system draws it.
import { flameBases, localFlames } from "./fire-points";
import type { Fire, XYZ } from "./layout";

/** A pool of warm light laid on a surface near a flame: a flat soft disc facing `normal`. */
export interface LightPool {
  center: XYZ;
  normal: XYZ;
  radius: number;
  strength: number;
}

/** One flame. */
export interface FlameSource {
  position: XYZ;
  /** Half the width of the body and its height, in world units. */
  width: number;
  height: number;
  seed: number;
  /** How many embers rise from it (0 for a candle). */
  embers: number;
  sparks: number;
  smoke: boolean;
  /** The size of the soft halo round it. */
  halo: number;
  pool: LightPool | null;
  /** The floor under it, where its sparks land. */
  floorY: number;
}

/** How big each kind of fire's flames are, and what they shed. */
const KIND = {
  torch: { width: 0.17, height: 0.58, embers: 4, sparks: 0, smoke: true, halo: 1.5, pool: { radius: 2.6, strength: 0.5 } },
  sconce: { width: 0.12, height: 0.42, embers: 3, sparks: 0, smoke: true, halo: 1.1, pool: { radius: 1.9, strength: 0.7 } },
  brazier: { width: 0.34, height: 0.95, embers: 8, sparks: 3, smoke: true, halo: 2.8, pool: { radius: 3.8, strength: 0.65 } },
  candle: { width: 0.04, height: 0.13, embers: 0, sparks: 0, smoke: false, halo: 0.4, pool: { radius: 1.0, strength: 0.28 } },
  taper: { width: 0.042, height: 0.14, embers: 0, sparks: 0, smoke: false, halo: 0.45, pool: { radius: 1.3, strength: 0.3 } },
  chandelier: { width: 0.04, height: 0.13, embers: 0, sparks: 0, smoke: false, halo: 0.4, pool: { radius: 1.0, strength: 0 } },
} as const;

export function sourcesFrom(fires: readonly Fire[]): FlameSource[] {
  const out: FlameSource[] = [];
  for (const fire of fires) {
    if (fire.kind === "chandelier") continue;
    const k = KIND[fire.kind];
    const bases = flameBases(fire);
    const local = localFlames(fire);
    bases.forEach((base, i) => {
      const small = fire.kind === "candle" && i > 0 ? 0.78 : 1;
      // The first flame of a fire carries its pool of light: on the wall behind a sconce, on the floor under everything else.
      let pool: LightPool | null = null;
      if (i === 0 && k.pool.strength > 0) {
        if (fire.kind === "sconce") {
          const nx = Math.sin(fire.facing);
          const nz = Math.cos(fire.facing);
          pool = { center: [base[0] - nx * (local[0][2] - 0.04), base[1] - 0.1, base[2] - nz * (local[0][2] - 0.04)], normal: [nx, 0, nz], radius: k.pool.radius * fire.scale, strength: k.pool.strength };
        } else {
          pool = { center: [fire.position[0], fire.position[1] + 0.05, fire.position[2]], normal: [0, 1, 0], radius: k.pool.radius * fire.scale, strength: k.pool.strength };
        }
      }
      out.push({
        position: base,
        width: k.width * fire.scale * small,
        height: k.height * fire.scale * small,
        seed: ((fire.seed * 7 + i * 13) % 1000) / 1000,
        embers: i === 0 ? k.embers : 0,
        sparks: i === 0 ? k.sparks : 0,
        smoke: k.smoke && i === 0,
        halo: k.halo * fire.scale * small,
        pool,
        floorY: fire.kind === "sconce" ? fire.position[1] - 3.4 : fire.position[1],
      });
    });
  }
  return out;
}

/** A flame's steady-state flicker: a multiplier near 1, never still (the lights follow it). */
export function flicker(seconds: number, seed: number): number {
  const s = seed * 40;
  return 0.84 + 0.16 * (Math.sin(seconds * 9.1 + s) * 0.45 + Math.sin(seconds * 5.3 + s * 1.7) * 0.35 + Math.sin(seconds * 17.3 + s * 0.6) * 0.2);
}
