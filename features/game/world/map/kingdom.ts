// The Forgotten Kingdom of a map: its castle's outside and its throne hall placed on the ground, and the litter lying about them. The layout
// (every tower, flame, window...) is in world/kingdom/layout.ts; the drawing is in world/kingdom/.
import { gateLayout, hallLayout, type GateLayout, type HallLayout } from "../kingdom/layout";
import type { Collider } from "../../player/colliders";
import type { KingdomData, ScatterSpec } from "./map-schema";

/** One small thing lying on the ground (a leaf, a stone, a tuft, a crack, a patch of moss, a scrap). */
export interface Litter {
  kind: ScatterKind;
  position: [number, number, number];
  rotationY: number;
  scale: number;
  seed: number;
}
export type ScatterKind = ScatterSpec["kinds"][number];

export interface KingdomSpecs {
  gate: GateLayout | null;
  hall: HallLayout | null;
  litter: Litter[];
}

export const NO_KINGDOM: KingdomSpecs = { gate: null, hall: null, litter: [] };

/** Whether there is anything to draw. */
export const hasKingdom = (k: KingdomSpecs): boolean => k.gate !== null || k.hall !== null || k.litter.length > 0;

/** Places the kingdom of a map on the ground: `baseAt` is the height of the ground at a spot. */
export function placeKingdom(data: KingdomData, baseAt: (x: number, z: number) => number, surfaceOf: (x: number, z: number) => string = () => "grass"): KingdomSpecs {
  const gate = data.gate ? gateLayout(data.gate.position, baseAt(data.gate.position[0], data.gate.position[1]), data.gate.seed) : null;
  const hall = data.hall ? hallLayout(data.hall.seed, [data.hall.position[0], baseAt(data.hall.position[0], data.hall.position[1]), data.hall.position[1]]) : null;
  return { gate, hall, litter: scatterLitter(data.scatter, baseAt, surfaceOf) };
}

const HARD = ["paving", "cobbles", "dirt", "road"];
const SOFT = ["grass", "dirt", "bed"];
/** The kinds of ground each kind of small thing may lie on. */
export const KIND_GROUND: Record<ScatterKind, string[]> = { leaf: ["paving", "cobbles", "dirt", "road", "grass", "bed"], stone: ["paving", "cobbles", "dirt", "road", "grass", "bed"], scrap: HARD, crack: HARD, moss: ["paving", "cobbles"], tuft: SOFT };

/** Spreads each scatter over its disc (the same every time): points are kept off water and put on the ground there. */
export function scatterLitter(scatter: KingdomData["scatter"], baseAt: (x: number, z: number) => number, surfaceOf: (x: number, z: number) => string): Litter[] {
  const out: Litter[] = [];
  for (const s of scatter) {
    let state = s.seed * 7919 + 13;
    const rand = () => {
      state = (state * 9301 + 49297) % 233280;
      return state / 233280;
    };
    for (let i = 0; i < s.count; i++) {
      // An even spread over the disc, heavier toward the middle so a patch has a heart and a ragged edge.
      const a = rand() * Math.PI * 2;
      const r = s.radius * Math.pow(rand(), 0.7);
      const x = s.center[0] + Math.cos(a) * r;
      const z = s.center[1] + Math.sin(a) * r;
      const kind = s.kinds[Math.floor(rand() * s.kinds.length)];
      const rotationY = rand() * Math.PI * 2;
      const scale = 0.7 + rand() * 0.7;
      const seed = Math.floor(rand() * 1e6);
      const surface = surfaceOf(x, z);
      if (surface === "water" || !KIND_GROUND[kind].includes(surface)) continue;
      out.push({ kind, position: [x, baseAt(x, z), z], rotationY, scale, seed });
    }
  }
  return out;
}

/** What the cat bumps into: the castle's towers, walls, keep, parapets, statues and torch stands, and the hall's pillars, throne, knights and braziers. */
export function kingdomColliders(k: KingdomSpecs): Collider[] {
  return [...(k.gate?.colliders ?? []), ...(k.hall?.colliders ?? [])];
}
