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

import { DAIS, DOOR_DISTANCE, GATE_POSITION, HALL_BACK, HALL_ORIGIN, LANDING_HEIGHT, STAIR_HALF, STAIR_RUN, WING_OUTER } from "./kingdom-site.mjs";

/**
 * The Forgotten Castle stands in the jungle north of the village, in line with the village's north gate: a dirt track runs straight north from the
 * gate to the foot of the castle's stair, and the cat walks up it, across the landing and in through the great doors, into the throne hall and the chambers
 * round it (all one world, nothing to press: the castle is built in world/kingdom/ from plan.ts, standing where HALL_ORIGIN says).
 */
const [GX, GZ] = GATE_POSITION;
/** The doors' threshold (the facade's outer face). */
const DOORSTEP = { x: GX, z: GZ - DOOR_DISTANCE };
const LANDING_FRONT = GZ - STAIR_RUN;
const [HX, HZ] = HALL_ORIGIN;
/** A point in the hall's frame, in the world. */
const H = (lx, lz) => [+(HX + lx).toFixed(3), +(HZ + lz).toFixed(3)];
/** The castle's footprint in the world: the facade at the south, the back wall at the north, the wings' outer faces east and west. */
const CASTLE = { minX: HX - WING_OUTER, maxX: HX + WING_OUTER, minZ: HZ + HALL_BACK, maxZ: DOORSTEP.z };
/** How far the third-person view takes to come to full strength from the zone's edge, in world units (the great doors' blend; the other edges lie this far outside the walls). */
const CHASE_MARGIN = 4.2;
/** The village's north gate (a fence in its ring of solid shapes and low fences), opened for the track. */
const NORTH_GATE = { x: 79.4, z: -19.4 };

const R = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
/** A coordinate to the centimetre, so the map file does not carry arithmetic noise (57.800000000000004). */
const r2 = (n) => +n.toFixed(2);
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

// The north gate is opened the same way for the track to the castle: its low fences and the ring's shapes there are taken away.
v.colliders = v.colliders.filter((c) => !(String(c.id).startsWith("rim-") && Math.abs(c.x - NORTH_GATE.x) <= 2.7 && Math.abs(c.z - NORTH_GATE.z) <= 1.4));
v.pieces = v.pieces.filter((p) => !(p.piece === "fence" && Math.abs(p.position[2] - NORTH_GATE.z) < 0.5 && Math.abs(p.position[0] - NORTH_GATE.x) <= 2.7));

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
/**
 * The ground of the Forgotten Castle: a raised platform of old paving under the whole castle (reached only by its stair), the stair itself, a
 * cobbled forecourt at the foot of it, the earth track from the village's north gate, and the dark jungle floor round about.
 */
const CASTLE_GROUND = [
  // the jungle floor: dark loam under the trees round the castle (and behind it, to the north), clear of the village's own ring
  { surface: "bed", height: 0, blob: { points: [[50, -84], [108, -84], [108, -40.5], [97, -39], [97.5, -29], [95, -22.4], [86, -21.6], [79.4, -22.6], [72, -21.8], [64, -22.4], [56, -24], [53, -30], [50, -41]], wobble: 0.5 } },
  // the platform under the castle: paving (the floors inside are laid on it), a little wider than the castle all round
  { surface: "paving", height: LANDING_HEIGHT, rect: R(CASTLE.minX - 0.8, CASTLE.maxX + 0.8, CASTLE.minZ - 2.4, LANDING_FRONT) },
  // the dais at the throne's end of the hall: eight low steps up to a platform that runs to the north wall
  { surface: "paving", stairs: { axis: "z", from: LANDING_HEIGHT + DAIS.height, to: LANDING_HEIGHT, tread: 0.6 }, rect: R(HX - DAIS.stairHalf, HX + DAIS.stairHalf, HZ + DAIS.top, HZ + DAIS.foot) },
  { surface: "paving", height: LANDING_HEIGHT + DAIS.height, rect: R(HX - DAIS.half, HX + DAIS.half, HZ + DAIS.north, HZ + DAIS.top) },
  // the stair: eight steps from the forecourt up to the platform, with the cobbles at its foot
  { surface: "cobbles", height: 0, ellipse: { x: GX, z: GZ + 0.6, rx: 7.5, rz: 3.0 } },
  { surface: "paving", height: 0, rect: R(GX - STAIR_HALF, GX + STAIR_HALF, LANDING_FRONT, GZ + 0.2) },
  { surface: "paving", stairs: { axis: "z", from: LANDING_HEIGHT, to: 0, tread: 0.55 }, rect: R(GX - STAIR_HALF, GX + STAIR_HALF, LANDING_FRONT, GZ) },
  // the earth track from the village gate, widening into the forecourt
  { surface: "dirt", height: 0, path: { points: [[NORTH_GATE.x, NORTH_GATE.z + 1.2, 2.4], [NORTH_GATE.x - 0.3, NORTH_GATE.z - 3, 2.6], [GX + 0.3, GZ + 1.4, 3.2]], wobble: 0.12 } },
];
const terrain = {
  size: [168, 126],
  center: [32, -23],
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
    ...CASTLE_GROUND,
  ],
};

/**
 * The jungle round the castle's forecourt is too thick to walk through. These solid shapes keep the cat on the forecourt and the landing (the trees
 * planted along them are what the eye sees).
 */
const wall = (id, x, z, hx, hz) => ({ kind: "box", id, x, z, hx, hz });
const CLEARING_WALLS = [
  // (the forecourt's sides stop at the castle's front: the castle itself, with its chambers, stands behind it)
  wall("jungle-w", 65.4, -25.5, 0.7, 5.7),
  wall("jungle-e", 93.4, -25.5, 0.7, 5.7),
  // the jungle either side of the castle and behind it is scenery, not a place to walk: it is shut off by the castle's own walls and these
  wall("jungle-flank-w", 53.2, -52, 8.7, 20.4),
  wall("jungle-flank-e", 104.6, -52, 7.7, 20.4),
  wall("jungle-wn", 66, LANDING_FRONT - 1.2, 4.0, 0.6),
  wall("jungle-en", 92.6, LANDING_FRONT - 1.2, 4.0, 0.6),
  wall("landing-w", 72.6, LANDING_FRONT - 1.2, 0.5, 1.6),
  wall("landing-e", 86.2, LANDING_FRONT - 1.2, 0.5, 1.6),
];

// ---------------------------------------------------------------- the joined map
const j = {
  format: 1,
  id: "pawsfield",
  name: "Little Errand and Meowshore Beach",
  sample: true,
  camera: {
    ...b.camera,
    // (the camera follows the cat all the way down the castle road to its gate)
    // (the camera looks up at the castle's front when the cat is in its forecourt or on its landing: steeper, higher, and leading the cat north)
    zones: [{ id: "castle-front", rect: R(66, 93, DOORSTEP.z - 1.5, GZ + 3.5), margin: 3.5, shot: { pitch: 6, height: 0.8, ahead: 0, bias: { z: -0.9 } } }],
    // inside the castle the camera is third-person: low behind the cat, with a wide lens (see player/chase-camera.ts). The blend is only wanted at the doorway, so
    // the zone's west, east and north edges stand CHASE_MARGIN outside the castle's walls (a cat never gets there): inside, the view is whole everywhere, the far
    // ends of the library, the vault and the throne hall too; only the south edge, a little in front of the great doors, has the blend.
    chase: [{ id: "castle-inside", rect: R(r2(CASTLE.minX - CHASE_MARGIN), r2(CASTLE.maxX + CHASE_MARGIN), r2(CASTLE.minZ - CHASE_MARGIN), r2(DOORSTEP.z + 1.2)), margin: CHASE_MARGIN, fov: 54, catScreen: 0.15, pitch: 7, catY: -0.5, interior: 1 }],
    follow: R(Math.min(b.camera.follow.minX, village.camera.follow.minX + DX), Math.max(b.camera.follow.maxX, village.camera.follow.maxX + DX), Math.min(b.camera.follow.minZ, village.camera.follow.minZ + DZ, CASTLE.minZ + 1), Math.max(b.camera.follow.maxZ, village.camera.follow.maxZ + DZ)),
  },
  terrain,
  walkBounds: R(Math.min(b.walkBounds.minX, village.walkBounds.minX + DX), Math.max(b.walkBounds.maxX, village.walkBounds.maxX + DX), Math.min(b.walkBounds.minZ, village.walkBounds.minZ + DZ, CASTLE.minZ + 0.8), Math.max(b.walkBounds.maxZ, village.walkBounds.maxZ + DZ)),
  // The game opens in the village, as before.
  spawn: { x: village.spawn.x + DX, z: village.spawn.z + DZ, direction: village.spawn.direction },
  houses: [...b.houses, ...v.houses],
  ...(v.watcher ? { watcher: v.watcher } : {}),
  pieces: [...b.pieces, ...v.pieces],
  lamps: [...b.lamps, ...v.lamps],
  glows: [...b.glows, ...v.glows],
  props: {},
  mood: b.mood,
  ambience: b.ambience,
  coast: b.coast,
  kingdom: {
    gate: { position: GATE_POSITION, seed: 7 },
    hall: { seed: 4107, position: HALL_ORIGIN },
    scatter: [
      { center: [GX, GZ - 1], radius: 7, count: 110, kinds: ["leaf", "stone", "tuft", "crack", "scrap"], seed: 31 },
      { center: [GX, GZ - 5], radius: 9, count: 90, kinds: ["leaf", "crack", "moss", "stone", "scrap"], seed: 32 },
      { center: [GX - 12, GZ - 5], radius: 5, count: 50, kinds: ["leaf", "stone", "moss"], seed: 33 },
      { center: [GX + 12, GZ - 5], radius: 5, count: 50, kinds: ["leaf", "stone", "moss"], seed: 34 },
    ],
  },
  bunting: [...b.bunting, ...v.bunting],
  posters: [...b.posters, ...v.posters],
  ...(v.sign ? { sign: v.sign } : {}),
  signs: [...b.signs, ...v.signs],
  colliders: [...b.colliders, ...v.colliders, ...CLEARING_WALLS],
  // The two ways between the village and the beach are gone: it is one road now. The village's own sign at its gate is dropped. The great doors of the
  // Forgotten Castle are not a way to anywhere else: they stand open, and the cat walks in.
  interactables: [
    ...b.interactables.filter((i) => i.id !== "to-little-errand"),
    ...v.interactables.filter((i) => i.id !== "to-meowshore"),
    { id: "look-castle-doors", x: DOORSTEP.x, z: DOORSTEP.z + 1.6, radius: 2.4, label: "Look at the great doors", verb: "look", text: "The great doors of the Forgotten Castle stand open, and warm light spills over the steps. Somebody has left every candle burning. (Made up for this prototype world.)" },
    // ---- the throne hall and its chambers (hall frame -> world with H)
    { id: "look-knights", x: H(0, 11.4)[0], z: H(0, 11.4)[1], radius: 2.6, label: "Look at the knights", verb: "look", text: "Two old knights in rust and bronze stand guard at the great doors, hands folded on their swords. They have not moved in a hundred years. Probably.", approach: { x: H(0, 10.6)[0], z: H(0, 10.6)[1] }, facing: 4 },
    { id: "look-throne", x: H(0, -6.9)[0], z: H(0, -6.9)[1], radius: 1.9, label: "Look at the throne", verb: "look", when: { notFlags: ["act1-rebirth-complete"] }, text: "A throne of black iron and horn, all spikes and wings, far too big for anyone. On its dark red cushion a tiny white kitten sleeps, a pink bow in her fur.", approach: { x: H(0, -6.3)[0], z: H(0, -6.3)[1] }, facing: 4 },
    {
      id: "wake-kitten",
      when: { notFlags: ["act1-rebirth-complete"] },
      x: H(0, -12.9)[0],
      z: H(0, -12.9)[1],
      radius: 1.7,
      label: "Whisper hello to the kitten",
      verb: "act",
      approach: { x: H(0, -12.5)[0], z: H(0, -12.5)[1] },
      facing: 4,
      action: {
        kind: "talk",
        dialogue: [
          { when: { notFlags: ["kitten-awake"] }, text: "You tiptoe up to the foot of the steps and whisper hello. The kitten's ears twitch. One big dark eye opens, then the other. \"Mrrp? ...Oh. A visitor.\" She stretches, yawns, and sits up very straight on her cushion, as if she had been awake all along.", effect: { setFlags: ["kitten-awake"] } },
          { text: "\"The throne is much too big,\" says the kitten, \"but the cushion is warm. Do look around. Mind the candles, and do not wake the knights.\"" },
        ],
      },
    },
    // Act I: Rebirth begins here (the shell hosts it; its id is the flag `act1-rebirth-complete` once it has been played to the end)
    { id: "awaken-throne", x: H(0, -9.7)[0], z: H(0, -9.7)[1], radius: 2.2, label: "Awaken the throne", verb: "act", when: { notFlags: ["act1-rebirth-complete"] }, approach: { x: H(0, -9.3)[0], z: H(0, -9.3)[1] }, facing: 4, action: { kind: "encounter", id: "act1-rebirth" } },
    { id: "look-throne-empty", x: H(0, -9.4)[0], z: H(0, -9.4)[1], radius: 2.6, label: "Look at the throne", verb: "look", when: { flags: ["act1-rebirth-complete"] }, text: "The throne stands empty and quiet. The old iron has stopped humming, the red glow is gone, and the cushion is only a cushion again. Somewhere, you feel, a very long night has ended.", approach: { x: H(0, -8.8)[0], z: H(0, -8.8)[1] }, facing: 4 },
    { id: "look-library", x: H(-14.2, 8.0)[0], z: H(-14.2, 8.0)[1], radius: 3.2, label: "Look at the library", verb: "look", text: "Bookshelves climb to the rafters, and the air smells of dust and candle wax. A reading table, an open book, a globe nobody has turned in years." },
    { id: "look-relics", x: H(11.6, 9.8)[0], z: H(11.6, 9.8)[1], radius: 3.2, label: "Look at the relics", verb: "look", text: "Glass cases on stone plinths: a crown, a scepter, a golden cat, a velvet collar and a little blue orb that glows when nobody is looking. A card says, in tiny writing: 'Please do not touch. Paws especially.'" },
    { id: "look-storeroom", x: H(-12.9, -11.8)[0], z: H(-12.9, -11.8)[1], radius: 3.0, label: "Look round the storeroom", verb: "look", text: "Barrels, casks, crates and sacks of something that was grain. Odd: of all the old hangings in here, only the tapestry on the north wall stirs, though the air is quite still." },
    { id: "look-chapel", x: H(13.0, -11.8)[0], z: H(13.0, -11.8)[1], radius: 3.0, label: "Look at the chapel", verb: "look", text: "Rows of old pews face a small altar, and on it a golden cat sits with its eyes closed. The candles here have never gone out. Nobody remembers who lights them." },
    { id: "look-vault", x: H(-14.4, -16.2)[0], z: H(-14.4, -16.2)[1], radius: 2.2, label: "Look round the hidden vault", verb: "look", text: "You slipped behind the tapestry, and here is a secret: two old chests, a pedestal, and a royal collar on it, studded with tiny rubies. The air is cool and very still." },
    { id: "talk-biscuit", x: H(-11.7, 9.8)[0], z: H(-11.7, 9.8)[1], radius: 1.6, label: "Talk to the library cat", verb: "act", action: { kind: "talk", dialogue: [{ text: "\"Shh,\" says Biscuit, without opening her eyes. \"I am reading. Well, I am sitting on the book, which is the same thing. Try the storeroom: the draught there comes from somewhere it should not.\"" }] } },
    { id: "collect-vault-collar", x: H(-12.9, -16.0)[0], z: H(-12.9, -16.0)[1], radius: 1.3, label: "Take the royal collar", verb: "act", action: { kind: "collect", id: "vault-collar" } },
  ],
};
for (const key of new Set([...Object.keys(b.props), ...Object.keys(v.props)])) j.props[key] = [...(b.props[key] ?? []), ...(v.props[key] ?? [])];
// inside the castle: the royal collar in the hidden vault, and a cat on the library's reading table
j.coast = {
  ...j.coast,
  collectibles: [...(j.coast.collectibles ?? []), { id: "vault-collar", name: "royal collar", item: "royal-collar", kind: "chest", position: [H(-12.9, -17.0)[0], LANDING_HEIGHT + 1.4, H(-12.9, -17.0)[1]], rotationY: 0.3, coins: 25, seed: 91 }],
  npcs: [...(j.coast.npcs ?? []), { id: "library-cat", name: "Biscuit", position: [H(-12.6, 9.8)[0], LANDING_HEIGHT + 0.99, H(-12.6, 9.8)[1]], coat: "biscuit", direction: 2, pose: "sit", scale: 0.85 }],
};
j.kingdom.scatter.push({ center: H(0, 1), radius: 10, count: 70, kinds: ["crack", "scrap", "leaf"], seed: 77 });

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
// The castle's track and forecourt are kept clear of trees.
const nearCastleTrack = nearPath([[NORTH_GATE.x, NORTH_GATE.z + 1.5], [NORTH_GATE.x - 0.3, NORTH_GATE.z - 3], [GX + 0.3, GZ + 1.4], [GX, GZ - 4.5]]);
const inForecourt = (x, z) => x > 66.4 && x < 92.4 && z > LANDING_FRONT - 0.6 && z < -21.3;
/** On the castle's platform and its walls (and the landing in front of them): nothing grows there. */
const inCastle = (x, z, m = 1.5) => x > CASTLE.minX - m && x < CASTLE.maxX + m && z > CASTLE.minZ - m && z < LANDING_FRONT + 0.2;
for (const key of ["trees", "rocks"]) j.props[key] = j.props[key].filter((p) => !nearRoad(p.position[0], p.position[2], key === "trees" ? 6.5 : 2.5) && !nearCastleTrack(p.position[0], p.position[2], key === "trees" ? 3.4 : 1.8) && !inForecourt(p.position[0], p.position[2]) && !inCastle(p.position[0], p.position[2]));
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
  if (nearRoad(x, z, 7.5)) continue;
  // keep the village's walls and its tree ring clear (the village's own square is x 62 to 103 once moved)
  if (x > 61 && z < 22 && z > -37) continue;
  planted.push({ position: [+x.toFixed(2), 0, +z.toFixed(2)], kind: ["round", "fir", "wood", "bush", "flowering"][Math.floor(rng() * 5)], scale: +(0.9 + rng() * 0.8).toFixed(2), seed: ++treeSeed });
}
j.props.trees = [...j.props.trees, ...planted];

// ---------------------------------------------------------------- the jungle round the castle: thick woods along the forecourt's edges, and behind and beside the castle
const jungle = [];
const jungleKinds = ["oak", "wood", "round", "fir", "bush", "flowering", "wood", "bush"];
const JUNGLE = { minX: 50, maxX: 108, minZ: -84, maxZ: -21.4 };
for (let i = 0; i < 640; i++) {
  const x = JUNGLE.minX + rng() * (JUNGLE.maxX - JUNGLE.minX);
  const z = JUNGLE.minZ + rng() * (JUNGLE.maxZ - JUNGLE.minZ);
  if (x > 96.4 && z < -22 && z > -41) continue; // the canal
  if (inForecourt(x, z) || nearCastleTrack(x, z, 3.2)) continue;
  // the castle itself fills the platform: no trees through its walls
  if (inCastle(x, z, 0.4)) continue;
  // out beyond the castle's back the woods thin out, and they are small trees, so the roof is not hidden by them from the camera
  const behind = z < CASTLE.minZ - 2;
  if (behind && rng() < 0.45) continue;
  jungle.push({ position: [+x.toFixed(2), 0, +z.toFixed(2)], kind: jungleKinds[Math.floor(rng() * jungleKinds.length)], scale: +(0.9 + rng() * 1.1).toFixed(2), seed: ++treeSeed });
}
// a dense hedge of bushes along the invisible walls, so the clearing looks enclosed
for (const [wx, wz0, wz1] of [[65.2, LANDING_FRONT - 0.5, -21.2], [93.6, LANDING_FRONT - 0.5, -21.2]]) for (let z = wz0; z <= wz1; z += 1.1) jungle.push({ position: [+(wx + (rng() - 0.5) * 1.4).toFixed(2), 0, +(z + (rng() - 0.5) * 0.6).toFixed(2)], kind: rng() < 0.5 ? "bush" : "flowering", scale: +(1.0 + rng() * 0.7).toFixed(2), seed: ++treeSeed });
j.props.trees = [...j.props.trees, ...jungle];
// palms, ferns and mossy boulders belong to the jungle too
const jungleSpot = (margin) => {
  for (;;) {
    const x = JUNGLE.minX + 4 + rng() * (JUNGLE.maxX - JUNGLE.minX - 8);
    const z = JUNGLE.minZ + 6 + rng() * (JUNGLE.maxZ - JUNGLE.minZ - 14);
    if (inForecourt(x, z) || nearCastleTrack(x, z, margin) || inCastle(x, z, 0.4) || (x > 96.4 && z < -22 && z > -41)) continue;
    return [+x.toFixed(2), +z.toFixed(2)];
  }
};
j.coast = { ...j.coast, palms: [...j.coast.palms, ...Array.from({ length: 22 }, () => { const [x, z] = jungleSpot(3); return { position: [x, 0, z], scale: +(0.9 + rng() * 0.6).toFixed(2), lean: +(rng() * 0.6).toFixed(2), seed: ++treeSeed }; })] };
j.props.rocks = [...j.props.rocks, ...Array.from({ length: 18 }, () => { const [x, z] = jungleSpot(2.5); return { position: [x, 0, z], scale: +(0.8 + rng() * 1.0).toFixed(2), seed: ++treeSeed }; })];

const parsed = mapSchema.parse(j);
fs.writeFileSync(path.join(DIR, "pawsfield.json"), JSON.stringify(parsed, null, 2) + "\n");
console.log("wrote pawsfield:", parsed.houses.length, "houses,", parsed.pieces.length, "pieces,", parsed.interactables.length, "interactions,", parsed.props.trees.length, "trees");
