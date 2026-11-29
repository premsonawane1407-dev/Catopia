// How much of a region's scenery a quality tier draws, and how fine its ground is. The cheaper tiers keep every place the cat can
// reach exactly as it is (so nothing solid is ever invisible) and thin out the far woodland and the animals, which are what a phone
// cannot afford. All of it is chosen from plain numbers, so it can be tested.
import type { Bounds } from "../player/colliders";
import type { CreatureSpec, TreeSpec } from "../world/map/map-schema";
import type { TierName, TierSpec } from "./tiers";

/** How much coarser the ground grid is for each tier (1 is the map's own grid): a phone builds a quarter of the squares at Minimal. */
export const GROUND_COARSENESS: Record<TierName, number> = { full: 1, light: 1.5, minimal: 2 };

/** How many trees out of every `of` that lie beyond the walkable area each tier draws. */
export const FAR_TREES_KEPT: Record<TierName, readonly [kept: number, of: number]> = { full: [1, 1], light: [2, 3], minimal: [1, 2] };

/** A tree is "near" if it is within this far of the walkable area: those are drawn at every tier, as they have colliders and frame the view. */
export const NEAR_MARGIN = 4;

/** The woodland a tier draws: all the trees the cat can reach, and a share of the far ones (an even spread, the same every time). */
export function thinTrees(trees: readonly TreeSpec[], walk: Bounds, tier: TierName): TreeSpec[] {
  const [kept, of] = FAR_TREES_KEPT[tier];
  if (kept >= of) return [...trees];
  let far = 0;
  return trees.filter((t) => {
    const [x, , z] = t.position;
    const near = x > walk.minX - NEAR_MARGIN && x < walk.maxX + NEAR_MARGIN && z > walk.minZ - NEAR_MARGIN && z < walk.maxZ + NEAR_MARGIN;
    if (near) return true;
    return far++ % of < kept;
  });
}

/** The animals a tier draws: each little flock is smaller at the cheaper tiers (never fewer than one). */
export function thinCreatures(creatures: readonly CreatureSpec[], tier: TierSpec): CreatureSpec[] {
  if (tier.particleScale >= 1) return [...creatures];
  return creatures.map((c) => ({ ...c, count: Math.max(1, Math.round(c.count * Math.max(0.5, tier.particleScale * 2))) }));
}

/** The ground coarseness a tier asks for. */
export const coarsenessFor = (tier: TierName): number => GROUND_COARSENESS[tier];
