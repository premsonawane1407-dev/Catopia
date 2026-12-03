// The three closed places of Meowshore Beach: Marlin's fishing shop, the lighthouse tower with its spiral stair, and the sea cave.
// Each is a small map with its own lighting ("indoor" or "cave", whatever the hour) and its own quiet, entered from a door or a
// cave mouth on the beach map and left the same way. They are seen from the same tilted camera: the north and side walls rise,
// the south side stays low or open, so the room can be seen into like a dolls' house.
//
// This writes features/game/world/map/maps/{fishing-shop,lighthouse-tower,sea-cave}.json.
// Run it with: node scripts/run-ts.mjs scripts/map/interiors-layout.mjs
import fs from "node:fs";
import path from "node:path";
import { mapSchema } from "../../features/game/world/map/map-schema";

const DIR = path.resolve(process.cwd(), "features/game/world/map/maps");
const HP = Math.PI / 2;
const R = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });

const empty = (id, name, camera, terrain, walk, spawn) => ({
  format: 1,
  id,
  name,
  sample: true,
  camera: { fov: 28, pitch: 34, distance: 14, catScreen: 0.115, target: [0, 0.9, -0.9], follow: camera },
  terrain,
  walkBounds: walk,
  spawn,
  houses: [],
  pieces: [],
  lamps: [],
  glows: [],
  props: { crates: [], barrels: [], produce: [], pots: [], awnings: [], planters: [], tables: [], chairs: [], umbrellas: [], chalkboards: [], statues: [], flowers: [], trees: [], noticeBoards: [], signposts: [], bicycles: [], dormers: [], balconies: [], ivy: [], bridges: [], boats: [], reeds: [], rocks: [], lilies: [], posts: [] },
  coast: { docks: [], lighthouses: [], palms: [], decor: [], boats: [], creatures: [], npcs: [], collectibles: [] },
  bunting: [],
  posters: [],
  signs: [],
  colliders: [],
  interactables: [],
});
const write = (j) => {
  const parsed = mapSchema.parse(j);
  fs.writeFileSync(path.join(DIR, j.id + ".json"), JSON.stringify(parsed, null, 2) + "\n");
  console.log("wrote", j.id);
};
let n = 0;
const dec = (kind, x, z, extra = {}) => ({ kind, position: [x, extra.y ?? 0, z], rotationY: extra.rot ?? 0, scale: extra.scale ?? 1, seed: ++n });
const lamp = (x, z, glow = 1.6) => ({ head: [x, 1.95, z], glowSize: glow });

// ---------------------------------------------------------------- Marlin's fishing shop
{
  const j = empty("fishing-shop", "Marlin's Rods & Bait", R(-3.5, 3.5, -2.5, 2.5), {
    size: [18, 13],
    center: [0, -0.5],
    surface: "planks",
    repeat: 4,
    cell: 0.1,
    sea: false,
    wall: "wood",
    paint: [
      // the side and back walls rise above the room, the south side is open so the camera can see in
      { surface: "planks", height: 3.4, rect: R(-9, 9, -7, -4.6) },
      { surface: "planks", height: 3.4, rect: R(-9, -6.4, -7, 5.5) },
      { surface: "planks", height: 3.4, rect: R(6.4, 9, -7, 5.5) },
      { surface: "planks", height: 0, rect: R(-6.4, 6.4, -4.6, 5.5) },
      // a doormat of bare floor by the door, and the shop's rugs are decorations
      { surface: "dirt", rect: R(-1.2, 1.2, 4.0, 5.5) },
    ],
  }, R(-5.9, 5.9, -4.0, 4.6), { x: 0, z: 3.7, direction: 4 });
  j.mood = "indoor";
  j.ambience = { sea: 1, wind: 0, gulls: 0.3, room: "shop" };
  j.lamps = [lamp(-5.2, 2.2), lamp(5.2, 2.2), lamp(0, -3.4, 2), lamp(-3.4, -3.4), lamp(3.4, -3.4)];
  j.glows = [];
  j.coast.decor = [
    dec("counter", -0.5, -2.2),
    dec("shelf", -4.6, -4.2),
    dec("shelf", 4.6, -4.2),
    dec("rodrack", 2.6, -4.2),
    dec("rodrack", -2.6, -4.2),
    dec("rug", -0.4, 0.6, { scale: 1.1 }),
    dec("rug", 3.6, 2.2, { scale: 0.7, rot: 0.2 }),
    dec("net", -5.7, 0.4, { rot: HP }),
    dec("basket", 5.0, 0.4),
    dec("basket", -5.0, 3.2),
    dec("crabpot", 5.2, 3.4),
    dec("buoy", -5.4, -1.2),
    dec("buoy", 5.4, -1.0),
    dec("fishrack", -5.2, 2.4, { rot: HP }),
    dec("anchor", 3.5, -3.2),
    dec("ringbuoy", 0.2, -4.35),
  ];
  j.coast.npcs = [{ id: "marlin", name: "Marlin", position: [-0.5, 0, -3.2], coat: "patches", direction: 0, pose: "sit", scale: 1 }];
  j.props.barrels = [{ position: [-3.6, 0, 3.6], scale: 1.1 }, { position: [4.4, 0, 3.6], scale: 1 }, { position: [5.2, 0, 1.7], scale: 1 }];
  j.props.crates = [{ position: [-5.3, 0, 4.4], rotationY: 0.3, size: 0.3 }, { position: [-4.8, 0.3, 4.4], rotationY: -0.2, size: 0.22 }, { position: [4.9, 0, 4.4], rotationY: 0.4, size: 0.28 }];
  j.props.pots = [{ position: [-1.6, 0, -3.6], seed: 1, scale: 1 }, { position: [1.2, 0, -3.6], seed: 2, scale: 1 }];
  j.props.chalkboards = [{ position: [2.2, 0, 3.2], rotationY: -0.2, seed: 11 }];
  j.props.noticeBoards = [{ position: [-2.0, 0, -4.2], rotationY: 0, seed: 12 }];
  j.signs = [];
  j.interactables = [
    { id: "browse-shop", x: -1.7, z: -1.2, radius: 1.7, label: "Browse Marlin's rods and bait", verb: "act", approach: { x: -1.7, z: -1.0 }, action: { kind: "shop", shop: "fishing-shop" } },
    { id: "talk-marlin", x: 0.9, z: -1.2, radius: 1.5, label: "Talk to Marlin", verb: "act", approach: { x: 0.9, z: -1.0 }, action: { kind: "talk", dialogue: [
      { when: { has: [{ item: "boat-key" }] }, text: "Marlin: \"You have Skipper's key! Then you are a proper sailor. Here is a tip: crumbs bring the gulls, and bait brings the fish.\"" },
      { when: { has: [{ item: "rod" }] }, text: "Marlin: \"A fine rod! Fish bite when it is quiet. Sell me what you catch, and any shells you find.\"" },
      { text: "Marlin: \"Welcome, welcome! A rod is eighteen coins. Sell me shells and fish and you will have it in no time. Old Haddock on the pier will give you a start with bait.\"" },
    ] } },
    { id: "read-rack", x: 2.6, z: -3.4, radius: 1.3, label: "Look at the rods", verb: "look", text: "Rods of every length, with red and white floats. The longest one is taller than the shop door.", approach: { x: 2.6, z: -3.0 } },
    { id: "shop-fish", x: -5.1, z: 1.6, radius: 1.3, label: "Look at the drying fish", verb: "look", text: "Silver fish hung up to dry, and a very old net with a very old hole in it.", approach: { x: -4.2, z: 1.6 } },
    { id: "leave-shop", x: 0, z: 4.1, radius: 1.5, label: "Go back outside", verb: "travel", approach: { x: 0, z: 4.1 }, travel: { map: "pawsfield", x: 9.5, z: 13.3, direction: 0, walk: 0.6 } },
  ];
  write(j);
}

// ---------------------------------------------------------------- the lighthouse tower: a round room and a spiral stair up to the lamp
{
  const STEP = 0.17;
  const STEPS = 24;
  // The stair winds in toward the middle, one wide step every 0.6 units along its path, rising a hand's height each time.
  const points = [];
  const R0 = 3.3;
  const R1 = 1.95;
  const L = STEPS * 0.6;
  let phi = 0.5;
  let rad = R0;
  for (let k = 0; k <= STEPS; k++) {
    points.push([+(Math.cos(phi) * rad).toFixed(3), +(Math.sin(phi) * rad).toFixed(3)]);
    const t = k / STEPS;
    rad = R0 + (R1 - R0) * t;
    phi -= 0.6 / rad;
  }
  void L;
  const paint = [
    { surface: "paving", height: 7.4, circle: { x: 0, z: 0, r: 6.2 } },
    // the south side of the wall is low, so the camera sees over it into the room
    { surface: "paving", height: 0.9, rect: R(-7, 7, 0.4, 7) },
    { surface: "paving", height: 0, circle: { x: 0, z: 0, r: 4.1 } },
    { surface: "planks", height: STEP * STEPS, circle: { x: 0, z: 0, r: 1.3 } },
  ];
  // The steps, each a short wide band from one point of the spiral to the next, rising one step at a time.
  for (let k = 0; k < STEPS; k++) paint.push({ surface: "planks", height: +(STEP * (k + 1)).toFixed(3), path: { points: [[points[k][0], points[k][1], 1.0], [points[k + 1][0], points[k + 1][1], 1.0]], wobble: 0 } });
  const j = empty("lighthouse-tower", "The Lighthouse", R(-3, 3, -3, 3), { size: [16, 16], center: [0, 0], surface: "paving", repeat: 3.5, cell: 0.06, sea: false, wall: "plaster", paint }, R(-3.95, 3.95, -3.95, 3.95), { x: 0, z: 3.2, direction: 4 });
  j.mood = "indoor";
  j.ambience = { sea: 1, wind: 1, gulls: 0.2, room: "tower" };
  j.lamps = [lamp(3.6, 1.6), lamp(-3.6, 1.6), lamp(0, -3.6, 2)];
  j.glows = [{ position: [0, 0.9, 0], size: 3.2, kind: "far" }];
  j.coast.decor = [dec("lens", 0, 0), dec("rug", 0, 2.6, { scale: 0.8 }), dec("crabpot", 3.4, 2.8), dec("basket", -3.4, 2.9), dec("anchor", -3.0, -2.6)];
  j.props.barrels = [{ position: [3.0, 0, 3.0], scale: 1 }];
  j.props.crates = [{ position: [-3.3, 0, 3.4], rotationY: 0.3, size: 0.28 }];
  const top = +(STEP * STEPS).toFixed(2);
  j.interactables = [
    { id: "tower-lens", x: 0, z: 1.5, radius: 1.8, label: "Look at the great lamp", verb: "look", text: "The great lens, as tall as a cat standing on a cat: a hundred glass prisms, and a flame at the heart. At dusk it turns, and the whole bay is swept with gold.", approach: { x: 0, z: 1.7 } },
    { id: "tower-view", x: -0.9, z: -1.2, radius: 1.5, label: "Look out of the window", verb: "look", text: "From the top, the bay is a bowl of blue, the village a handful of coloured roofs, and far beyond them the green hills of Pawsfield.", approach: { x: -0.9, z: -1.0 } },
    { id: "leave-tower", x: 0, z: 3.5, radius: 1.5, label: "Go back outside", verb: "travel", approach: { x: 0, z: 3.5 }, travel: { map: "pawsfield", x: -29, z: -17.3, direction: 0, walk: 0.6 } },
  ];
  void top;
  write(j);
}

// ---------------------------------------------------------------- the sea cave
{
  const paint = [
    // all rock, raised: the cave is what is carved out of it
    { surface: "rock", height: 4, rect: R(-18, 18, -15, 12) },
    { surface: "rock", height: 0, blob: { points: [[-3.5, 10.5], [3.5, 10.5], [4.2, 6.6], [2.2, 3.4], [-2.4, 3.4], [-4.2, 6.6]], wobble: 0.15 } },
    { surface: "rock", height: 0, path: { points: [[0, 4.6, 3.2], [-0.4, 1.4, 3.0], [0.6, -1.6, 3.4]], wobble: 0.1 } },
    { surface: "rock", height: 0, blob: { points: [[-8.2, -3.6], [-3.6, -6.8], [2.4, -7.8], [8.2, -5.6], [9.4, -1.2], [5.6, 1.8], [-0.2, 2.0], [-6.2, 0.8]], wobble: 0.2 } },
    // a side nook with the hidden things, a pool, and a stepping ledge into it
    { surface: "rock", height: 0, blob: { points: [[-10.4, -2.6], [-8.4, -5.2], [-6.2, -4.6], [-6.4, -1.4], [-8.4, -0.2]], wobble: 0.12 } },
    { surface: "water", blob: { points: [[3.2, -5.2], [5.8, -5.4], [7.4, -3.6], [6.0, -1.8], [3.4, -2.4]], wobble: 0.12 } },
    { surface: "water", blob: { points: [[-1.6, 5.8], [0.6, 5.4], [1.4, 6.8], [-0.4, 7.6], [-1.8, 7.0]], wobble: 0.1 } },
  ];
  const j = empty("sea-cave", "The Sea Cave", R(-6, 6, -6, 9), { size: [30, 26], center: [0, -1.5], surface: "rock", repeat: 7, cell: 0.06, sea: false, wall: "rock", paint }, R(-9.4, 8.4, -7.2, 10.2), { x: 0, z: 9.2, direction: 4 });
  j.mood = "cave";
  j.ambience = { sea: 1, wind: 0.3, gulls: 0, room: "cave" };
  const lampAt = (x, z, glow = 2.2) => ({ head: [x, 1.1, z], postScale: 0.05, glowSize: glow });
  j.lamps = [lampAt(-3.0, 6.0), lampAt(3.2, 7.4), lampAt(-4.5, -2.4), lampAt(8.2, -4.4), lampAt(-9.5, -4.4), lampAt(0, -5.8)];
  j.glows = [{ position: [8.2, 0.5, -4.4], size: 1.6, kind: "far" }, { position: [-0.4, 0.5, 6.5], size: 1.4, kind: "far" }, { position: [-8.4, 0.6, -3.0], size: 1.5, kind: "far" }];
  j.coast.decor = [
    dec("crystal", -3.0, 6.0), dec("crystal", 3.2, 7.4, { scale: 1.2 }), dec("crystal", -4.5, -2.4, { scale: 1.3 }), dec("crystal", 8.2, -4.4), dec("crystal", -9.5, -4.4, { scale: 1.2 }), dec("crystal", 0, -5.8, { scale: 1.5 }),
    dec("crystal", 7.6, -0.4), dec("crystal", -6.4, 0.2),
    dec("glowshroom", -2.4, 4.4), dec("glowshroom", 2.6, 4.8, { scale: 1.3 }), dec("glowshroom", -7.0, -5.0), dec("glowshroom", 8.2, -2.2), dec("glowshroom", 1.8, -6.8), dec("glowshroom", -1.8, 1.2),
    dec("pebbles", -1, 9), dec("pebbles", 3, 0), dec("seaweed", 2.6, 8.6), dec("tidepool", -0.4, 6.6, { scale: 0.7 }),
    dec("shell", 1.2, 9.4, { scale: 1.2 }), dec("starfish", -2.4, 8.6),
  ];
  j.coast.collectibles = [
    { id: "pearl-1", name: "pearl in a clam", item: "pearl", kind: "pearl", position: [7.9, 0, -2.7], rotationY: 0, seed: 21 },
    { id: "chest-2", name: "little chest", item: "gold-button", kind: "chest", position: [-8.2, 0, -3.2], rotationY: 0.4, coins: 8, seed: 22 },
  ];
  j.props.rocks = [{ position: [-3.6, 0, 9.8], scale: 0.9, seed: 31 }, { position: [4.0, 0, 9.4], scale: 1.0, seed: 32 }, { position: [-6.6, 0, -1.0], scale: 0.8, seed: 33 }, { position: [8.2, 0, -5.4], scale: 1.1, seed: 34 }];
  j.interactables = [
    { id: "cave-drip", x: -0.4, z: 3.6, radius: 1.6, label: "Listen to the cave", verb: "look", text: "Drip... drip... Somewhere far inside, the sea breathes in and out, and the crystals hum softly to themselves.", approach: { x: -0.4, z: 3.9 } },
    { id: "cave-pool", x: 4.6, z: -1.2, radius: 1.8, label: "Look into the glowing pool", verb: "look", text: "The water is clear as glass and the crystals glow in it, so the pool seems to be lit from underneath.", approach: { x: 4.0, z: -0.4 } },
    ...j.coast.collectibles.map((c) => ({ id: "collect-" + c.id, x: c.position[0], z: c.position[2], radius: 1.0, label: "Pick up: " + c.name, verb: "act", action: { kind: "collect", id: c.id } })),
    { id: "leave-cave", x: 0, z: 9.7, radius: 1.5, label: "Go back out to the daylight", verb: "travel", approach: { x: 0, z: 9.6 }, travel: { map: "pawsfield", x: -34.2, z: 15.2, direction: 0, walk: 0.7 } },
  ];
  write(j);
}
