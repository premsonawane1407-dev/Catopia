// Joins the village (market-street) and Meowshore Beach into one map, "pawsfield": one shared coordinate space, so the cat walks from the village to the
// beach along a road with no fade and nothing to press. The beach keeps its coordinates; the village is moved east by (DX, DZ) and a road and some
// country are laid between them. Both source maps stay as they are (each still has its own layout script and tests); this reads their JSON.
//
// This writes features/game/world/map/maps/pawsfield.json.
// Run it with: node scripts/run-ts.mjs scripts/map/join-pawsfield.mjs   (after the two layout scripts, if they changed)
import fs from "node:fs";
import path from "node:path";
import { mapSchema } from "../../features/game/world/map/map-schema";

const DIR = path.resolve(process.cwd(), "features/game/world/map/maps");
const read = (name) => JSON.parse(fs.readFileSync(path.join(DIR, name + ".json"), "utf8"));
const village = read("market-street");
const beach = read("meowshore-beach");

/** Where the village is moved to: far enough east that its ground sits clear of the beach's, with its south gate on the road from the beach lane. */
export const DX = 79;
export const DZ = -6;

/**
 * The old forest road to Gloomwhisk Castle: it leaves the beach road just south of the village's gate, bends south and runs on into the wood.
 * Its far end is walked through (the cat steps into it and the castle's own forest road begins), so Gloomwhisk is reached on foot and nothing
 * has to be pressed. The arrival at the castle's end of the road is in gloomwhisk-layout.mjs, and it brings the cat back out here.
 */
export const CASTLE_ROAD = [[80.3, 16.6], [83.4, 18.0], [86, 19.6], [86.3, 23.5], [86.6, 28]];
/** The spot at the road's end that is walked into, and the lamp beside it that marks it at night. */
export const CASTLE_GATE = { x: 86, z: 19.7 };
const CASTLE_LAMP = [87.9, 1.95, 18.4];

const R = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
const dup = (o) => JSON.parse(JSON.stringify(o));
const v3 = (p) => [p[0] + DX, p[1], p[2] + DZ];
const rect = (r) => R(r.minX + DX, r.maxX + DX, r.minZ + DZ, r.maxZ + DZ);

/** Moves everything in the village into its place in the shared space. Things that ride with the camera (the "framing" layer) are relative to it and stay put. */
function moveVillage(v) {
  const j = dup(v);
  j.houses = j.houses.map((h) => ({ ...h, x0: h.x0 + DX, zFront: h.zFront + DZ }));
  if (j.watcher) j.watcher.x += DX;
  j.pieces = j.pieces.map((p) => (p.layer === "framing" ? p : { ...p, position: v3(p.position) }));
  j.lamps = j.lamps.map((l) => ({ ...l, head: v3(l.head) }));
  j.glows = j.glows.map((g) => (g.kind === "foreground" ? g : { ...g, position: v3(g.position) }));
  for (const key of Object.keys(j.props)) {
    j.props[key] = j.props[key].map((p) => (p.layer === "framing" ? p : { ...p, position: v3(p.position) }));
  }
  j.bunting = j.bunting.map((b) => ({ ...b, from: v3(b.from), to: v3(b.to) }));
  j.posters = j.posters.map((p) => ({ ...p, position: v3(p.position) }));
  if (j.sign) j.sign = { position: v3(j.sign.position) };
  j.signs = j.signs.map((s) => ({ ...s, position: v3(s.position) }));
  j.colliders = j.colliders.map((c) => ({ ...c, x: c.x + DX, z: c.z + DZ }));
  j.interactables = j.interactables.map((i) => ({ ...i, x: i.x + DX, z: i.z + DZ, ...(i.approach ? { approach: { x: i.approach.x + DX, z: i.approach.z + DZ } } : {}) }));
  // The ground: the village's own base surface over its square, then its strokes, all moved.
  const move = (s) => {
    const o = dup(s);
    if (o.rect) o.rect = rect(o.rect);
    if (o.circle) o.circle = { ...o.circle, x: o.circle.x + DX, z: o.circle.z + DZ };
    if (o.ellipse) o.ellipse = { ...o.ellipse, x: o.ellipse.x + DX, z: o.ellipse.z + DZ };
    if (o.path) o.path = { ...o.path, points: o.path.points.map((p) => [p[0] + DX, p[1] + DZ, p[2]]) };
    if (o.blob) o.blob = { ...o.blob, points: o.blob.points.map((p) => [p[0] + DX, p[1] + DZ]) };
    return o;
  };
  const [cx, cz] = j.terrain.center;
  const [w, h] = j.terrain.size;
  j.paint = [{ surface: j.terrain.surface, height: 0, rect: R(cx - w / 2 + DX, cx + w / 2 + DX, cz - h / 2 + DZ, cz + h / 2 + DZ) }, ...j.terrain.paint.map(move)];
  return j;
}

const v = moveVillage(village);
const b = dup(beach);

// The village was an island: a ring of solid shapes (rim-*) round it, with a low fence gate where each earth track reaches the ring. The beach
// road now arrives at its south gate, so that gate is opened: the fences are taken away and a gap is cut in the ring, wide enough for the road.
// (Before this the road ran up to a fence, and the only way in was a narrow squeeze between two trees at the ring's west side.)
const GATE_X = 1 + DX;
const GATE_Z = 21.45 + DZ;
v.colliders = v.colliders.filter((c) => !(String(c.id).startsWith("rim-") && Math.abs(c.x - GATE_X) <= 2.9 && Math.abs(c.z - GATE_Z) <= 2.6));
v.pieces = v.pieces.filter((p) => !(p.piece === "fence" && Math.abs(p.position[2] - GATE_Z) < 0.5 && Math.abs(p.position[0] - GATE_X) <= 2.9));

// ---------------------------------------------------------------- the ground: beach, then country and a road, then the village
/**
 * The sea's east coast. The country's grass used to start at a ruler-straight line (x = 49.5) where it met the sea, fifty units of it, with
 * a stray puddle left in the corner where the beach's lane crosses it. Now the grass reaches the water along a smooth outline of headlands
 * and bays (west edge, north to south), nudged a little more by wobble. It never goes east of x = 49.4 (the planted trees stand on land from
 * x = 50, so none ends up in the water) and keeps the water at least a couple of units wide where the sea narrows to a point at the lane.
 */
const EAST_COAST = [
  [50.2, -40], [47.6, -37.5], [49.2, -34], [46.4, -30], [48.6, -26], [49.2, -22], [47.4, -18], [45.9, -14], [48.2, -10], [49.1, -6], [47.5, -3], [48.9, 0.5], [49.2, 4], [49.2, 7.5], [49.3, 11.4],
  // ...round the south end, under the road, and back up through the country (inside the grass, so this part is never seen)
  [48.9, 12.5], [52, 13.2], [56, 12.5], [56, -6], [56, -26], [56, -40],
];
const terrain = {
  size: [168, 84],
  center: [32, -2],
  surface: b.terrain.surface,
  repeat: +(0.273 * 168).toFixed(2),
  cell: b.terrain.cell,
  sea: true,
  look: "pixel",
  // The village's terraces and quays are built stone; the beach's cliffs take the same facing.
  wall: "stone",
  paint: [
    ...b.terrain.paint,
    // the country between the beach and the village, and round the village
    { surface: "grass", height: 0, rect: R(52, 116, -40, 40) },
    { surface: "grass", height: 0, blob: { points: EAST_COAST, wobble: 0.35 } },
    // (south of the sea's end the country still starts where it always did, at x = 49.5: that edge is land on both sides, so it is never a shore)
    { surface: "grass", height: 0, rect: R(49.5, 52, 11.2, 40) },
    // and the sliver of water the beach left south of the road, between its sand and the country
    { surface: "grass", height: 0, blob: { points: [[48.3, 14.1], [49.9, 14], [50, 16.8], [49.7, 19], [48.4, 18.9], [48.1, 16.8]], wobble: 0.2 } },
    // a few flowers' worth of lighter grass at the verges, so the road is not a ruler line
    { surface: "grass", height: 0, blob: { points: [[52, 9], [60, 8], [68, 11], [70, 15], [62, 14.5], [54, 12]], wobble: 0.3 } },
    ...v.paint,
    // the road itself goes on last, over the village's own ground where it reaches the gate
    { surface: "dirt", height: 0, path: { points: [[41, 13.4, 2.2], [47, 12.8, 2.2], [55, 14.8, 2.4], [64, 18.4, 2.6], [74, 19.6, 2.6], [79.4, 16.2, 2.4], [80, 13.6, 2.4]], wobble: 0.12 } },
    // the old forest road to Gloomwhisk, branching off it just south of the gate and running on into the wood
    { surface: "dirt", height: 0, path: { points: CASTLE_ROAD.map(([x, z]) => [x, z, 2.2]), wobble: 0.12 } },
  ],
};

// ---------------------------------------------------------------- the joined map
const j = {
  format: 1,
  id: "pawsfield",
  name: "Little Errand and Meowshore Beach",
  sample: true,
  camera: {
    ...b.camera,
    // (the camera follows the cat all the way down the castle road to its gate)
    follow: R(Math.min(b.camera.follow.minX, village.camera.follow.minX + DX), Math.max(b.camera.follow.maxX, village.camera.follow.maxX + DX), Math.min(b.camera.follow.minZ, village.camera.follow.minZ + DZ), Math.max(b.camera.follow.maxZ, village.camera.follow.maxZ + DZ, CASTLE_GATE.z)),
  },
  terrain,
  walkBounds: R(Math.min(b.walkBounds.minX, village.walkBounds.minX + DX), Math.max(b.walkBounds.maxX, village.walkBounds.maxX + DX), Math.min(b.walkBounds.minZ, village.walkBounds.minZ + DZ), Math.max(b.walkBounds.maxZ, village.walkBounds.maxZ + DZ)),
  // The game opens in the village, as before.
  spawn: { x: village.spawn.x + DX, z: village.spawn.z + DZ, direction: village.spawn.direction },
  houses: [...b.houses, ...v.houses],
  ...(v.watcher ? { watcher: v.watcher } : {}),
  pieces: [...b.pieces, ...v.pieces],
  lamps: [...b.lamps, ...v.lamps, { head: CASTLE_LAMP }],
  glows: [...b.glows, ...v.glows],
  props: {},
  mood: b.mood,
  ambience: b.ambience,
  coast: b.coast,
  castle: b.castle,
  bunting: [...b.bunting, ...v.bunting],
  posters: [...b.posters, ...v.posters],
  ...(v.sign ? { sign: v.sign } : {}),
  signs: [...b.signs, ...v.signs],
  colliders: [...b.colliders, ...v.colliders],
  // The two ways between them are gone: it is one road now. The village's own way to Gloomwhisk was a signpost spot at its gate that had to be
  // pressed; it is replaced by the end of the old forest road, which is walked into.
  interactables: [
    ...b.interactables.filter((i) => i.id !== "to-little-errand"),
    ...v.interactables.filter((i) => i.id !== "to-meowshore" && i.id !== "to-gloomwhisk"),
    {
      id: "to-gloomwhisk",
      x: CASTLE_GATE.x,
      z: CASTLE_GATE.z,
      radius: 1.8,
      label: "Follow the old forest road to Gloomwhisk Castle",
      verb: "travel",
      approach: { x: CASTLE_GATE.x, z: CASTLE_GATE.z - 0.4 },
      travel: { map: "gloomwhisk-castle", x: 0, z: 41, direction: 4, walk: 1.5 },
    },
  ],
};
for (const key of new Set([...Object.keys(b.props), ...Object.keys(v.props)])) j.props[key] = [...(b.props[key] ?? []), ...(v.props[key] ?? [])];

// ---------------------------------------------------------------- the road is kept clear, and the country beside it is planted
const ROAD = [[41, 13.4], [47, 12.8], [55, 14.8], [64, 18.4], [74, 19.6], [79.4, 16.2], [80, 13.6]];
/** Is the point within `r` of the road drawn through these points? */
const nearPath = (path) => (x, z, r) => {
  for (let i = 0; i + 1 < path.length; i++) {
    const [ax, az] = path[i];
    const [bx, bz] = path[i + 1];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    if (Math.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t)) < r) return true;
  }
  return false;
};
const nearRoad = nearPath(ROAD);
// The castle road runs on into the wood, so only its own width is kept clear (trees stand close along its sides).
const nearCastleRoad = nearPath(CASTLE_ROAD);
for (const key of ["trees", "rocks"]) j.props[key] = j.props[key].filter((p) => !nearRoad(p.position[0], p.position[2], key === "trees" ? 6.5 : 2.5) && !nearCastleRoad(p.position[0], p.position[2], key === "trees" ? 3.4 : 1.8));
let seedState = 20261202;
const rng = () => {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
};
let treeSeed = 9000;
const planted = [];
// Woods and hedgerow trees across the country: sparser at the road, thicker away from it, never inside the village's own ring or on the beach.
for (let i = 0; i < 70; i++) {
  const x = 50 + rng() * 26;
  const z = -34 + rng() * 74;
  if (nearRoad(x, z, 7.5) || nearCastleRoad(x, z, 4.5)) continue;
  // keep the village's walls and its tree ring clear (the village's own square is x 62 to 103 once moved)
  if (x > 61 && z < 22 && z > -37) continue;
  planted.push({ position: [+x.toFixed(2), 0, +z.toFixed(2)], kind: ["round", "fir", "wood", "bush", "flowering"][Math.floor(rng() * 5)], scale: +(0.9 + rng() * 0.8).toFixed(2), seed: ++treeSeed });
}
j.props.trees = [...j.props.trees, ...planted];

const parsed = mapSchema.parse(j);
fs.writeFileSync(path.join(DIR, "pawsfield.json"), JSON.stringify(parsed, null, 2) + "\n");
console.log("wrote pawsfield:", parsed.houses.length, "houses,", parsed.pieces.length, "pieces,", parsed.interactables.length, "interactions,", parsed.props.trees.length, "trees");
