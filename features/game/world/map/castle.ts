// The castle of a map (Gloomwhisk): placing its towers, walls, halls, gate, chapel, gravestones, gargoyles and dead trees on the ground, and
// finding what is solid about them. The drawing is in world/castle-geometry.ts and world/castle-meshes.tsx.
import type { Collider } from "../../player/colliders";
import type { ScatterSpec, BalustradeSpec, BrazierSpec, CastleData, CottageSpec, CastleChapelSpec, CastleGateSpec, CastleKeepSpec, CastleTowerSpec, CastleWallSpec, DeadTreeSpec, GargoyleSpec, GravestoneSpec } from "./map-schema";

/** A castle thing with the height of the ground it stands on. */
type Based<T extends { position: readonly number[] }> = Omit<T, "position"> & { position: [number, number, number] };
type WallBased = Omit<CastleWallSpec, "from" | "to"> & { from: [number, number]; to: [number, number]; base: number };
type BalustradeBased = Omit<BalustradeSpec, "from" | "to"> & { from: [number, number]; to: [number, number]; base: number };

/** One small thing lying on the ground (a leaf, a stone, a tuft, a crack, a patch of moss, a scrap). */
export interface Litter {
  kind: ScatterKind;
  position: [number, number, number];
  rotationY: number;
  scale: number;
  seed: number;
}
export type ScatterKind = ScatterSpec["kinds"][number];

export interface CastleSpecs {
  towers: Based<CastleTowerSpec>[];
  walls: WallBased[];
  keeps: Based<CastleKeepSpec>[];
  gates: Based<CastleGateSpec>[];
  chapels: Based<CastleChapelSpec>[];
  gravestones: Based<GravestoneSpec>[];
  gargoyles: Based<GargoyleSpec>[];
  deadTrees: Based<DeadTreeSpec>[];
  braziers: Based<BrazierSpec>[];
  cottages: Based<CottageSpec>[];
  balustrades: BalustradeBased[];
  litter: Litter[];
}

export const NO_CASTLE: CastleSpecs = { towers: [], walls: [], keeps: [], gates: [], chapels: [], gravestones: [], gargoyles: [], deadTrees: [], braziers: [], cottages: [], balustrades: [], litter: [] };

/** How far each side of a gate's opening the masses reach, and how wide the turrets that stand on them are. */
export const GATE_MASS = 3.2;

/** Whether there is anything to draw. */
export const hasCastle = (c: CastleSpecs): boolean => Object.values(c).some((list) => list.length > 0);

/** Places the castle things of a map on the ground: `baseAt` is the height of the ground at a spot. A wall stands on the highest ground under it. */
export function placeCastle(data: CastleData, baseAt: (x: number, z: number) => number, surfaceOf: (x: number, z: number) => string = () => "grass"): CastleSpecs {
  const lift = <T extends { position: readonly [number, number] }>(list: readonly T[]): Based<T>[] => list.map((p) => ({ ...p, position: [p.position[0], baseAt(p.position[0], p.position[1]), p.position[1]] as [number, number, number] }));
  const walls: WallBased[] = data.walls.map((w) => {
    const n = 8;
    let base = 0;
    for (let i = 0; i <= n; i++) base = Math.max(base, baseAt(w.from[0] + ((w.to[0] - w.from[0]) * i) / n, w.from[1] + ((w.to[1] - w.from[1]) * i) / n));
    return { ...w, from: [w.from[0], w.from[1]], to: [w.to[0], w.to[1]], base };
  });
  const balustrades: BalustradeBased[] = data.balustrades.map((b) => {
    let base = 0;
    for (let i = 0; i <= 4; i++) base = Math.max(base, baseAt(b.from[0] + ((b.to[0] - b.from[0]) * i) / 4, b.from[1] + ((b.to[1] - b.from[1]) * i) / 4));
    return { ...b, from: [b.from[0], b.from[1]], to: [b.to[0], b.to[1]], base };
  });
  return { towers: lift(data.towers), walls, keeps: lift(data.keeps), gates: lift(data.gates), chapels: lift(data.chapels), gravestones: lift(data.gravestones), gargoyles: lift(data.gargoyles), deadTrees: lift(data.deadTrees), braziers: lift(data.braziers), cottages: lift(data.cottages), balustrades, litter: scatterLitter(data.scatter, baseAt, surfaceOf) };
}

const HARD = ["paving", "cobbles", "dirt", "road"];
const SOFT = ["grass", "dirt", "bed"];
/** The kinds of ground each kind of small thing may lie on. */
export const KIND_GROUND: Record<ScatterKind, string[]> = { leaf: ["paving", "cobbles", "dirt", "road", "grass", "bed"], stone: ["paving", "cobbles", "dirt", "road", "grass", "bed"], scrap: HARD, crack: HARD, moss: ["paving", "cobbles"], tuft: SOFT };

/** Spreads each scatter over its disc (the same every time): points are kept off water and put on the ground there. */
export function scatterLitter(scatter: CastleData["scatter"], baseAt: (x: number, z: number) => number, surfaceOf: (x: number, z: number) => string): Litter[] {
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
      // Every kind belongs on some ground: cracks and moss on stone and earth, tufts on grass and earth; nothing in water.
      const surface = surfaceOf(x, z);
      if (surface === "water" || !KIND_GROUND[kind].includes(surface)) continue;
      out.push({ kind, position: [x, baseAt(x, z), z], rotationY, scale, seed });
    }
  }
  return out;
}

/** Where a wall's solid body lies: the box around it (its thickness across, its length along). */
export function wallBox(w: Pick<CastleWallSpec, "from" | "to" | "thickness">): { x: number; z: number; hx: number; hz: number } {
  const alongX = w.from[1] === w.to[1];
  const half = w.thickness / 2;
  return alongX
    ? { x: (w.from[0] + w.to[0]) / 2, z: w.from[1], hx: Math.abs(w.to[0] - w.from[0]) / 2, hz: half }
    : { x: w.from[0], z: (w.from[1] + w.to[1]) / 2, hx: half, hz: Math.abs(w.to[1] - w.from[1]) / 2 };
}

/**
 * The pieces of a wall that stand, in 0..1 along its length: the whole of it, or the parts either side of a gap. A broken wall's gap is
 * walkable (the rubble in it is low).
 */
export function wallStretches(w: Pick<CastleWallSpec, "broken">): [number, number][] {
  if (!w.broken) return [[0, 1]];
  const [a, b] = [Math.min(...w.broken), Math.max(...w.broken)];
  return ([[0, a], [b, 1]] as [number, number][]).filter(([s, e]) => e - s > 0.001);
}

/** What the cat bumps into: tower shafts, walls (a broken wall has a gap), the halls, the two masses of a gate (not the opening), the chapel, gravestones and trunks. */
export function castleColliders(castle: CastleSpecs): Collider[] {
  const out: Collider[] = [];
  castle.towers.forEach((t, i) => out.push({ kind: "circle", id: `tower-${i}`, x: t.position[0], z: t.position[2], r: t.radius, height: t.position[1] + t.height }));
  castle.walls.forEach((w, i) => {
    wallStretches(w).forEach(([s, e], k) => {
      const f = { from: [w.from[0] + (w.to[0] - w.from[0]) * s, w.from[1] + (w.to[1] - w.from[1]) * s] as [number, number], to: [w.from[0] + (w.to[0] - w.from[0]) * e, w.from[1] + (w.to[1] - w.from[1]) * e] as [number, number], thickness: w.thickness };
      const b = wallBox(f);
      out.push({ kind: "box", id: `wall-${i}-${k}`, x: b.x, z: b.z, hx: b.hx, hz: b.hz, height: w.base + w.height });
    });
  });
  castle.keeps.forEach((k, i) => out.push({ kind: "box", id: `keep-${i}`, x: k.position[0], z: k.position[2], hx: k.size[0] / 2, hz: k.size[1] / 2, height: k.position[1] + k.height }));
  castle.gates.forEach((g, i) => {
    const edge = g.opening / 2;
    for (const [side, name] of [[-1, "l"], [1, "r"]] as const) {
      out.push({ kind: "box", id: `gate-${i}${name}`, x: g.position[0] + side * (edge + GATE_MASS / 2), z: g.position[2], hx: GATE_MASS / 2, hz: g.depth / 2, height: g.position[1] + g.height });
    }
  });
  castle.chapels.forEach((c, i) => out.push({ kind: "box", id: `chapel-${i}`, x: c.position[0], z: c.position[2], hx: 2.4, hz: 3.0, height: c.position[1] + 4 }));
  castle.gravestones.forEach((g, i) => out.push({ kind: "circle", id: `grave-${i}`, x: g.position[0], z: g.position[2], r: g.kind === "cross" ? 0.18 : 0.24, height: g.position[1] + 0.9 }));
  castle.deadTrees.forEach((t, i) => out.push({ kind: "circle", id: `deadtree-${i}`, x: t.position[0], z: t.position[2], r: 0.28 * t.scale, height: t.position[1] + 3 * t.scale }));
  castle.cottages.forEach((c, i) => out.push({ kind: "box", id: `cottage-${i}`, x: c.position[0], z: c.position[2], hx: c.size[0] / 2, hz: c.size[1] / 2, height: c.position[1] + c.height + 1.5 }));
  castle.balustrades.forEach((b, i) => {
    const alongX = b.from[1] === b.to[1];
    out.push(
      alongX
        ? { kind: "box", id: `balustrade-${i}`, x: (b.from[0] + b.to[0]) / 2, z: b.from[1], hx: Math.abs(b.to[0] - b.from[0]) / 2 + 0.12, hz: 0.14, height: b.base + b.height }
        : { kind: "box", id: `balustrade-${i}`, x: b.from[0], z: (b.from[1] + b.to[1]) / 2, hx: 0.14, hz: Math.abs(b.to[1] - b.from[1]) / 2 + 0.12, height: b.base + b.height },
    );
  });
  castle.braziers.forEach((b, i) => out.push({ kind: "circle", id: `brazier-${i}`, x: b.position[0], z: b.position[2], r: 0.5 * b.scale, height: b.position[1] + 1.1 * b.scale }));
  return out;
}
