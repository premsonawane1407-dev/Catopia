// Gloomwhisk Castle, outside: the haunted royal castle of Pawsfield, at the end of an old forest road. From the south (the bottom of the
// screen) the road runs through dark woods, over an ancient stone bridge across a misty ravine, through an abandoned village with a
// graveyard and a chapel, and up two flights of steps (with a switchback between them) to the castle on its hill. A gatehouse leads into
// the forgotten courtyard, with a broken fountain, and the great hall stands at the far end with towers of different heights round it.
// World: x to the right (east), z toward the camera (south), so the castle is at the top of the screen.
//
// This writes features/game/world/map/maps/gloomwhisk-castle.json.
// Run it with: node scripts/run-ts.mjs scripts/map/gloomwhisk-layout.mjs   (PREVIEW=x0,x1,z0,z1 prints the ground as text)
import fs from "node:fs";
import path from "node:path";
import { mapSchema } from "../../features/game/world/map/map-schema";
import { heightAt, rasterizeTerrain, surfaceAt } from "../../features/game/world/map/terrain";

const OUT = path.resolve(process.cwd(), "features/game/world/map/maps/gloomwhisk-castle.json");
const R = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });

let seedState = 20261202;
const rng = () => {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
};
const jitter = (v, amount) => v + (rng() - 0.5) * 2 * amount;
let n = 0;
const seed = () => ++n;

// The levels: the forest and the village (3), the first terrace of the hill (5) and the castle's own plateau (7). The ravine is the low ground (0).
const L0 = 3;
const L1 = 5;
const L2 = 7;

const j = {
  format: 1,
  id: "gloomwhisk-castle",
  name: "Gloomwhisk Castle",
  sample: true,
  camera: { fov: 28, pitch: 34, distance: 14, catScreen: 0.115, target: [0, 0.9, -0.9], follow: R(-26, 26, -66, 38),
    // How the camera frames the places along the way (see player/camera-director.ts): it looks down into the ravine from the bridge, up the stairs
    // toward the castle, sits low and grand in the courtyard and before the doors, and walks the forest road calmly with a longer lead.
    zones: [
      { id: "forest-road", rect: R(-7, 7, 19, 44), margin: 4, shot: { pitch: 2, ahead: 0.3, tau: 0.12 } },
      { id: "ravine-bridge", rect: R(-5, 5, 3, 17), margin: 2.5, shot: { pitch: 4, height: 0.3, bias: { z: -0.4 } } },
      { id: "first-stair", rect: R(6, 14, -30, -18), margin: 2.5, shot: { pitch: 3, bias: { z: -0.7 } } },
      { id: "second-stair", rect: R(-14, -6, -52, -40), margin: 2.5, shot: { pitch: 4, bias: { z: -0.9 } } },
      { id: "courtyard", rect: R(-30, 30, -71, -57), margin: 4, shot: { pitch: -2, height: 0.15 } },
      { id: "great-doors", rect: R(-8, 8, -73, -67), margin: 2, shot: { pitch: -3, bias: { z: 0.4 } } },
    ],
  },
  walkBounds: R(-30, 30, -72.5, 43),
  spawn: { x: 0, z: 41, direction: 4 },
  mood: "moonlit",
  ambience: { sea: 0, wind: 0.8, gulls: 0, room: "none" },
};

// ---------------------------------------------------------------- the ground
j.terrain = {
  size: [104, 143],
  center: [0, -24.5],
  surface: "grass",
  // smooth realistic textures: a 256-texel tile spans about five world units (see render/gloom-textures.ts)
  repeat: +(0.195 * 104).toFixed(2),
  look: "realistic",
  cell: 0.1,
  sea: false,
  wall: "stone",
  paint: [],
};
const P = j.terrain.paint;
const FULL = R(-52, 52, -96, 47);
// all the land is raised to the forest level, and the ravine is cut out of it
P.push({ surface: "grass", height: L0, rect: FULL });
P.push({ surface: "water", height: 0, path: { points: [[-52, 8.5, 9], [-34, 11.5, 9], [-16, 9, 9], [0, 10, 9.5], [16, 8, 9], [34, 11.5, 9], [52, 9, 9]], wobble: 0.5 } });

// the road: earth through the woods, over the bridge and through the village to the foot of the first stair
P.push({ surface: "dirt", height: L0, path: { points: [[0, 46, 3.4], [-2, 36, 3.4], [2, 28, 3.4], [-1, 20, 3.4], [0, 15, 3.6]], wobble: 0.15 } });
P.push({ surface: "dirt", height: L0, path: { points: [[0, 5, 3.6], [1, -3, 3.4], [-1, -9, 3.4], [4, -14, 3.4], [9, -18, 3.4], [10, -21, 3.4]], wobble: 0.15 } });
// cobbles in the middle of the village, and a worn square by the chapel
P.push({ surface: "cobbles", height: L0, blob: { points: [[-6, -3], [-1, -6], [6, -5], [8, -1], [4, 3], [-3, 3.4], [-7, 1]], wobble: 0.3 } });
P.push({ surface: "paving", height: L0, blob: { points: [[17, -5.5], [21, -6], [24, -9], [23, -14], [19, -15], [16, -11]], wobble: 0.2 } });
// the graveyard: earth under the stones
P.push({ surface: "dirt", height: L0, blob: { points: [[-26, -3], [-18, -5], [-12, -8], [-11, -14], [-18, -17], [-26, -15]], wobble: 0.4 } });
// the first stair: nine steps' worth, up from the village to the first terrace. The foot is at the east, the way on is west along the terrace.
P.push({ surface: "rock", height: L1, rect: R(-52, 52, -50, -28) });
P.push({ surface: "grass", height: L1, rect: R(-52, 52, -50, -28) });
// the climb is a smooth slope (treads of the finest size, a rise of 0.03 each), not steps
P.push({ surface: "cobbles", rect: R(8, 12, -28, -20), stairs: { axis: "z", from: L1, to: L0, tread: 0.125 } });
P.push({ surface: "dirt", height: L1, path: { points: [[10, -29.5, 3], [4, -32, 3], [-3, -35, 3], [-8, -38.5, 3], [-10, -41.5, 3]], wobble: 0.1 } });
// the second stair, at the west end, up to the castle's plateau
P.push({ surface: "rock", height: L2, rect: R(-52, 52, -96, -50) });
// the outer ward: a paved way from the stair to the gate
P.push({ surface: "grass", height: L2, rect: R(-52, 52, -55, -50) });
P.push({ surface: "cobbles", rect: R(-12, -8, -50, -42), stairs: { axis: "z", from: L2, to: L1, tread: 0.125 } });
P.push({ surface: "paving", height: L2, path: { points: [[-10, -51.8, 3.2], [-8, -52.6, 3.2], [-3, -53.4, 3.2], [0, -55, 3.6], [0, -58, 3.6]], wobble: 0.05 } });
// the courtyard inside the walls: old flagstones, overgrown with grass and gone to garden beds along the walls
P.push({ surface: "paving", height: L2, rect: R(-31, 31, -72, -57.4) });
P.push({ surface: "grass", height: L2, blob: { points: [[-29, -58], [-20, -57.8], [-17, -61], [-21, -65], [-29, -66]], wobble: 0.4 } });
P.push({ surface: "grass", height: L2, blob: { points: [[29, -58], [22, -57.8], [18, -60], [22, -64], [29, -65]], wobble: 0.4 } });
P.push({ surface: "bed", height: L2, rect: R(-30, -22, -71.4, -68) });
P.push({ surface: "bed", height: L2, rect: R(22, 30, -71.4, -68) });
P.push({ surface: "dirt", height: L2, rect: R(-6, 6, -72, -68.8) });
// the broken fountain: a stone ring, a pool in it, a little raised
P.push({ surface: "paving", height: L2 + 0.4, circle: { x: 0, z: -64, r: 3.8 } });
P.push({ surface: "water", height: L2, circle: { x: 0, z: -64, r: 3.0 } });

export const GRID = () => rasterizeTerrain(mapSchema.shape.terrain.parse(j.terrain));

if (process.env.PREVIEW) {
  const [x0, x1, z0, z1] = process.env.PREVIEW.split(",").map(Number);
  const g = GRID();
  const step = +(process.env.STEP || 1);
  console.log(`x ${x0}..${x1}, z ${z0}..${z1}  (height as a digit, ~ water, letters the surface)`);
  for (let z = z0; z <= z1; z += step) {
    let row = String(z).padStart(4) + " ";
    for (let x = x0; x <= x1; x += step) {
      const s = surfaceAt(g, x, z);
      const h = heightAt(g, x, z);
      row += s === "water" ? "~" : String(Math.min(9, Math.round(h)));
    }
    console.log(row);
  }
  process.exit(0);
}

// ---------------------------------------------------------------- the castle (all of it built in code: see castle-geometry.ts)
const wall = (from, to, height, extra = {}) => ({ from, to, height, thickness: 1.6, battlements: true, ivy: 0.4, seed: seed(), ...extra });
const tower = (x, z, radius, height, roof, windows, extra = {}) => ({ position: [x, z], radius, height, roof, windows, ivy: 0.45, seed: seed(), ...extra });
j.castle = {
  towers: [
    // the four corners and the sides of the curtain wall: every one different
    tower(-34, -56, 2.8, 17, "spire", 6),
    tower(34, -56, 2.6, 13, "cone", 4, { ivy: 0.8 }),
    tower(-34, -73, 2.3, 12, "needle", 4),
    tower(34, -73, 2.4, 10, "broken", 3, { ivy: 0.9 }),
    tower(-34, -90, 3, 15, "spire", 5),
    tower(34, -90, 2.6, 18, "needle", 5),
    // behind the great hall: the clock tower and the observatory, the tallest things for miles
    tower(-15, -87, 3.2, 24, "spire", 8),
    tower(17, -88, 2.7, 34, "needle", 7, { ivy: 0.3 }),
    tower(0, -93, 2.2, 20, "cone", 4),
  ],
  walls: [
    // the front of the curtain wall, and the gate between its two halves
    wall([-34, -56], [-5.2, -56], 6),
    wall([5.2, -56], [34, -56], 6, { broken: [0.55, 0.75] }),
    // the long sides
    wall([-34, -56], [-34, -90], 6.5),
    wall([34, -56], [34, -90], 6.5, { broken: [0.15, 0.3] }),
    // low ruined stretches in front of the village, where an older wall stood
    wall([-30, 14], [-12, 14], 2.2, { battlements: false, broken: [0.35, 0.55], ivy: 0.9, thickness: 1.2 }),
    wall([12, 14], [30, 14], 2.0, { battlements: false, broken: [0.2, 0.4], ivy: 0.9, thickness: 1.2 }),
  ],
  keeps: [
    // the great hall, with its doors; the two halls beside it (the library, and the ballroom with its tall windows)
    { position: [0, -78], size: [24, 14], height: 14, roofHeight: 7, door: true, rows: 3, ivy: 0.3, seed: seed() },
    { position: [-21, -76], size: [10, 10], height: 10, roofHeight: 5, door: false, rows: 2, ivy: 0.5, seed: seed() },
    { position: [21, -76], size: [12, 9], height: 9, roofHeight: 4.5, door: false, rows: 2, ivy: 0.6, seed: seed() },
  ],
  gates: [{ position: [0, -56], opening: 4.4, height: 8.5, depth: 4, seed: seed() }],
  chapels: [{ position: [20, -10], seed: seed() }],
  gravestones: [],
  gargoyles: [],
  deadTrees: [],
  braziers: [],
  cottages: [],
  balustrades: [],
  scatter: [],
};
const C = j.castle;
// gravestones, in rows with a few strays, leaning
for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
  const x = -24 + c * 2.1 + jitter(0, 0.4);
  const z = -5.5 - r * 2.3 + jitter(0, 0.3) + (c % 2) * 0.4;
  if (Math.hypot(x + 17, z + 10) < 1.0) continue;
  C.gravestones.push({ position: [x, z], kind: ["slab", "round", "cross", "slab"][(r + c) % 4], rotationY: jitter(0, 0.2), lean: 0.05 + rng() * 0.1, seed: seed() });
}
for (const [x, z] of [[-27.5, -10], [-9, -16.5], [-14, -2.8]]) C.gravestones.push({ position: [x, z], kind: "cross", rotationY: jitter(0, 0.4), lean: 0.2, seed: seed() });
// gargoyles on the walls, the gate and the great hall
const garg = (x, z, y, rot = 0, scale = 1.3) => C.gargoyles.push({ position: [x, z], y, rotationY: rot, scale, seed: seed() });
garg(-6.7, -56, 8.6, 0.1, 1.6);
garg(6.7, -56, 8.6, -0.1, 1.6);
garg(-11.8, -71.2, 14.5, 0.2, 1.8);
garg(11.8, -71.2, 14.5, -0.2, 1.8);
garg(-20, -56, 6.4, 0.15);
garg(20, -56, 6.4, -0.15);
garg(-26, -56, 6.4, 0.1);
// dead trees in the village, the graveyard and the courtyard
for (const [x, z] of [[-14, -18], [-24, 2], [-27, -16], [-8, 6], [12, 2], [24, 4], [26, -20], [-16, -22], [-23, -52], [24, -53], [-24, -64], [24, -64], [-9, -69], [10, -69]]) C.deadTrees.push({ position: [jitter(x, 0.8), jitter(z, 0.8)], scale: 0.9 + rng() * 0.7, seed: seed() });
// braziers, as in the reference: orange ones either side of the way in and by the stair tops, blue-fire chalices flanking the great doors
const brazier = (x, z, flame = "orange", scale = 1) => C.braziers.push({ position: [x, z], flame, scale, seed: seed() });
brazier(-6.4, -59.4);
brazier(6.4, -59.4);
brazier(-13.5, -53.6, "orange", 1.15);
brazier(-3.2, -69.6, "blue", 1.25);
brazier(3.2, -69.6, "blue", 1.25);
brazier(-7.5, -34.6);
brazier(12.5, -29, "orange", 0.9);
// The art standard (docs/phase3/REALISM_AND_ART_PLAN.md): one detailed cottage on the village square, and the south-west corner of the courtyard dressed
// with a balustrade round the garden beds, a brazier, fallen leaves, moss, cracks, grass tufts and stones.
C.cottages.push({ position: [9.5, -7.3], size: [5.5, 4.2], height: 3, roof: "moss", ivy: 0.6, seed: seed() });
C.balustrades.push({ from: [-30, -67.6], to: [-22.4, -67.6], height: 1 }, { from: [-22.4, -67.6], to: [-22.4, -72], height: 1 });
brazier(-20.2, -66.2, "orange", 1.1);
C.scatter.push(
  { center: [-25, -64.5], radius: 7.5, count: 260, kinds: ["leaf", "leaf", "tuft", "tuft", "crack", "crack", "moss", "stone"], seed: seed() },
  { center: [-19, -59.5], radius: 5, count: 120, kinds: ["leaf", "crack", "scrap", "tuft"], seed: seed() },
  { center: [0, -1], radius: 6.5, count: 90, kinds: ["leaf", "stone", "tuft", "crack", "scrap"], seed: seed() },
  { center: [0, 36], radius: 5, count: 90, kinds: ["leaf", "tuft", "stone", "moss"], seed: seed() },
);
// the sides of the keep's terrace
C.towers = C.towers.filter(Boolean);

// ---------------------------------------------------------------- the abandoned village
const house = (x0, cols, zFront, depth, style, floors, roof, extra = {}) => ({ x0, cols, zFront, depth, style, floors, roof, ...extra });
j.houses = [
  house(-10, 4, -10, 2, "stone", ["cbdc", "cabc"], "roof-high-gable", { roofColor: "moss", roofScaleY: 0.95, chimneyAt: 1, ivy: [{ col: 0, height: 2.4 }, { col: 3, height: 1.8 }] }),
  house(-10, 3, 3.5, 2, "wood", ["cdc", "cbc"], "roof-high-gable", { roofColor: "moss", roofScaleY: 0.85, ivy: [{ col: 1, height: 2.6 }] }),
  house(13, 4, 4, 3, "stone", ["cbdc", "cabc"], "roof-high-gable", { roofColor: "slate", roofScaleY: 0.9, chimneyAt: 2, ivy: [{ col: 0, height: 2.0 }, { col: 3, height: 2.6 }] }),
  house(-22, 3, 5.5, 2, "wood", ["cdc"], "roof-high-gable", { roofColor: "moss", roofScaleY: 0.8, ivy: [{ col: 0, height: 1.8 }] }),
];

// ---------------------------------------------------------------- the woods, the lamps, props
const tree = (x, z, kind, scale) => ({ position: [+x.toFixed(2), 0, +z.toFixed(2)], kind, scale: +scale.toFixed(2), seed: seed() });
const trees = [];
const nearRoad = (x, z) => {
  // keep the road, the village and the ravine banks clear
  if (z > 16 && Math.abs(x - 0) < 3.6) return true;
  if (z > 5 && z < 16 && Math.abs(x) < 4) return true;
  return false;
};
// the dark forest in the south, thick on both sides of the road
for (let i = 0; i < 300; i++) {
  const x = jitter(0, 42);
  const z = 14 + rng() * 34;
  if (nearRoad(x, z) || Math.abs(x) < 4.2 + rng() * 2.5 && z > 14) continue;
  trees.push(tree(x, z, ["fir", "fir", "wood"][Math.floor(rng() * 3)], 0.9 + rng() * 0.9));
}
// woods along the village, the hill and the edges of the castle's plateau
for (let i = 0; i < 160; i++) {
  const side = rng() < 0.5 ? -1 : 1;
  const x = side * (30 + rng() * 20);
  const z = -86 + rng() * 98;
  trees.push(tree(x, z, ["fir", "wood", "fir"][Math.floor(rng() * 3)], 0.9 + rng() * 1.0));
}
// a few at the foot of the hill and the corners of the village
for (const [x, z] of [[-6, -22], [-18, -26], [20, -24], [-30, -8], [30, -6], [28, 8], [-30, 2]]) trees.push(tree(x, z, "fir", 1.2));
j.props = {
  crates: [], barrels: [{ position: [4.5, 0, -2.5], scale: 1 }, { position: [-4, 0, 6.5], scale: 0.9 }], produce: [], pots: [],
  awnings: [], planters: [], tables: [], chairs: [], umbrellas: [], chalkboards: [], statues: [{ position: [0, 0, -64], rotationY: 0, scale: 1.5 }, { position: [-7.4, 0, -69.2], rotationY: 0.25, scale: 1.25 }, { position: [7.4, 0, -69.2], rotationY: -0.25, scale: 1.25 }], flowers: [], trees,
  noticeBoards: [{ position: [3.4, 0, 38.5], rotationY: -0.3, seed: seed() }], signposts: [{ position: [-3.6, 0, 33], rotationY: 0.4, seed: seed() }], bicycles: [], dormers: [], balconies: [], ivy: [],
  bridges: [{ position: [0, 0, 10], axis: "z", length: 13, width: 4, endHeight: L0, midHeight: L0 + 0.5, archSpan: 6.5, archRise: 1.5 }],
  boats: [], reeds: [], rocks: [], lilies: [], posts: [],
};
// mossy boulders along the ravine and on the way up
for (const [x, z] of [[-9, 16], [10, 15], [-14, 6], [15, 5], [-5, -24], [18, -30], [-22, -34], [14, -44], [-18, -40], [26, -38]]) j.props.rocks.push({ position: [x, 0, z], scale: 1.1 + rng() * 0.6, seed: seed() });
// flowers that have come back by the road and in the beds; a few glowing bushes (flowers are in the courtyard's beds)
for (const [x, z] of [[-26, -69.6], [-24, -69.2], [-28, -70], [26, -69.5], [24, -70], [28, -69.2], [-18, -60], [-20, -63], [20, -62]]) j.props.flowers.push({ position: [x, 0, z], radius: 0.5, seed: seed() });
// the old street lanterns: a few still lit
const lamp = (x, z, glow = 1.8) => ({ head: [x, 1.95, z], glowSize: glow });
j.lamps = [lamp(-2.5, 24), lamp(2.5, 14), lamp(-2.8, 3), lamp(4.4, -9), lamp(-1.5, -16), lamp(7.5, -23), lamp(-3, -35), lamp(-9, -41), lamp(-4, -53), lamp(4, -53), lamp(-12, -61), lamp(12, -61), lamp(-12, -69), lamp(12, -69), lamp(-4.2, -69.6, 2.2), lamp(4.2, -69.6, 2.2)];
// halos for the fires, so they bloom into the mist
j.glows = [{ position: [9.62, 1.9, -4.83], size: 1.7, kind: "far" }, { position: [11.0, 1.85, -4.9], size: 2.2, kind: "far" }, ...C.braziers.map((b) => ({ position: [b.position[0], 1.9 * b.scale, b.position[1]], size: b.flame === "blue" ? 2.8 : 2.4, kind: "far" }))];
j.bunting = [];
j.posters = [];
j.signs = [];
j.pieces = [];
j.colliders = [];
j.coast = { docks: [], lighthouses: [], palms: [], decor: [], boats: [], creatures: [], npcs: [], collectibles: [] };
j.interactables = [
  // The road's end is walked through: the cat walks down the forest road and out the far end, into the village's country (pawsfield's
  // castle road, see join-pawsfield.mjs, ends at the matching spot), with nothing to press.
  { id: "from-forest", x: 0, z: 42.3, radius: 1.8, label: "Follow the forest road back to the village", verb: "travel", approach: { x: 0, z: 42.3 }, travel: { map: "pawsfield", x: 86, z: 17.4, direction: 4, walk: 1.7 } },
  { id: "notice-board", x: 3.4, z: 38.5, radius: 1.3, label: "Read the weathered notice", verb: "look", text: "Carved into the board: \"Beyond the bridge lies Gloomwhisk. Mind the mist. Mind your whiskers. Mind the bell.\" Someone has added, in chalk, \"It is not as bad as it looks.\"", approach: { x: 3.4, z: 39.4 } },
  { id: "ravine", x: 4.3, z: 15.5, radius: 1.8, label: "Peer into the ravine", verb: "look", text: "Mist curls up from far below, purple at the edges, and somewhere down in it a stream is humming a tune you almost know.", approach: { x: 3.4, z: 15.8 } },
  { id: "old-village", x: -4.5, z: 0.6, radius: 1.8, label: "Look at the empty village", verb: "look", text: "Doors hang open and chimneys have gone cold. Every cottage has a little cat-sized door at the bottom, and every one of them is open, as if everyone just stepped out.", approach: { x: -3.6, z: 1.2 } },
  { id: "graveyard", x: -17.5, z: -9.5, radius: 2.2, label: "Walk among the old stones", verb: "look", text: "The names are worn away, but each stone has a small carved paw print. Not one of them says the cat was sad.", approach: { x: -16.6, z: -2.8 } },
  { id: "chapel", x: 20, z: -6.4, radius: 1.8, label: "Look at the chapel", verb: "look", text: "A little chapel with a bell tower. The bell has no rope. Through the purple window you can see a single candle, burning.", approach: { x: 20, z: -5.2 } },
  { id: "stair-view", x: -9, z: -33.6, radius: 1.8, label: "Look up at the castle", verb: "look", text: "The castle stands on its hill with towers of every height, and the windows glow the colour of plums. Higher up than the others, the tallest tower watches the whole forest.", approach: { x: -8.8, z: -33 } },
  { id: "gate", x: 0, z: -53.2, radius: 1.8, label: "Look at the great gate", verb: "look", text: "The gate stands open, and has for a very long time. Over the arch, a stone cat on each side looks down at you, and neither of them looks quite the way it did a minute ago.", approach: { x: 0, z: -52.6 } },
  { id: "fountain", x: 0, z: -59.2, radius: 2.2, label: "Look at the broken fountain", verb: "look", text: "A stone cat stands in the middle of a dry-ish pool, holding a bowl that is cracked right through. Faint blue sparks drift where the water used to fall.", approach: { x: 0, z: -59.2 } },
  { id: "great-doors", x: 0, z: -69.6, radius: 2.0, label: "Try the great doors", verb: "look", text: "The doors are enormous and do not budge. From the other side comes the very faint sound of a piano, and then it stops, as if it were listening to you.", approach: { x: 0, z: -69.4 } },
];

// ---------------------------------------------------------------- write
const parsed = mapSchema.parse(j);
fs.writeFileSync(OUT, JSON.stringify(parsed, null, 2) + "\n");
console.log("wrote gloomwhisk-castle:", parsed.castle.towers.length, "towers,", parsed.castle.walls.length, "walls,", parsed.castle.keeps.length, "halls,", parsed.props.trees.length, "trees");
