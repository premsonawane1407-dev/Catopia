// Where a rowed boat may float: open water inside the bounds of the ride, clear of the piers, the moored buoys and the other boats. Used by
// the player rig (to row) and by the tests (to check the whole bay can be rowed).
import { dockFootprint } from "./map/coast";
import type { LoadedMap } from "./map/load-map";
import type { Bounds } from "../player/colliders";
import { surfaceAt } from "./map/terrain";
import type { Passable } from "./boat-motion";

/** How far a boat keeps from a pier's edge, a buoy and another boat. */
export const PIER_MARGIN = 0.55;
export const BUOY_MARGIN = 0.55;
export const BOAT_MARGIN = 1.1;

export function boatPassable(map: LoadedMap, bounds: Bounds, ownBoat?: string): Passable {
  const docks = map.coast.docks.map((d) => dockFootprint({ position: [d.position[0], d.position[2]], axis: d.axis, length: d.length, width: d.width }));
  const buoys = map.coast.decor.filter((d) => d.kind === "buoy").map((d) => ({ x: d.position[0], z: d.position[2] }));
  // The other boats stay where they are moored; the one being rowed is not an obstacle to itself.
  const boats = map.coast.boats.filter((b) => b.id !== ownBoat).map((b) => ({ x: b.position[0], z: b.position[2], r: BOAT_MARGIN * b.scale }));
  return (x, z) =>
    x > bounds.minX &&
    x < bounds.maxX &&
    z > bounds.minZ &&
    z < bounds.maxZ &&
    surfaceAt(map.terrainGrid, x, z) === "water" &&
    !docks.some((d) => x > d.minX - PIER_MARGIN && x < d.maxX + PIER_MARGIN && z > d.minZ - PIER_MARGIN && z < d.maxZ + PIER_MARGIN) &&
    !buoys.some((b) => Math.hypot(x - b.x, z - b.z) < BUOY_MARGIN) &&
    !boats.some((b) => Math.hypot(x - b.x, z - b.z) < b.r);
}
