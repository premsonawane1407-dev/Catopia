// Every area of the world, by id. The game opens on one of them and the cat can leave by a way out (an interaction
// of the kind "travel") to another. A region is loaded once, the first time it is asked for.
import { loadMap, type LoadedMap } from "./load-map";
import street from "./maps/market-street.json";
import meowshore from "./maps/meowshore-beach.json";
import fishingShop from "./maps/fishing-shop.json";
import lighthouseTower from "./maps/lighthouse-tower.json";
import seaCave from "./maps/sea-cave.json";
import gloomwhisk from "./maps/gloomwhisk-castle.json";
import pawsfield from "./maps/pawsfield.json";

/** The region the game opens on. */
export const START_REGION = "pawsfield";

const SOURCES: Record<string, unknown> = { "market-street": street, "meowshore-beach": meowshore, "fishing-shop": fishingShop, "lighthouse-tower": lighthouseTower, "sea-cave": seaCave, "gloomwhisk-castle": gloomwhisk, pawsfield };
const loaded = new Map<string, LoadedMap>();


/** The ids of every region the game has. */
export const REGION_IDS = Object.keys(SOURCES);

export function isRegionId(id: string | null | undefined): id is string {
  return id !== null && id !== undefined && Object.prototype.hasOwnProperty.call(SOURCES, id);
}

/** The loaded map of a region (built on first use, once for each coarseness of ground that is asked for). */
export function regionMap(id: string, coarseness = 1): LoadedMap {
  const key = `${id}@${coarseness}`;
  const known = loaded.get(key);
  if (known) return known;
  if (!isRegionId(id)) throw new Error(`there is no region called "${id}"`);
  const map = loadMap(SOURCES[id], coarseness);
  loaded.set(key, map);
  return map;
}
