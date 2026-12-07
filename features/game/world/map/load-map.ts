// Turns a map document into what the game runs on. `loadMap` checks the document against the schema, then
// checks the things a schema cannot (the spawn is not inside a wall, every interaction can be reached, the
// watcher's window exists, ...), and builds the placements, windows, lights, colliders and interactions.
// It throws a `MapError` listing every problem found, so a bad map fails on load with a readable message and
// never half-loads.
import type { Bounds, Collider } from "../../player/colliders";
import type { Interactable } from "../../player/interactions";
import type { Placement } from "../static-batch";
import type { Vec3 } from "../stage-constants";
import { buildHouse, type WindowSpec } from "./build-house";
import { BARREL, BICYCLE, BUSH, CHAIR, CHALKBOARD, NOTICE_BOARD, SIGNPOST, TREE_TRUNK, CRATE_RADIUS_PER_SIZE, HOUSE_HEIGHT, LAMP_POST, PIECE_PROFILES, POT, TABLE, UMBRELLA_POLE } from "./collision-profiles";
import { heightAt, heightColliders, rasterizeTerrain, shoreDistances, surfaceAt, waterColliders, type TerrainGrid } from "./terrain";
import { deckHeight } from "../stone-geometry";
import { isItemId } from "../../progress/items";
import { kingdomColliders, placeKingdom, type KingdomSpecs } from "./kingdom";
import { coastColliders, dockFootprint, placeCoast, type CoastSpecs } from "./coast";
import { mapSchema, type AwningSpec, type BarrelSpec, type BuntingString, type BalconySpec, type BicycleSpec, type BoatSpec, type ReedSpec, type RockSpec, type LilySpec, type PostSpec, type NoticeBoardSpec, type SignpostSpec, type BridgeSpec, type DormerSpec, type IvySpec, type SignSpec, type TreeSpec, type ChairSpec, type ChalkboardSpec, type CrateSpec, type FlowerClusterSpec, type StatueSpec, type TableSpec, type UmbrellaSpec, type MapCamera, type MapData, type PlanterSpec, type PosterSpec, type PotSpec, type ProduceSpec } from "./map-schema";

export class MapError extends Error {
  constructor(
    readonly mapId: string,
    readonly problems: readonly string[],
  ) {
    super(`Map "${mapId}" is not valid:\n- ${problems.join("\n- ")}`);
    this.name = "MapError";
  }
}

/** Soft light halos. `kind` decides how bright they are for the time of day. */
export interface GlowSpec {
  position: Vec3;
  size: number;
  kind: "lamp" | "far" | "foreground";
}

export interface PropSpecs {
  crates: readonly CrateSpec[];
  barrels: readonly BarrelSpec[];
  produce: readonly ProduceSpec[];
  pots: readonly PotSpec[];
  awnings: readonly AwningSpec[];
  planters: readonly PlanterSpec[];
  tables: readonly TableSpec[];
  chairs: readonly ChairSpec[];
  umbrellas: readonly UmbrellaSpec[];
  chalkboards: readonly ChalkboardSpec[];
  statues: readonly StatueSpec[];
  flowers: readonly FlowerClusterSpec[];
  trees: readonly TreeSpec[];
  noticeBoards: readonly NoticeBoardSpec[];
  signposts: readonly SignpostSpec[];
  bicycles: readonly BicycleSpec[];
  dormers: readonly DormerSpec[];
  balconies: readonly BalconySpec[];
  ivy: readonly IvySpec[];
  bridges: readonly BridgeSpec[];
  boats: readonly BoatSpec[];
  reeds: readonly ReedSpec[];
  rocks: readonly RockSpec[];
  lilies: readonly LilySpec[];
  posts: readonly PostSpec[];
}

/** Where a window's sill is, within its floor, for each kind of window (the flower box sits just under it). */
const SILL_Y: Record<"a" | "b" | "s", number> = { a: 0.38, b: 0.42, s: 0.45 };

export interface LoadedMap {
  id: string;
  name: string;
  /** True for an invented or approximate place: the game must say so wherever it names the area. */
  sample: boolean;
  camera: MapCamera;
  terrain: MapData["terrain"];
  /** The ground as a grid of surfaces (what the ground shader draws and the water walls come from). */
  terrainGrid: TerrainGrid;
  walkBounds: Bounds;
  /** Where the cat starts. `walkIn` is set when it arrived through a way it walked, so it keeps walking a few steps into the new place. */
  spawn: { x: number; z: number; direction: number; walkIn?: boolean };
  /** Every model piece, then the two halves of it. Framing pieces ride with the camera. */
  placements: Placement[];
  worldPlacements: Placement[];
  framingPlacements: Placement[];
  windows: WindowSpec[];
  /** The lamp heads: real point lights (as many as the quality tier allows) and glow halos. */
  lamps: Vec3[];
  glows: GlowSpec[];
  worldGlows: GlowSpec[];
  framingGlows: GlowSpec[];
  worldProps: PropSpecs;
  framingProps: PropSpecs;
  bunting: BuntingString[];
  posters: PosterSpec[];
  sign: Vec3 | null;
  /** More hanging shop signs, each with its picture. */
  signs: { position: Vec3; kind: SignSpec["kind"] }[];
  colliders: Collider[];
  interactables: Interactable[];
  /** Piers, lighthouses, palms, seaside decorations, boats and animals. */
  coast: CoastSpecs;
  /** The Forgotten Kingdom: the castle's outside and the throne hall, laid out and placed on the ground. */
  kingdom: KingdomSpecs;
  /** How far a spot is from the other side of the shore (water to land, land to water), in world units, up to ten; for the sound of the sea. */
  shoreAt: (x: number, z: number) => number;
  /** How the place is lit and what it sounds like. */
  mood: MapData["mood"];
  ambience: MapData["ambience"];
}

const inside = (b: Bounds, x: number, z: number) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
const hits = (c: Collider, x: number, z: number) => (c.kind === "box" ? Math.abs(x - c.x) <= c.hx && Math.abs(z - c.z) <= c.hz : Math.hypot(x - c.x, z - c.z) <= c.r);

/** The solid things of a map, on the ground plane: houses, solid pieces, lamp posts, props and any extra colliders. */
export function buildColliders(data: MapData, grid: TerrainGrid): Collider[] {
  const bounds = data.walkBounds;
  // Everything stands on the ground under it: its height is measured from there, and a collider's top is a height above the base level.
  const base = (x: number, z: number) => heightAt(grid, x, z);
  const out: Collider[] = [];
  // Things far from the walkable strip are out of reach and are left out.
  const near = (x: number, z: number, margin = 1) => z <= bounds.maxZ + margin && z >= bounds.minZ - margin - 3 && x >= bounds.minX - 1 && x <= bounds.maxX + 1;

  data.houses.forEach((h, i) => {
    const z1 = h.zFront + 0.5;
    const z0 = h.zFront - h.depth + 0.5;
    if (z1 < bounds.minZ - 0.5) return;
    out.push({ kind: "box", id: `house-${i}`, x: h.x0 + (h.cols - 1) / 2, z: (z0 + z1) / 2, hx: h.cols / 2, hz: (z1 - z0) / 2, height: base(h.x0 + (h.cols - 1) / 2, (z0 + z1) / 2) + HOUSE_HEIGHT });
  });

  for (const p of data.pieces) {
    const profile = PIECE_PROFILES[p.piece];
    if (!profile || profile.shape !== "box" || p.layer === "framing" || p.solid === false) continue;
    const [x, , z] = p.position;
    if (!near(x, z)) continue;
    const scale = typeof p.scale === "number" ? p.scale : 1;
    const quarter = Math.abs(Math.round(((p.rotationY ?? 0) / (Math.PI / 2)) % 2)) === 1;
    let hx = quarter ? profile.half[1] : profile.half[0];
    let hz = quarter ? profile.half[0] : profile.half[1];
    // A tilted piece covers a little more than its straight footprint.
    const tilt = Math.abs((p.rotationY ?? 0) % (Math.PI / 2));
    const grow = 1 + 0.35 * Math.min(tilt, Math.PI / 2 - tilt);
    hx *= grow * scale;
    hz *= grow * scale;
    out.push({ kind: "box", id: `${p.piece}@${x},${z}`, x, z, hx, hz, height: base(x, z) + profile.height });
  }

  data.lamps.forEach((l, i) => {
    if (near(l.head[0], l.head[2])) out.push({ kind: "circle", id: `lamp-${i}`, x: l.head[0], z: l.head[2], r: LAMP_POST.shape === "circle" ? LAMP_POST.radius : 0.11, height: base(l.head[0], l.head[2]) + LAMP_POST.height });
  });
  data.props.crates.forEach((c, i) => {
    if (c.layer !== "framing" && near(c.position[0], c.position[2])) out.push({ kind: "circle", id: `crate-${i}`, x: c.position[0], z: c.position[2], r: c.size * CRATE_RADIUS_PER_SIZE, height: base(c.position[0], c.position[2]) + c.position[1] + c.size });
  });
  data.props.barrels.forEach((b, i) => {
    if (b.layer !== "framing" && near(b.position[0], b.position[2])) out.push({ kind: "circle", id: `barrel-${i}`, x: b.position[0], z: b.position[2], r: BARREL.radius * b.scale, height: base(b.position[0], b.position[2]) + BARREL.height * b.scale });
  });
  data.props.pots.forEach((p, i) => {
    if (p.layer !== "framing" && near(p.position[0], p.position[2])) out.push({ kind: "circle", id: `pot-${i}`, x: p.position[0], z: p.position[2], r: POT.radius, height: base(p.position[0], p.position[2]) + POT.height });
  });
  data.props.trees.forEach((t, i) => {
    if (!near(t.position[0], t.position[2], 0.5)) return;
    const bush = t.kind === "bush" || t.kind === "flowering";
    const r = (bush ? BUSH.radius : TREE_TRUNK.radius) * t.scale;
    out.push({ kind: "circle", id: `${bush ? "bush" : "tree"}-${i}`, x: t.position[0], z: t.position[2], r, height: base(t.position[0], t.position[2]) + (bush ? BUSH.height * t.scale : TREE_TRUNK.height) });
  });
  // A turned box: a quarter turn swaps its two half-sizes.
  const turned = (rotationY: number | undefined, hx: number, hz: number): [number, number] => (Math.abs(Math.sin(rotationY ?? 0)) > 0.7 ? [hz, hx] : [hx, hz]);
  data.props.noticeBoards.forEach((b, i) => {
    const [hx, hz] = turned(b.rotationY, NOTICE_BOARD.hx, NOTICE_BOARD.hz);
    out.push({ kind: "box", id: `notice-board-${i}`, x: b.position[0], z: b.position[2], hx, hz, height: base(b.position[0], b.position[2]) + NOTICE_BOARD.height });
  });
  data.props.signposts.forEach((s, i) => {
    out.push({ kind: "circle", id: `signpost-${i}`, x: s.position[0], z: s.position[2], r: SIGNPOST.radius, height: base(s.position[0], s.position[2]) + SIGNPOST.height });
  });
  data.props.bicycles.forEach((b, i) => {
    const [hx, hz] = turned(b.rotationY, BICYCLE.hx, BICYCLE.hz);
    out.push({ kind: "box", id: `bicycle-${i}`, x: b.position[0], z: b.position[2], hx, hz, height: base(b.position[0], b.position[2]) + BICYCLE.height });
  });
  data.props.tables.forEach((t, i) => {
    if (near(t.position[0], t.position[2])) out.push({ kind: "circle", id: `table-${i}`, x: t.position[0], z: t.position[2], r: t.radius, height: base(t.position[0], t.position[2]) + TABLE.height });
  });
  data.props.chairs.forEach((c, i) => {
    if (near(c.position[0], c.position[2])) out.push({ kind: "circle", id: `chair-${i}`, x: c.position[0], z: c.position[2], r: CHAIR.radius, height: base(c.position[0], c.position[2]) + CHAIR.height });
  });
  data.props.umbrellas.forEach((u, i) => {
    if (near(u.position[0], u.position[2])) out.push({ kind: "circle", id: `umbrella-${i}`, x: u.position[0], z: u.position[2], r: UMBRELLA_POLE.radius, height: base(u.position[0], u.position[2]) + UMBRELLA_POLE.height });
  });
  data.props.chalkboards.forEach((c, i) => {
    if (near(c.position[0], c.position[2])) out.push({ kind: "circle", id: `chalkboard-${i}`, x: c.position[0], z: c.position[2], r: CHALKBOARD.radius, height: base(c.position[0], c.position[2]) + CHALKBOARD.height });
  });
  for (const p of data.pieces) {
    const profile = PIECE_PROFILES[p.piece];
    if (!profile || profile.shape !== "circle" || p.solid === false) continue;
    const scale = typeof p.scale === "number" ? p.scale : 1;
    if (near(p.position[0], p.position[2], 0.3)) out.push({ kind: "circle", id: `${p.piece}@${p.position[0]},${p.position[2]}`, x: p.position[0], z: p.position[2], r: profile.radius * scale, height: base(p.position[0], p.position[2]) + profile.height });
  }
  out.push(...data.colliders);
  return out;
}

/** The footprint of a bridge's roadway (between its parapets), as a rectangle. */
export function bridgeWalkway(b: BridgeSpec): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const half = b.width / 2 - 0.3;
  const [x, , z] = b.position;
  return b.axis === "x" ? { minX: x - b.length / 2, maxX: x + b.length / 2, minZ: z - half, maxZ: z + half } : { minX: x - half, maxX: x + half, minZ: z - b.length / 2, maxZ: z + b.length / 2 };
}

/**
 * What the cat meets on a bridge: the roadway as a run of low blocks following its hump (so it is walked, a step at a time, like a
 * stair) and the two parapets as walls. Heights are measured from the water line the bridge stands on.
 */
export function bridgeColliders(b: BridgeSpec, index: number, base: number): Collider[] {
  const out: Collider[] = [];
  const [x, , z] = b.position;
  const slice = 0.25;
  const half = b.width / 2 - 0.3;
  const count = Math.max(1, Math.round(b.length / slice));
  const sliceLength = b.length / count;
  for (let i = 0; i < count; i++) {
    const along = -b.length / 2 + (i + 0.5) * sliceLength;
    const height = base + deckHeight(along, b.length, b.endHeight, b.midHeight);
    out.push(b.axis === "x" ? { kind: "box", id: `bridge-${index}-deck-${i}`, x: x + along, z, hx: sliceLength / 2, hz: half, height } : { kind: "box", id: `bridge-${index}-deck-${i}`, x, z: z + along, hx: half, hz: sliceLength / 2, height });
  }
  const wall = b.width / 2 - 0.13;
  const top = base + b.midHeight + 0.8;
  for (const side of [-1, 1]) {
    out.push(b.axis === "x" ? { kind: "box", id: `bridge-${index}-parapet-${side}`, x, z: z + side * wall, hx: b.length / 2, hz: 0.13, height: top } : { kind: "box", id: `bridge-${index}-parapet-${side}`, x: x + side * wall, z, hx: 0.13, hz: b.length / 2, height: top });
  }
  return out;
}

/** The problems with a map that a schema cannot express. */
export function checkMap(data: MapData, colliders: readonly Collider[], windows: readonly WindowSpec[], grid: TerrainGrid): string[] {
  const problems: string[] = [];
  const [w, d] = data.terrain.size;
  const [cx, cz] = data.terrain.center ?? [0, 0];
  const onGround = (x: number, z: number) => Math.abs(x - cx) <= w / 2 && Math.abs(z - cz) <= d / 2;
  // Solid at a spot: a wall, or something more than half a unit above the floor there.
  const solid = (x: number, z: number) => colliders.filter((c) => c.height === undefined || c.height > heightAt(grid, x, z) + 0.5).find((c) => hits(c, x, z));

  if (!inside(data.walkBounds, data.spawn.x, data.spawn.z)) problems.push("the spawn point is outside the walkable area");
  const atSpawn = solid(data.spawn.x, data.spawn.z);
  if (atSpawn) problems.push(`the spawn point is inside "${atSpawn.id}"`);
  if (!onGround(data.walkBounds.minX, data.walkBounds.minZ) || !onGround(data.walkBounds.maxX, data.walkBounds.maxZ)) problems.push("the walkable area reaches past the terrain");

  const ids = new Set<string>();
  for (const i of data.interactables) {
    if (ids.has(i.id)) problems.push(`two interactions are called "${i.id}"`);
    ids.add(i.id);
    const at = i.approach ?? { x: i.x, z: i.z };
    if (!inside(data.walkBounds, at.x, at.z)) problems.push(`the spot for "${i.id}" is outside the walkable area`);
    const blocker = solid(at.x, at.z);
    if (blocker) problems.push(`the spot for "${i.id}" is inside "${blocker.id}"`);
    if (i.verb === "look" && !i.text) problems.push(`"${i.id}" looks at something but has no text`);
    if ((i.verb === "act") !== (i.action !== undefined)) problems.push(`"${i.id}" must have an action if and only if it is an act`);
    if (i.action?.kind === "collect" && !data.coast.collectibles.some((c) => c.id === (i.action as { id: string }).id)) problems.push(`"${i.id}" picks up something that is not in the collectibles`);
    if (i.action?.kind === "ride" && !data.coast.boats.some((b) => b.id === (i.action as { boat: string }).boat)) problems.push(`"${i.id}" rides a boat that does not exist`);
    if (i.action?.kind === "talk") for (const line of i.action.dialogue) for (const t of [...(line.when?.has ?? []), ...(line.effect?.give ?? []), ...(line.effect?.take ?? [])]) if (!isItemId(t.item)) problems.push(`"${i.id}" speaks of an item that does not exist: ${t.item}`);
    if ((i.verb === "travel") !== (i.travel !== undefined)) problems.push(`"${i.id}" must have a destination if and only if it is a way out`);
  }
  for (const c of data.coast.collectibles) {
    if (!isItemId(c.item)) problems.push(`the collectible "${c.id}" is an item that does not exist: ${c.item}`);
    if (!data.interactables.some((i) => i.action?.kind === "collect" && i.action.id === c.id)) problems.push(`the collectible "${c.id}" has no way to pick it up`);
  }
  const colliderIds = new Set<string>();
  for (const c of colliders) {
    if (colliderIds.has(c.id)) problems.push(`two colliders are called "${c.id}"`);
    colliderIds.add(c.id);
  }
  if (data.watcher && !windows.some((win) => win.x === data.watcher!.x && win.level === data.watcher!.level && win.key === data.watcher!.key)) problems.push("the watcher's window does not exist");
  for (const p of data.pieces) if (!onGround(p.position[0], p.position[2])) problems.push(`${p.piece} at ${p.position[0]},${p.position[2]} is off the terrain`);
  for (const l of data.lamps) if (!onGround(l.head[0], l.head[2])) problems.push(`a lamp at ${l.head[0]},${l.head[2]} is off the terrain`);
  if (data.camera.follow.minX > data.camera.follow.maxX) problems.push("the camera's drift area is empty");
  return problems;
}

/**
 * Builds a map from its data. `coarseness` (1 or more) makes the ground grid that much coarser, for a device that cannot afford the
 * fine one: the same map, with its shores and walls a little blockier and a fraction of the squares to build and to draw.
 */
export function loadMap(raw: unknown, coarseness = 1, ensureWayfinder = false): LoadedMap {
  const parsed = mapSchema.safeParse(raw);
  if (!parsed.success) {
    const id = typeof (raw as { id?: unknown } | null)?.id === "string" ? (raw as { id: string }).id : "unknown";
    throw new MapError(
      id,
      parsed.error.issues.map((i) => `${i.path.join(".") || "(map)"}: ${i.message}`),
    );
  }
  const coarseData = coarseness > 1 ? { ...parsed.data, terrain: { ...parsed.data.terrain, cell: +Math.min(2, parsed.data.terrain.cell * coarseness).toFixed(4) } } : parsed.data;
  const generatedWayfinder = ensureWayfinder && coarseData.props.signposts.length === 0;
  // Every area has a visible wayfinder, including compact interiors that do not have one authored in their map data.
  const signposts: SignpostSpec[] = !ensureWayfinder || coarseData.props.signposts.length ? coarseData.props.signposts : [{
    position: [
      Math.max(coarseData.walkBounds.minX + 0.65, Math.min(coarseData.walkBounds.maxX - 0.65, coarseData.spawn.x + 1.25)),
      0,
      Math.max(coarseData.walkBounds.minZ + 0.65, Math.min(coarseData.walkBounds.maxZ - 0.65, coarseData.spawn.z)),
    ],
    rotationY: 0,
    seed: 9701,
  }];
  const data = ensureWayfinder ? { ...coarseData, props: { ...coarseData.props, signposts } } : coarseData;

  const terrainGrid = rasterizeTerrain(data.terrain);
  // Heights in a map are above the ground at that spot: a house, a lamp or a crate is placed at floor level and stands on
  // whatever the terrain's height is there (things that ride with the camera, the framing layer, are not lifted).
  const baseAt = (x: number, z: number) => heightAt(terrainGrid, x, z);
  const lift = (v: Vec3, layer?: "world" | "framing"): Vec3 => (layer === "framing" ? v : [v[0], v[1] + baseAt(v[0], v[2]), v[2]]);

  const built = data.houses.map((h) => {
    const house = buildHouse(h);
    const base = baseAt(h.x0 + (h.cols - 1) / 2, h.zFront - (h.depth - 1) / 2);
    return { placements: house.placements.map((p) => ({ ...p, position: [p.position[0], p.position[1] + base, p.position[2]] as Vec3 })), windows: house.windows.map((w) => ({ ...w, base })) };
  });
  const lampPosts: Placement[] = data.lamps.map((l) => ({ piece: "lantern", position: lift([l.head[0], 0, l.head[2]]), scale: l.postScale }));
  const scenery: Placement[] = data.pieces.map((p) => ({ piece: p.piece, position: lift(p.position as Vec3, p.layer), ...(p.rotationY !== undefined ? { rotationY: p.rotationY } : {}), ...(p.scale !== undefined ? { scale: p.scale } : {}) }));
  const placements = [...built.flatMap((b) => b.placements), ...lampPosts, ...scenery];
  const framingPlacements = data.pieces.flatMap((p, i) => (p.layer === "framing" ? [scenery[i]] : []));
  const worldPlacements = [...built.flatMap((b) => b.placements), ...lampPosts, ...data.pieces.flatMap((p, i) => (p.layer === "framing" ? [] : [scenery[i]]))];

  const windows: WindowSpec[] = built.flatMap((b) => b.windows).map((w) => (data.watcher && w.x === data.watcher.x && w.level === data.watcher.level && w.key === data.watcher.key ? { ...w, cat: true } : w));

  const lamps = data.lamps.map((l) => lift(l.head as Vec3));
  const glows: GlowSpec[] = [
    ...data.lamps.map<GlowSpec>((l) => ({ position: lift(l.head as Vec3), size: l.glowSize, kind: "lamp" })),
    ...data.glows.map<GlowSpec>((g) => ({ position: g.kind === "foreground" ? (g.position as Vec3) : lift(g.position as Vec3), size: g.size, kind: g.kind })),
  ];

  // A flower box under every shuttered or glazed window of the houses that ask for them.
  const planters: PlanterSpec[] = data.props.planters.map((p) => ({ ...p, position: lift(p.position as Vec3) }));
  data.houses.forEach((h, hi) => {
    if (!h.windowBoxes) return;
    built[hi].windows.forEach((w, wi) => {
      if (w.key === "s") return;
      planters.push({ position: [w.x, (w.base ?? 0) + w.level + SILL_Y[w.key] - 0.03, w.z + 0.05], width: w.key === "a" ? 0.46 : 0.36, seed: hi * 31 + wi * 7 + 1 });
    });
  });
  // What each house asks for: dormers on the front slope, a balcony, ivy up the wall. (The house's own floor is already lifted by the ground.)
  const ROOF_RISE: Record<string, number> = { "roof-high-gable": 1.11, "roof-high": 1.14, "roof-gable": 0.57 };
  const ROOF_HEX = { terracotta: "#c8683e", slate: "#6d8499", moss: "#5e9a68", teal: "#4a9a96", mustard: "#d9a63e", coral: "#d9777a" } as const;
  const houseDormers: DormerSpec[] = [];
  const houseBalconies: BalconySpec[] = [];
  const houseIvy: IvySpec[] = [];
  data.houses.forEach((h, hi) => {
    const base = baseAt(h.x0 + (h.cols - 1) / 2, h.zFront - (h.depth - 1) / 2);
    const top = h.floors.length;
    const faceZ = h.zFront + 0.5;
    for (const col of h.dormers ?? []) {
      // The roof piece is scaled along its depth: the front eave is at the front, the ridge in the middle. A dormer sits part way up.
      const f = 0.42;
      const rise = (ROOF_RISE[h.roof] ?? 0.57) * (h.roofScaleY ?? 1.35);
      const eaveZ = h.zFront - (h.depth - 1) / 2 + h.depth / 2;
      houseDormers.push({ position: [h.x0 + col, base + top + f * rise - 0.06, eaveZ - f * (h.depth / 2)], width: 0.42, roof: ROOF_HEX[h.roofColor ?? (h.roof.startsWith("roof-high") ? "terracotta" : "moss")] });
    }
    if (h.balcony) houseBalconies.push({ position: [h.x0 + h.balcony.from - 0.5, base + h.balcony.floor - 0.02, faceZ], width: h.balcony.to - h.balcony.from + 1, depth: 0.4 });
    (h.ivy ?? []).forEach((v, vi) => houseIvy.push({ position: [h.x0 + v.col - 0.45, base, faceZ + 0.012], width: 0.9, height: v.height, seed: hi * 17 + vi * 5 + 3 }));
  });
  const liftProp = <T extends { position: [number, number, number]; layer?: "world" | "framing" }>(list: readonly T[]): T[] => list.map((p) => ({ ...p, position: lift(p.position, p.layer) }));
  const props = {
    crates: liftProp(data.props.crates),
    barrels: liftProp(data.props.barrels),
    produce: liftProp(data.props.produce),
    pots: liftProp(data.props.pots),
    awnings: liftProp(data.props.awnings),
    tables: liftProp(data.props.tables),
    chairs: liftProp(data.props.chairs),
    umbrellas: liftProp(data.props.umbrellas),
    chalkboards: liftProp(data.props.chalkboards),
    statues: liftProp(data.props.statues),
    flowers: liftProp(data.props.flowers),
    trees: liftProp(data.props.trees),
    noticeBoards: liftProp(data.props.noticeBoards),
    signposts: liftProp(data.props.signposts),
    bicycles: liftProp(data.props.bicycles),
    dormers: [...liftProp(data.props.dormers), ...houseDormers],
    balconies: [...liftProp(data.props.balconies), ...houseBalconies],
    ivy: [...liftProp(data.props.ivy), ...houseIvy],
    bridges: liftProp(data.props.bridges),
    boats: liftProp(data.props.boats),
    reeds: liftProp(data.props.reeds),
    rocks: liftProp(data.props.rocks),
    lilies: liftProp(data.props.lilies),
    posts: liftProp(data.props.posts),
  };

  const coast = placeCoast(data.coast, baseAt);
  const kingdom = placeKingdom(data.kingdom, (x, z) => heightAt(terrainGrid, x, z), (x, z) => surfaceAt(terrainGrid, x, z));
  const colliders = [
    ...buildColliders(data, terrainGrid),
    ...waterColliders(terrainGrid, [...props.bridges.map(bridgeWalkway), ...data.coast.docks.map(dockFootprint)]),
    ...heightColliders(terrainGrid),
    ...props.bridges.flatMap((b, i) => bridgeColliders(b, i, b.position[1])),
    ...coastColliders(coast),
    ...kingdomColliders(kingdom),
  ];
  const problems = checkMap(data, colliders, windows, terrainGrid);
  if (problems.length) throw new MapError(data.id, problems);

  const framing = <T extends { layer?: "world" | "framing" }>(list: readonly T[], want: boolean) => list.filter((x) => (x.layer === "framing") === want);
  return {
    id: data.id,
    name: data.name,
    sample: data.sample,
    camera: data.camera,
    terrain: data.terrain,
    terrainGrid,
    walkBounds: data.walkBounds,
    spawn: data.spawn,
    placements,
    worldPlacements,
    framingPlacements,
    windows,
    lamps,
    glows,
    worldGlows: glows.filter((g) => g.kind !== "foreground"),
    framingGlows: glows.filter((g) => g.kind === "foreground"),
    worldProps: { crates: framing(props.crates, false), barrels: framing(props.barrels, false), produce: props.produce, pots: framing(props.pots, false), awnings: framing(props.awnings, false), planters, tables: props.tables, chairs: props.chairs, umbrellas: props.umbrellas, chalkboards: props.chalkboards, statues: props.statues, flowers: props.flowers, trees: props.trees, noticeBoards: props.noticeBoards, signposts: props.signposts, bicycles: props.bicycles, dormers: props.dormers, balconies: props.balconies, ivy: props.ivy, bridges: props.bridges, boats: props.boats, reeds: props.reeds, rocks: props.rocks, lilies: props.lilies, posts: props.posts },
    framingProps: { crates: framing(props.crates, true), barrels: framing(props.barrels, true), produce: [], pots: framing(props.pots, true), awnings: framing(props.awnings, true), planters: [], tables: [], chairs: [], umbrellas: [], chalkboards: [], statues: [], flowers: [], trees: [], noticeBoards: [], signposts: [], bicycles: [], dormers: [], balconies: [], ivy: [], bridges: [], boats: [], reeds: [], rocks: [], lilies: [], posts: [] },
    bunting: data.bunting.map((b) => ({ ...b, from: lift(b.from as Vec3), to: lift(b.to as Vec3) })),
    posters: data.posters.map((p) => ({ ...p, position: lift(p.position as Vec3) })),
    sign: data.sign ? lift(data.sign.position as Vec3) : null,
    signs: data.signs.map((s) => ({ position: lift(s.position as Vec3), kind: s.kind })),
    colliders,
    coast,
    shoreAt: (() => {
      let field: Uint8Array | null = null;
      return (x: number, z: number) => {
        field ??= shoreDistances(terrainGrid, 25);
        const c = Math.min(terrainGrid.cols - 1, Math.max(0, Math.floor((x - terrainGrid.minX) / terrainGrid.cell)));
        const r = Math.min(terrainGrid.rows - 1, Math.max(0, Math.floor((z - terrainGrid.minZ) / terrainGrid.cell)));
        return field[r * terrainGrid.cols + c] / 25;
      };
    })(),
    kingdom,
    mood: data.mood,
    ambience: data.ambience,
    interactables: [
      ...data.interactables.map<Interactable>((i) => ({ ...i, approach: i.approach ?? { x: i.x, z: i.z }, facing: i.facing ?? 0 })),
      ...(ensureWayfinder ? props.signposts.map<Interactable>((s, i) => ({ id: `signpost-destination-${i}`, x: s.position[0], z: s.position[2], radius: 2.35, label: "Choose a destination", verb: "look", text: "Press the action button to choose a destination.", approach: generatedWayfinder ? { x: coarseData.spawn.x, z: coarseData.spawn.z } : { x: s.position[0] + 0.65, z: s.position[2] + 0.45 }, facing: 5 })) : []),
    ],
  };
}
