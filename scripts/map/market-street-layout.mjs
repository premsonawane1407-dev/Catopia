// The village square, laid out again round a fountain at the centre of the map (0, 0), on an oval terrace, following the
// reference picture. World: x to the right, z toward the camera. The camera preset is not touched.
//
// This writes features/game/world/map/maps/market-street.json (the map is data; this is how that data is produced and edited).
// Run it with: node scripts/run-ts.mjs scripts/map/market-street-layout.mjs
// It uses the game's own terrain code, so trees and shore props are only put where the ground really is land or water.
import fs from "node:fs";
import path from "node:path";
import { mapSchema } from "../../features/game/world/map/map-schema";
import { heightAt, rasterizeTerrain, shoreDistances, surfaceAt } from "../../features/game/world/map/terrain";

// (run from the repository root)
const P = path.resolve(process.cwd(), "features/game/world/map/maps/market-street.json");
const j = JSON.parse(fs.readFileSync(P, "utf8"));
const HP = Math.PI / 2;
const R = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
const F = { x: 0, z: 0 };

j.name = "Village Square (prototype)";
// Camera: the approved preset, unchanged. Only the area it may drift over is wide, so it can follow the cat round the village.
j.camera = { fov: 28, pitch: 34, distance: 14, catScreen: 0.115, target: [0, 0.9, -0.9], follow: R(-12, 19, -8, 15) };
j.walkBounds = R(-17.6, 23.6, -13.4, 20.4);
j.spawn = { x: -1.2, z: 3.7, direction: 0 };

// ---------------------------------------------------------------- ground: an oval terrace, a round plaza, a ring of flowers
// The canal's centre line: x, z and the width of the water there.
const CANAL = [[22, -31, 4.4], [20.2, -22, 4.6], [18.2, -14, 4.8], [16.5, -8, 4.9], [15.4, -3.5, 4.6], [15.3, -1.6, 4.5], [15.4, 3, 4.8], [16.6, 7.5, 6.5], [18.8, 12, 10], [22, 16.5, 12.5], [27, 21.5, 13], [32, 27, 14]];
const PLATEAU = { x: 0, z: 1.4, rx: 14.2, rz: 11.4 };
// A fine grid (a square is 0.05 of a world unit) so curved coasts and the terrace rim are fine steps, not blocks.
j.terrain.size = [64, 64];
j.terrain.center = [3, 3];
j.terrain.repeat = +((13.1 * 64) / 48).toFixed(2);
j.terrain.cell = 0.05;
j.terrain.surface = "grass";
j.terrain.paint = [
  // the terrace: an oval rim of grass, and inside it the cobbled square
  { surface: "grass", height: 0.8, ellipse: PLATEAU },
  { surface: "cobbles", ellipse: { x: 0, z: 1.4, rx: 13.0, rz: 10.2 } },
  // the lane running north between the bakery and the produce house
  { surface: "road", rect: R(-1.5, 1.5, -9.5, -5.2) },
  // flagstone aprons in front of the shops
  { surface: "paving", rect: R(-5.5, -1.5, -6, -5.1) },
  { surface: "paving", rect: R(1.5, 4.5, -6, -5.1) },
  { surface: "paving", rect: R(7.5, 11.5, 2.5, 3.1) },
  // the fountain: a paved apron round the basin and a wide ring of flower bed outside it
  { surface: "bed", circle: { x: F.x, z: F.z, r: 3.05 } },
  { surface: "paving", circle: { x: F.x, z: F.z, r: 2.25 } },
  // the park on the west: lawn, an earth path, beds along the fence
  { surface: "grass", rect: R(-12.6, -6.8, -5.2, 1.6) },
  { surface: "dirt", rect: R(-9.3, -8.5, -4.6, 1.6) },
  { surface: "bed", rect: R(-11.8, -7.4, 0.9, 1.6) },
  { surface: "paving", rect: R(-6.8, -5.6, -0.5, 1.6) },
  // the gardens of the houses on the south-west
  { surface: "grass", rect: R(-12.6, -4.2, 1.6, 9) },
  { surface: "paving", rect: R(-10.2, -9, 3.9, 6.5) },
  // the café terrace
  { surface: "paving", rect: R(4.8, 11.5, 2.8, 6.8) },
  // the canal on the east: water below the terrace, a quay beside it
  { surface: "paving", rect: R(11.5, 13.0, -3, 5.6) },
  // the canal: it comes in from the north-east between low banks, bends round the quay under the bridge, and opens out into a lake in
  // the south-east. A smooth curve with a width at every point, its edge nudged about so the shore is not a perfect line.
  { surface: "water", height: 0, path: { points: CANAL, wobble: 0.28 } },
  // the far bank where the bridge lands: a small raised landing, level with the terrace, paved, with steps down to the meadow
  { surface: "grass", height: 0.8, blob: { points: [[17.2, -3.9], [19.2, -4.3], [20.5, -3.3], [20.7, -1.6], [20.5, 0.3], [19.2, 1.0], [17.2, 0.7]], wobble: 0.12 } },
  { surface: "paving", height: 0.8, rect: R(17.2, 20.4, -2.9, -0.3) },
  { surface: "paving", rect: R(20.4, 22.0, -2.9, -0.3), stairs: { axis: "x", from: 0.8, to: 0, tread: 0.25 } },
  // harbour steps: from the quay down to the waterline, beside the café terrace
  { surface: "paving", rect: R(13.0, 14.3, 3.4, 4.8), stairs: { axis: "x", from: 0.8, to: 0.1, tread: 0.2 } },
  // paths: an earth track on from the east steps, the lane north into the wood, and the way south past the stairs
  { surface: "dirt", path: { points: [[22.0, -1.6, 1.9], [24.5, -1.2, 1.9], [27.5, 0.2, 1.9], [30.5, 2.4, 1.9]], wobble: 0.08 } },
  { surface: "dirt", path: { points: [[0.0, -9.4, 3.0], [0.3, -12.5, 2.8], [1.6, -16.0, 2.6], [3.6, -19.5, 2.4], [6.2, -23.0, 2.4], [9.0, -27.0, 2.4]], wobble: 0.1 } },
  // the stairs down from the square at the bottom centre, and the path on across the lower level
  { surface: "paving", rect: R(-1.3, 1.3, 13.2, 15.0) },
  { surface: "paving", rect: R(-1.3, 1.3, 10.4, 13.2), stairs: { axis: "z", from: 0.8, to: 0, tread: 0.25 } },
  { surface: "dirt", path: { points: [[0.0, 14.8, 2.6], [-0.5, 17.5, 2.6], [0.6, 20.5, 2.4], [2.2, 24.0, 2.4], [3.6, 28.0, 2.4]], wobble: 0.1 } },
];
const terrainGrid = rasterizeTerrain(mapSchema.shape.terrain.parse(j.terrain));
const shore = shoreDistances(terrainGrid);
const isWater = (x, z) => surfaceAt(terrainGrid, x, z) === "water";
// (x, z) -> the distance to the other side of the shore, in world units
const shoreAt = (x, z) => {
  const c = Math.min(terrainGrid.cols - 1, Math.max(0, Math.floor((x - terrainGrid.minX) / terrainGrid.cell)));
  const r = Math.min(terrainGrid.rows - 1, Math.max(0, Math.floor((z - terrainGrid.minZ) / terrainGrid.cell)));
  return shore[r * terrainGrid.cols + c] / 100;
};

// ---------------------------------------------------------------- buildings
const house = (x0, cols, zFront, depth, style, floors, roof, extra = {}) => ({ x0, cols, zFront, depth, style, floors, roof, windowBoxes: true, ...extra });
j.houses = [
  // the bakery (upper left)
  house(-5, 4, -6.5, 2, "stone", ["cbdc", "cabc"], "roof-high-gable", { roofColor: "terracotta", roofScaleY: 1.05, chimneyAt: 1 }),
  // the produce house (upper right), slate roof; the cat watches from its upper window
  house(2, 3, -6.5, 2, "stone", ["cdc", "cac"], "roof-high-gable", { roofColor: "slate", roofScaleY: 0.95, chimneyAt: 1 }),
  // the tall house beside it, slate roof
  house(5, 3, -6, 2, "wood", ["cdc", "cbc", "cac"], "roof-high-gable", { roofColor: "slate", roofScaleY: 0.85, chimneyAt: 2 }),
  // the café (middle right)
  house(8, 4, 2, 3, "stone", ["cbdc", "cabc"], "roof-high-gable", { roofColor: "terracotta", roofScaleY: 0.9, chimneyAt: 2 }),
  // lower left: the red house and the small slate cottage
  house(-11, 3, 3.5, 2, "stone", ["cdc", "cac"], "roof-high-gable", { roofColor: "terracotta", chimneyAt: 0 }),
  house(-7, 3, 5.5, 2, "wood", ["cdc"], "roof-high-gable", { roofColor: "slate", roofScaleY: 0.8 }),
];
// What makes each house its own: dormers, balconies, ivy and roses.
Object.assign(j.houses[0], { dormers: [1, 2], ivy: [{ col: 0, height: 1.9 }, { col: 3, height: 1.2 }] }); // the bakery
Object.assign(j.houses[1], { dormers: [1], ivy: [{ col: 2, height: 1.5 }] }); // the produce house
Object.assign(j.houses[2], { dormers: [1], ivy: [{ col: 0, height: 2.6 }], balcony: { floor: 1, from: 1, to: 1 } }); // the tall house
Object.assign(j.houses[3], { dormers: [1, 2], balcony: { floor: 1, from: 1, to: 2 }, ivy: [{ col: 3, height: 1.4 }] }); // the café
Object.assign(j.houses[4], { dormers: [1], ivy: [{ col: 0, height: 2.0 }, { col: 2, height: 1.0 }] }); // the red house
Object.assign(j.houses[5], { dormers: [1], ivy: [{ col: 2, height: 0.9 }] }); // the slate cottage
j.watcher = { x: 3, level: 1, key: "a" };
const rects = j.houses.map((h) => ({ x0: h.x0 - 0.5, x1: h.x0 + h.cols - 0.5, z0: h.zFront - h.depth + 0.5, z1: h.zFront + 0.5 }));
const inHouse = (x, z, m = 1.2) => rects.some((r) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m);

// ---------------------------------------------------------------- pieces
const fenceRow = (x0, x1, z, rot) => { const out = []; for (let x = x0; x <= x1 + 1e-9; x += 1) out.push({ piece: "fence", position: [x, 0, z], rotationY: rot }); return out; };
const fenceCol = (x, z0, z1) => { const out = []; for (let z = z0; z <= z1 + 1e-9; z += 1) out.push({ piece: "fence", position: [x, 0, z], rotationY: 0 }); return out; };

// trees round the rim of the terrace (the round map's edge), skipping the buildings, the stairs, the lane and the canal side
const rimTrees = [];
for (let deg = 0, n = 0; deg < 360; deg += 11, n++) {
  const a = (deg * Math.PI) / 180;
  const x = Math.cos(a) * 13.3 * 0.97;
  const z = PLATEAU.z + Math.sin(a) * 10.6 * 1.0;
  if (x > 9.2 || inHouse(x, z, 1.5) || (Math.abs(x) < 3.2 && z > 8.5) || (Math.abs(x) < 2.6 && z < -6.5)) continue;
  const kinds = ["tree", "tree-high", "tree-crooked", "tree"];
  rimTrees.push({ piece: kinds[n % kinds.length], position: [+x.toFixed(2), 0, +z.toFixed(2)], scale: +(0.95 + ((n * 37) % 10) / 20).toFixed(2) });
}
j.pieces = [
  // the fountain, the landmark, at the centre of the map
  { piece: "fountain-round", position: [F.x, 0, F.z], scale: 1.45 },
  { piece: "fountain-round-water", position: [F.x, 0, F.z], scale: 1.45, solid: false },
  // benches on the cobbles outside the flower ring, lower left and lower right, turned in to the fountain
  { piece: "stall-bench", position: [-3.4, 0, 2.2], rotationY: HP + 0.7 },
  { piece: "stall-bench", position: [3.4, 0, 2.2], rotationY: HP - 0.7 },
  // the park bench under the oak
  { piece: "stall-bench", position: [-7.4, 0, -1.2], rotationY: HP },
  // counters of the bakery and the produce stall
  { piece: "stall", position: [-4.0, 0, -5.45], rotationY: HP },
  { piece: "stall", position: [-3.2, 0, -5.45], rotationY: HP },
  { piece: "stall", position: [2.0, 0, -5.4], rotationY: HP },
  { piece: "stall", position: [2.8, 0, -5.4], rotationY: HP },
  { piece: "stall", position: [3.6, 0, -5.4], rotationY: HP },
  // the big oak and its neighbours in the park
  { piece: "tree-high", position: [-9.4, 0, -2.8], scale: 1.6 },
  { piece: "tree", position: [-11.5, 0, -0.6], scale: 1.15 },
  { piece: "tree-crooked", position: [-10.8, 0, -4.2], scale: 1.05 },
  { piece: "tree", position: [-4.6, 0, 9.2], scale: 1.0 },
  // trees on the lower level, round the stairs
  { piece: "tree-high", position: [-6, 0, 15], scale: 1.5 },
  { piece: "tree", position: [5, 0, 15.4], scale: 1.25 },
  { piece: "tree-crooked", position: [8, 0, 13.6], scale: 1.1 },
  { piece: "tree", position: [-3.2, 0, 17], scale: 1.05 },
  { piece: "tree-high", position: [3.6, 0, 18], scale: 1.4 },
  ...rimTrees,
  // the park fence, the café terrace fence (opening on the west), the garden fence
  ...fenceRow(-11, -7, 1.7, -HP),
  ...fenceRow(5.2, 11.2, 6.8, -HP),
  ...fenceCol(4.8, 4.0, 6.8),
  ...fenceRow(-12, -9, 8.2, -HP),
];

// ---------------------------------------------------------------- lamps (taller), glows
j.lamps = [
  { head: [-5.0, 1.95, -1.8] },
  { head: [-3.6, 1.95, 4.9] },
  { head: [2.2, 1.95, 3.1] },
  { head: [5.3, 1.95, 0.3] },
  { head: [1.9, 1.95, -5.0] },
  { head: [11.2, 1.95, 3.9] },
  { head: [-7.6, 1.95, 3.0] },
];
j.glows = [{ position: [0, 0.9, -10], size: 0.8, kind: "far" }];

// ---------------------------------------------------------------- props
const TABLES = [[6.2, 4.4], [8.0, 4.4], [7.1, 5.3], [10.3, 5.6], [11.1, 4.8]];
const around = (tx, tz, angles, d = 0.5) => angles.map((a) => [tx + Math.cos(a) * d, tz + Math.sin(a) * d, tx, tz]);
const CHAIRS = [
  ...around(6.2, 4.4, [Math.PI, -Math.PI / 2]),
  ...around(8.0, 4.4, [0, -Math.PI / 2]),
  ...around(7.1, 5.3, [Math.PI / 2, Math.PI]),
  ...around(10.3, 5.6, [Math.PI, Math.PI / 2]),
  ...around(11.1, 4.8, [0, -Math.PI / 2]),
];
// a ring of flowers round the fountain, with gaps for the benches
const ring = [];
for (let deg = 0, n = 0; deg < 360; deg += 16, n++) {
  const a = (deg * Math.PI) / 180;
  const x = Math.cos(a) * 2.7;
  const z = Math.sin(a) * 2.7;
  if (Math.hypot(x - 3.4 * 0.78, z - 2.2 * 0.78) < 0.9 || Math.hypot(x + 3.4 * 0.78, z - 2.2 * 0.78) < 0.9) { /* keep the ring even; benches sit outside it */ }
  ring.push({ position: [+x.toFixed(2), 0, +z.toFixed(2)], radius: 0.42, seed: n + 1 });
}
const beds = [
  // along the park fence and the notice board
  ...[-11, -9.8, -8.6, -7.8].map((x, i) => ({ position: [x, 0, 1.2], radius: 0.4, seed: 40 + i })),
  { position: [-5.7, 0, 2.2], radius: 0.5, seed: 50 },
  // along the terrace fence
  ...[5.8, 7.4, 9.0, 10.6].map((x, i) => ({ position: [x, 0, 7.2], radius: 0.4, seed: 60 + i })),
  // by the stairs
  { position: [-1.9, 0, 10.4], radius: 0.5, seed: 70 },
  { position: [1.9, 0, 10.4], radius: 0.5, seed: 71 },
  { position: [-1.9, 0, 12.0], radius: 0.45, seed: 72 },
  { position: [1.9, 0, 12.0], radius: 0.45, seed: 73 },
  // at the shop fronts and the lane
  { position: [-5.3, 0, -5.05], radius: 0.38, seed: 80 },
  { position: [4.7, 0, -5.05], radius: 0.38, seed: 81 },
  { position: [-1.9, 0, -5.0], radius: 0.38, seed: 82 },
  { position: [1.9, 0, -5.0], radius: 0.38, seed: 83 },
  // by the houses on the south-west and the quay
  { position: [-9, 0, 5.2], radius: 0.45, seed: 90 },
  { position: [-5.3, 0, 6.3], radius: 0.4, seed: 91 },
  { position: [12.4, 0, -4.0], radius: 0.4, seed: 92 },
  { position: [12.4, 0, 5.0], radius: 0.4, seed: 93 },
];
j.props = {
  crates: [
    { position: [-4.9, 0, -5.4], rotationY: 0.3, size: 0.24 },
    { position: [-4.6, 0.24, -5.4], rotationY: -0.2, size: 0.18 },
    { position: [1.2, 0, -5.4], rotationY: 0.2, size: 0.22 },
    { position: [4.4, 0, -5.4], rotationY: -0.3, size: 0.22 },
  ],
  barrels: [
    { position: [-1.7, 0, -5.4], scale: 1 },
    { position: [4.7, 0, -5.3], scale: 1.1 },
    { position: [11.5, 0, 3.3], scale: 1 },
  ],
  produce: [
    { position: [-4.0, 0.37, -5.45], rotationY: 0.1, seed: 3 },
    { position: [-3.2, 0.37, -5.45], rotationY: -0.1, seed: 6 },
    { position: [2.0, 0.37, -5.4], rotationY: 0.2, seed: 9 },
    { position: [2.8, 0.37, -5.4], rotationY: -0.2, seed: 12 },
    { position: [3.6, 0.37, -5.4], rotationY: 0.1, seed: 15 },
  ],
  pots: [
    { position: [-5.2, 0, -5.4], seed: 1, scale: 1 },
    { position: [-1.9, 0, -5.3], seed: 2, scale: 1 },
    { position: [1.3, 0, -5.3], seed: 3, scale: 1 },
    { position: [4.6, 0, -5.3], seed: 4, scale: 1 },
    { position: [8.2, 0, 3.0], seed: 5, scale: 1 },
    { position: [11.2, 0, 3.0], seed: 6, scale: 1 },
    { position: [-10.0, 0, 5.1], seed: 7, scale: 1 },
    { position: [-6.2, 0, 6.4], seed: 8, scale: 1 },
  ],
  awnings: [
    // bakery: cream and terracotta
    { position: [-3.5, 0.96, -6.0], width: 2.0, reach: 0.55, drop: 0.16, colors: ["#efe3c4", "#c8553d"] },
    // produce stall canopy over the three counters: cream and sage, on poles
    { position: [2.8, 0.95, -5.9], width: 2.9, reach: 0.95, drop: 0.25, colors: ["#efe3c4", "#7ea46a"] },
    // café: long, cream and orange
    { position: [9.5, 0.96, 2.5], width: 3.6, reach: 0.6, drop: 0.16, colors: ["#efe3c4", "#d98240"] },
  ],
  planters: [],
  // The café terrace: a big striped parasol on a pole in the middle of three tables, two more tables to the east, chairs turned
  // in to the tables, a chalkboard at the entrance; and a chalkboard by the bakery counters.
  tables: TABLES.map(([x, z], i) => ({ position: [x, 0, z], radius: 0.3, seed: i + 1 })),
  chairs: CHAIRS.map(([x, z, tx, tz]) => ({ position: [x, 0, z], rotationY: Math.atan2(tx - x, tz - z) })),
  umbrellas: [{ position: [7.1, 0, 4.55], radius: 1.25, height: 1.7, colors: ["#efe3c4", "#d9c39a"] }],
  chalkboards: [
    { position: [5.6, 0, 6.0], rotationY: 0.15, seed: 1 },
    { position: [-2.6, 0, -4.9], rotationY: -0.2, seed: 2 },
  ],
  // the cat on the fountain
  statues: [{ position: [F.x, 0.2, F.z], scale: 1.3 }],
  flowers: [...ring.map((r) => r), ...beds],
  // The stone bridge over the canal at the middle right of the reference, with its round arch over the water, and the rowing boat
  // moored in the lower part of the canal.
  bridges: [{ position: [15.25, 0, -1.6], axis: "x", length: 5.3, width: 2.4, endHeight: 0.95, midHeight: 1.25, archSpan: 3.4, archRise: 0.85 }],
  boats: [{ position: [15.3, 0, 6.8], rotationY: 0.55, scale: 1.4 }],
};
j.bunting = [
  { from: [-1.5, 1.9, -6.3], to: [1.5, 1.9, -6.3], sag: 0.26, flags: 12, size: 0.12 },
  { from: [-1.5, 1.5, -6.4], to: [1.5, 1.65, -6.4], sag: 0.3, flags: 10, size: 0.11 },
];
j.posters = [
  { position: [-1.55, 0.62, -5.9], seed: 1, rotationZ: 0.05 },
];
j.signs = [{ position: [7.62, 1.45, 2.56], kind: "cup" }];
j.sign = { position: [-4.0, 1.3, -5.95] };
j.colliders = [];

// ---------------------------------------------------------------- things to do
j.interactables = [
  { id: "fountain", x: F.x, z: F.z, radius: 2.5, label: "Watch the water", verb: "look", text: "The fountain splashes round its stone cat, and the coins at the bottom wink. (Made up for this prototype square.)", approach: { x: 0, z: 2.0 }, facing: 0 },
  { id: "bench", x: -7.4, z: -1.2, radius: 1.0, label: "Sit under the oak", verb: "sit", approach: { x: -7.4, z: -0.5 }, facing: 0 },
  { id: "flowers", x: -2.6, z: -4.4, radius: 0.9, label: "Smell the bakery", verb: "look", text: "Warm bread and rain-wet stone. A very good smell. (Made up for this prototype square.)", approach: { x: -2.6, z: -4.0 } },
  { id: "notice", x: -5.6, z: 0.9, radius: 0.9, label: "Read the notice", verb: "look", text: "A notice: \"Lost, one blue button. Ask at the paw-print shop.\" (Made up for this prototype square.)", approach: { x: -5.6, z: 1.8 } },
  { id: "terrace", x: 9.2, z: 3.6, radius: 1.0, label: "Curl up by the café", verb: "sleep", approach: { x: 9.2, z: 3.6 }, facing: 0 },
  // the way south: the coast path to Meowshore Beach (it leaves the lower level past the fence gate)
  // the fork in the road beside the signpost: the old forest road leads, a long way on, to Gloomwhisk Castle
  { id: "to-gloomwhisk", x: -4.4, z: 18.4, radius: 1.4, label: "Follow the old forest road to Gloomwhisk Castle", verb: "travel", travel: { map: "gloomwhisk-castle", x: 0, z: 41, direction: 4 }, approach: { x: -4.4, z: 18.4 } },
  { id: "to-meowshore", x: 1, z: 19.4, radius: 1.6, label: "Follow the coast path to Meowshore Beach", verb: "travel", travel: { map: "meowshore-beach", x: 37.4, z: 13.4, direction: 6 }, approach: { x: 1, z: 19.4 } },
];

// ---------------------------------------------------------------- leafy trees and bushes (replacing the stock low-poly trees)
{
  const kinds = { tree: "round", "tree-high": "oak", "tree-crooked": "oak" };
  let seed = 1;
  const trees = j.pieces.filter((p) => p.piece.startsWith("tree")).map((p) => ({ position: p.position, kind: kinds[p.piece], scale: +((p.scale ?? 1) * (p.piece === "tree-high" ? 0.85 : p.piece === "tree-crooked" ? 0.75 : 0.95)).toFixed(2), seed: seed++ }));
  j.pieces = j.pieces.filter((p) => !p.piece.startsWith("tree"));
  // bushes: along the rim of the terrace (skipping the buildings, the lane, the stairs, the bridge and the canal side), round the
  // stairs, in the gardens and the park, along the terrace fence
  const bushes = [];
  let k = 0;
  for (let deg = 4; deg < 360; deg += 7) {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 13.0 * 0.93;
    const z = PLATEAU.z + Math.sin(a) * 10.4 * 0.93;
    if (x > 9.5 || inHouse(x, z, 1.1) || (Math.abs(x) < 3.4 && z > 8) || (Math.abs(x) < 2.6 && z < -6.5)) continue;
    bushes.push({ position: [+x.toFixed(2), 0, +z.toFixed(2)], kind: k % 3 === 2 ? "flowering" : "bush", scale: +(0.9 + ((k * 13) % 7) / 10).toFixed(2), seed: 100 + k++ });
  }
  const extra = [
    [-2.2, 10.7], [2.2, 10.7], [-2.5, 12.6], [2.5, 12.6], [-3.6, 13.3], [3.6, 13.3],
    [-12, 4.4], [-8.6, 4.3], [-6.7, 7.0], [-4.3, 6.6], [-7.2, 8.0],
    [-8.0, -4.8], [-11.6, -2.2], [-11.3, 1.1], [-6.5, -5.4],
    [-6.0, -5.2], [-0.9, -5.3], [1.0, -5.3], [5.0, -5.2],
    [5.6, 8.4], [8.2, 8.6], [11.0, 8.0], [12.2, -4.4], [12.2, 4.4],
    [-5.5, 2.4], [5.0, -0.2], [-9.6, 5.0],
  ];
  extra.forEach(([x, z], i) => bushes.push({ position: [x, 0, z], kind: i % 3 === 0 ? "flowering" : "bush", scale: +(0.85 + ((i * 7) % 6) / 10).toFixed(2), seed: 300 + i }));
  // Public furniture, as in the reference: the notice board on the left of the square (flowers along its top, a potted plant
  // beside it), a signpost on the lower middle path, and a bicycle by the cottages on the lower left.
  j.props.noticeBoards = [{ position: [-5.6, 0, 0.9], rotationY: 0, seed: 1 }];
  // A second signpost stands beside the way south, so the coast path to the beach can be seen from the street.
  j.props.signposts = [{ position: [-2.9, 0, 5.4], rotationY: 0.35, seed: 1 }, { position: [-1.4, 0, 15.6], rotationY: 0.3, seed: 2 }];
  j.props.bicycles = [{ position: [-8.3, 0, 5.95], rotationY: 0.12, seed: 1 }];
  j.props.flowers.push({ position: [-5.6, 1.58, 0.9], radius: 0.5, seed: 120 }, { position: [-5.0, 1.58, 0.9], radius: 0.3, seed: 121 });
  j.props.pots.push({ position: [-4.7, 0, 0.95], seed: 9, scale: 1.3 });
  j.props.trees = [...trees, ...bushes];
}

// ---------------------------------------------------------------- the edge of the world, the shores
// A small repeatable random sequence, so the layout comes out the same every time.
const rng = (() => {
  let state = 4711;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
})();
const T = terrainGrid;
const onTerrain = (x, z, m = 1.5) => x > T.minX + m && x < T.minX + T.cols * T.cell - m && z > T.minZ + m && z < T.minZ + T.rows * T.cell - m;
const isSurface = (x, z, name) => surfaceAt(T, x, z) === name;

// The world is an oval island of woodland round the village: its rim is a ring of solid shapes the cat cannot pass, hidden
// behind rows of trees that thicken and climb away into the fog.
const RIM = { x: 3, z: 4, rx: 21.5, rz: 17.5 };
const ellipsePerimeter = (scale) => 2 * Math.PI * Math.sqrt((((RIM.rx * scale) ** 2) + ((RIM.rz * scale) ** 2)) / 2);
const ringPoints = (scale, spacing, jitter = 0) => {
  const n = Math.max(8, Math.round(ellipsePerimeter(scale) / spacing));
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (jitter ? (rng() - 0.5) * jitter : 0);
    out.push([RIM.x + Math.cos(a) * RIM.rx * scale, RIM.z + Math.sin(a) * RIM.rz * scale]);
  }
  return out;
};
ringPoints(1.0, 1.3).forEach(([x, z], i) => {
  if (!onTerrain(x, z) || isWater(x, z)) return;
  j.colliders.push({ kind: "circle", id: "rim-" + i, x: +x.toFixed(2), z: +z.toFixed(2), r: 0.85 });
});

const woods = [];
let treeSeed = 600;
// Rows of woodland, nearest first. The far rows are sparser and use simpler trees (seeds from 5000 up).
const rows = [
  { scale: 1.03, spacing: 1.7, size: [1.15, 1.55], jitter: 0.04, far: false },
  { scale: 1.16, spacing: 2.1, size: [1.2, 1.7], jitter: 0.06, far: false },
  { scale: 1.32, spacing: 2.5, size: [1.3, 1.8], jitter: 0.06, far: false },
  { scale: 1.5, spacing: 3.0, size: [1.4, 1.9], jitter: 0.08, far: true },
  { scale: 1.72, spacing: 3.6, size: [1.5, 2.0], jitter: 0.08, far: true },
  { scale: 1.98, spacing: 4.2, size: [1.5, 2.1], jitter: 0.1, far: true },
];
let farSeed = 5000;
for (const row of rows) {
  for (const [x0, z0] of ringPoints(row.scale, row.spacing, row.jitter)) {
    const x = x0 + (rng() - 0.5) * 0.9;
    const z = z0 + (rng() - 0.5) * 0.9;
    // Not in the water, and the earth tracks stay open so they read as running on into the wood.
    if (!onTerrain(x, z) || isWater(x, z) || isSurface(x, z, "dirt")) continue;
    woods.push({ position: [+x.toFixed(2), 0, +z.toFixed(2)], kind: rng() < 0.38 ? "fir" : "wood", scale: +(row.size[0] + rng() * (row.size[1] - row.size[0])).toFixed(2), seed: row.far ? farSeed++ : treeSeed++ });
  }
}
// A thick hedge of bushes just inside the rim, with a few in flower.
const rimBushes = [];
ringPoints(0.965, 2.8, 0.05).forEach(([x, z], i) => {
  if (!onTerrain(x, z) || isWater(x, z) || isSurface(x, z, "dirt") || shoreAt(x, z) < 0.5) return;
  rimBushes.push({ position: [+x.toFixed(2), 0, +z.toFixed(2)], kind: i % 4 === 3 ? "flowering" : "bush", scale: +(1.0 + rng() * 0.5).toFixed(2), seed: 900 + i });
});
j.props.trees.push(...woods, ...rimBushes);

// Where the three earth tracks reach the rim there is a low gate of fences, so they read as paths into the wood, not as a wall.
const gate = (x, z, rot) => ({ piece: "fence", position: [x, 0, z], rotationY: rot });
j.pieces.push(...[-0.6, 0.4, 1.4].map((x) => gate(x, -13.35, -HP)), ...[0, 1, 2].map((x) => gate(x, 21.45, -HP)), ...[-2.4, -1.4, -0.4].map((z) => gate(23.5, z, 0)));

// Reeds, boulders and lily pads along the natural banks (the quay's stone walls get none). Candidates come from the shore field.
const inside = (x, z, scale = 1.0) => ((x - RIM.x) / (RIM.rx * scale)) ** 2 + ((z - RIM.z) / (RIM.rz * scale)) ** 2 < 1;
const reeds = [];
const rocks = [];
const lilies = [];
const farFrom = (list, x, z, d) => list.every((o) => Math.hypot(o.position[0] - x, o.position[2] - z) > d);
const spot = (kind) => {
  for (let tries = 0; tries < 6000; tries++) {
    const x = T.minX + 1 + rng() * (T.cols * T.cell - 2);
    const z = T.minZ + 1 + rng() * (T.rows * T.cell - 2);
    if (!inside(x, z, 1.12)) continue;
    const d = shoreAt(x, z);
    const water = isWater(x, z);
    if (kind === "reed" && !(water ? d < 0.28 : d < 0.22 && heightAt(T, x, z) < 0.01)) continue;
    if (kind === "rock" && !(!water && d > 0.12 && d < 0.5 && heightAt(T, x, z) < 0.01)) continue;
    if (kind === "lily" && !(water && d > 0.8 && d < 2.4)) continue;
    // Keep the boat, the bridge and the quay free.
    if (Math.hypot(x - 15.3, z - 6.8) < 1.9) continue;
    if (x > 11 && x < 19 && z > -4.5 && z < 1.2) continue;
    return [x, z];
  }
  return null;
};
for (let i = 0; i < 90 && reeds.length < 40; i++) {
  const p = spot("reed");
  if (p && farFrom(reeds, p[0], p[1], 2.4)) reeds.push({ position: [+p[0].toFixed(2), 0, +p[1].toFixed(2)], radius: +(0.45 + rng() * 0.4).toFixed(2), seed: 10 + reeds.length });
}
for (let i = 0; i < 60 && rocks.length < 14; i++) {
  const p = spot("rock");
  if (p && farFrom(rocks, p[0], p[1], 4.2)) rocks.push({ position: [+p[0].toFixed(2), 0, +p[1].toFixed(2)], scale: +(0.75 + rng() * 0.5).toFixed(2), seed: 20 + rocks.length });
}
for (let i = 0; i < 90 && lilies.length < 16; i++) {
  const p = spot("lily");
  if (p && farFrom(lilies, p[0], p[1], 3.2)) lilies.push({ position: [+p[0].toFixed(2), 0, +p[1].toFixed(2)], radius: +(0.7 + rng() * 0.8).toFixed(2), seed: 40 + lilies.length });
}
// Mooring posts along the quay beside the harbour steps, and on the bank where the boat is tied up.
const posts = [[12.75, 1.5, 0.62], [12.75, 2.7, 0.55], [12.75, 5.6, 0.6], [13.0, 8.1, 0.5], [13.05, 9.5, 0.55]].map(([x, z, height], i) => ({ position: [x, 0, z], height, seed: 60 + i }));
for (const [i, p] of posts.entries()) j.colliders.push({ kind: "circle", id: "post-" + i, x: p.position[0], z: p.position[2], r: 0.13 });
Object.assign(j.props, { reeds, rocks, lilies, posts });

// The far bank's landing: a lamp, a few beds and a bush or two, so it is a place, not a bare slab.
j.lamps.push({ head: [18.5, 1.95, -3.5] });
j.props.flowers.push({ position: [19.6, 0.8, 0.45], radius: 0.5, seed: 130 }, { position: [18.0, 0.8, 0.5], radius: 0.4, seed: 131 }, { position: [20.2, 0.8, -3.4], radius: 0.45, seed: 132 });
j.props.trees.push({ position: [21.6, 0, 1.6], kind: "flowering", scale: 1.2, seed: 140 }, { position: [21.4, 0, -4.6], kind: "bush", scale: 1.3, seed: 141 });
console.log("woods", woods.length, "rim bushes", rimBushes.length, "reeds", reeds.length, "rocks", rocks.length, "lilies", lilies.length, "colliders", j.colliders.length);

fs.writeFileSync(P, JSON.stringify(j, null, 2) + "\n");
console.log("layout 2 written; rim trees:", rimTrees.length);
