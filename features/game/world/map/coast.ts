// The seaside things of a map (piers, lighthouses, palms, small decorations, boats, animals): placing them on the ground
// and finding what is solid about them. The drawing is in world/coast-geometry.ts and world/coast-meshes.tsx.
import type { Collider } from "../../player/colliders";
import type { CoastData, CollectibleSpec, CreatureSpec, DecorSpec, DockSpec, FishingBoatSpec, LighthouseSpec, NpcSpec, PalmSpec } from "./map-schema";

/** A seaside thing with the height of the ground (or water) it stands on. */
type Based<T extends { position: readonly number[] }> = Omit<T, "position"> & { position: [number, number, number] };

export interface CoastSpecs {
  docks: Based<DockSpec>[];
  lighthouses: Based<LighthouseSpec>[];
  palms: PalmSpec[];
  decor: DecorSpec[];
  boats: FishingBoatSpec[];
  creatures: CreatureSpec[];
  npcs: NpcSpec[];
  collectibles: CollectibleSpec[];
}

export const NO_COAST: CoastSpecs = { docks: [], lighthouses: [], palms: [], decor: [], boats: [], creatures: [], npcs: [], collectibles: [] };

/** The footprint of a pier's planks. */
export function dockFootprint(d: Pick<DockSpec, "position" | "axis" | "length" | "width">): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const [x, z] = d.position;
  const hx = d.axis === "x" ? d.length / 2 : d.width / 2;
  const hz = d.axis === "x" ? d.width / 2 : d.length / 2;
  return { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
}

/** Places the seaside things of a map on the ground: `baseAt` is the height of the ground (0 on the water) at a spot. */
export function placeCoast(data: CoastData, baseAt: (x: number, z: number) => number): CoastSpecs {
  const lift = <T extends { position: readonly [number, number] }>(list: readonly T[]): Based<T>[] =>
    list.map((p) => ({ ...p, position: [p.position[0], baseAt(p.position[0], p.position[1]), p.position[1]] as [number, number, number] }));
  const onGround = <T extends { position: readonly [number, number, number] }>(list: readonly T[]): T[] => list.map((p) => ({ ...p, position: [p.position[0], p.position[1] + baseAt(p.position[0], p.position[2]), p.position[2]] as [number, number, number] }));
  return { docks: lift(data.docks), lighthouses: lift(data.lighthouses), palms: onGround(data.palms), decor: onGround(data.decor), boats: data.boats.map((b) => ({ ...b })), creatures: onGround(data.creatures), npcs: onGround(data.npcs), collectibles: onGround(data.collectibles) };
}

/** What the cat bumps into: a pier is a floor to walk on, the lighthouse and a palm's trunk are solid, some of the small things are low. */
export function coastColliders(coast: CoastSpecs): Collider[] {
  const out: Collider[] = [];
  coast.docks.forEach((d, i) => {
    const f = dockFootprint({ position: [d.position[0], d.position[2]], axis: d.axis, length: d.length, width: d.width });
    out.push({ kind: "box", id: `dock-${i}`, x: (f.minX + f.maxX) / 2, z: (f.minZ + f.maxZ) / 2, hx: (f.maxX - f.minX) / 2, hz: (f.maxZ - f.minZ) / 2, height: d.position[1] + d.height });
  });
  coast.lighthouses.forEach((l, i) => out.push({ kind: "circle", id: `lighthouse-${i}`, x: l.position[0], z: l.position[2], r: 1.05 * l.scale }));
  coast.palms.forEach((p, i) => out.push({ kind: "circle", id: `palm-${i}`, x: p.position[0], z: p.position[2], r: 0.16 * p.scale }));
  coast.npcs.forEach((n, i) => out.push({ kind: "circle", id: `npc-${i}`, x: n.position[0], z: n.position[2], r: 0.24 * n.scale }));
  coast.decor.forEach((d, i) => {
    const [x, y, z] = d.position;
    const turned = Math.abs(Math.sin(d.rotationY)) > 0.7;
    const box = (hx: number, hz: number, height: number): Collider => ({ kind: "box", id: `decor-${i}`, x, z, hx: (turned ? hz : hx) * d.scale, hz: (turned ? hx : hz) * d.scale, height: y + height * d.scale });
    const round = (r: number, height: number): Collider => ({ kind: "circle", id: `decor-${i}`, x, z, r: r * d.scale, height: y + height * d.scale });
    switch (d.kind) {
      case "lounger": out.push(box(0.3, 0.8, 0.3)); break;
      case "rowboat": out.push(box(1.0, 0.45, 0.5)); break;
      case "fishrack": out.push(box(0.9, 0.2, 0.9)); break;
      case "sandcastle": out.push(round(0.3, 0.3)); break;
      case "basket": out.push(round(0.2, 0.28)); break;
      case "crabpot": out.push(round(0.25, 0.4)); break;
      case "buoy": out.push(round(0.18, 0.4)); break;
      case "anchor": out.push(round(0.2, 0.4)); break;
      case "treasure": out.push(round(0.25, 0.3)); break;
      case "counter": out.push(box(1.25, 0.35, 0.95)); break;
      case "shelf": out.push(box(0.85, 0.22, 1.6)); break;
      case "rodrack": out.push(box(0.75, 0.15, 1.4)); break;
      case "lens": out.push(round(0.6, 1.5)); break;
      case "crystal": out.push(round(0.3, 0.9)); break;
      default: break;
    }
  });
  return out;
}
