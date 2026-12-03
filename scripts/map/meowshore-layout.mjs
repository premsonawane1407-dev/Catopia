// Meowshore Beach: the seaside region of Pawsfield, west of Little Errand. A curved bay of golden sand with the sea to the north,
// a rocky headland and lighthouse in the north-west, a cliff viewpoint in the west, a tropical garden behind the beach, the
// fishing village on its raised terrace in the south-east, a harbour with piers and boats in the north-east, and a path
// east to Little Errand. World: x to the right (east), z toward the camera (south), so the sea is at the top of the screen.
//
// This writes features/game/world/map/maps/meowshore-beach.json.
// Run it with: node scripts/run-ts.mjs scripts/map/meowshore-layout.mjs   (PREVIEW=x0,x1,z0,z1 prints the ground as text)
// It uses the game's own terrain code, so everything is only put where the ground really is what it should be.
import fs from "node:fs";
import path from "node:path";
import { mapSchema } from "../../features/game/world/map/map-schema";
import { heightAt, rasterizeTerrain, shoreDistances, surfaceAt } from "../../features/game/world/map/terrain";

const OUT = path.resolve(process.cwd(), "features/game/world/map/maps/meowshore-beach.json");
const HP = Math.PI / 2;
const R = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });

// A small repeatable random sequence, so the layout is the same every run.
let seedState = 20261129;
const rng = () => {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
};
const jitter = (v, amount) => v + (rng() - 0.5) * 2 * amount;

const j = {
  format: 1,
  id: "meowshore-beach",
  name: "Meowshore Beach",
  sample: true,
  camera: { fov: 28, pitch: 34, distance: 14, catScreen: 0.115, target: [0, 0.9, -0.9], follow: R(-33, 37, -24, 17),
    // The camera looks out to sea from the end of the pier and the cliff lookout (see player/camera-director.ts).
    zones: [
      { id: "pier-end", rect: R(18.5, 25.5, -27, -16), margin: 2.5, shot: { pitch: 2, bias: { z: -0.9 } } },
      { id: "lookout", rect: R(-38.5, -31.5, -1, 9), margin: 2.5, shot: { pitch: 3, height: 0.2, bias: { z: -0.5 } } },
    ],
  },
  walkBounds: R(-37, 41, -25.5, 20.5),
  spawn: { x: 37.4, z: 13.4, direction: 6 },
  // the sea is loud on the beach, the wind stronger up on the headland, the gulls call now and then
  ambience: { sea: 1, wind: 0.5, gulls: 0.9, room: "none" },
};

// ---------------------------------------------------------------- the ground
const LAND = [[-38, 8], [-39, -2], [-36, -12], [-34, -22], [-28, -27], [-22, -24], [-20, -14], [-16, -7], [-9, -4.5], [0, -3.6], [9, -4.6], [15, -7.5], [21, -9], [26, -10], [33, -9], [38, -5], [44, -1], [48, 12], [48, 40], [0, 42], [-38, 40], [-44, 22]];
j.terrain = {
  size: [102, 84],
  center: [-1, -2],
  surface: "water",
  repeat: +(0.273 * 102).toFixed(2),
  cell: 0.06,
  sea: true,
  wall: "rock",
  paint: [
    // all the land is sand to begin with: what grass is not painted over it is beach
    { surface: "sand", height: 0, blob: { points: LAND, wobble: 0.22 } },
  ],
};
const P = j.terrain.paint;

// ---- the meadow behind the beach, the garden, the village terrace
P.push({ surface: "grass", blob: { points: [[-34, 14], [-33, 8], [-27, 3.5], [-19, 1.5], [-10, 5.5], [-3, 7], [6, 6.5], [14, 4.2], [19, 0.8], [27, -0.5], [36, 0.5], [42, 4], [46, 12], [46, 38], [0, 40], [-36, 38]], wobble: 0.35 } });


// ---- the western headland: a raised grassy promontory with the lighthouse at its tip and the cliff viewpoint on its sea side
const HEADLAND = [[-37, 11], [-38.5, 1], [-36, -11], [-33, -21], [-28.5, -26], [-24, -22.5], [-23.2, -13], [-24.2, -5.5], [-27, 3.5], [-28.5, 10.5], [-32, 13.5]];
const HL = 1.5;
P.push({ surface: "grass", height: HL, blob: { points: HEADLAND, wobble: 0.3 } });
// bare rock round the cliff edge and the tip
P.push({ surface: "rock", height: HL, blob: { points: [[-33.5, -17], [-30.5, -23], [-27, -24], [-24.8, -20.5], [-27, -16.5], [-31, -15]], wobble: 0.25 } });
P.push({ surface: "rock", height: HL, blob: { points: [[-38, 2], [-36.5, -5], [-33.5, -4], [-34, 2.5], [-36, 6]], wobble: 0.25 } });
// the lighthouse's stone platform and the earth path winding to it from the steps
P.push({ surface: "paving", height: HL, circle: { x: -29, z: -19.5, r: 3.1 } });
P.push({ surface: "dirt", height: HL, path: { points: [[-27, -4.5, 1.5], [-29, -7, 1.5], [-28, -10.5, 1.5], [-30.5, -13.5, 1.5], [-29.2, -16.4, 1.6]], wobble: 0.1 } });
P.push({ surface: "dirt", height: HL, path: { points: [[-27.5, -4.5, 1.4], [-30, -3, 1.4], [-33.2, -1.5, 1.4], [-34.2, 1.6, 1.6]], wobble: 0.1 } });
// the stone steps from the beach up to the headland (nine steps of a hand's height)
P.push({ surface: "rock", height: HL, rect: R(-27.6, -24.2, -5.4, -3.4) });
P.push({ surface: "paving", rect: R(-27.4, -24.0, -5.2, -3.6), stairs: { axis: "x", from: HL, to: 0, tread: 0.38 } });
// the lookout: a paved ledge on the sea side of the hill
P.push({ surface: "paving", height: HL, blob: { points: [[-37.2, 4.2], [-35.4, 1.2], [-33.6, 2.4], [-33.8, 5.6], [-35.6, 7]], wobble: 0.05 } });
// a second way up from the meadow, in the south
P.push({ surface: "rock", height: HL, rect: R(-31.8, -28.6, 10.4, 12.2) });
P.push({ surface: "paving", rect: R(-31.6, -28.8, 12.0, 15.0), stairs: { axis: "z", from: HL, to: 0, tread: 0.33 } });
P.push({ surface: "dirt", path: { points: [[-30.2, 15.3, 1.8], [-27.5, 17.5, 1.8], [-22.5, 18, 1.8], [-16, 16.5, 1.8], [-9, 15.5, 1.8]], wobble: 0.1 } });

// ---- rocky flats on the east flank of the headland, with tide pools
P.push({ surface: "rock", blob: { points: [[-22.8, -16.5], [-20.6, -13.8], [-19.4, -9.2], [-20.2, -5.4], [-22.8, -3.6], [-23.4, -9], [-23, -13.5]], wobble: 0.3 } });
P.push({ surface: "water", blob: { points: [[-21.8, -10.5], [-20.8, -9.7], [-20.5, -8.6], [-21.6, -8.1], [-22.2, -9.2]], wobble: 0.1 } });
P.push({ surface: "water", blob: { points: [[-22.0, -14.6], [-21.0, -14.2], [-20.9, -13.2], [-21.9, -12.9]], wobble: 0.08 } });

// ---- the harbour in the north-east: a stone quay along the shore, a breakwater of rock enclosing the water
P.push({ surface: "paving", path: { points: [[14, -6.6, 2.2], [20, -9.4, 2.4], [27, -9.1, 2.6], [33, -8.4, 2.4], [37.5, -5.6, 2.2]], wobble: 0.05 } });
P.push({ surface: "rock", height: 0.5, blob: { points: [[33.5, -8.6], [37, -11.5], [38.5, -17.5], [36.2, -23], [33.6, -23.2], [35.4, -17.5], [34.6, -12.5], [32.5, -9.8]], wobble: 0.18 } });
P.push({ surface: "paving", height: 0.5, path: { points: [[34.0, -10.5, 1.0], [36.2, -14.5, 1.0], [35.6, -19, 1.0]], wobble: 0.05 } });

// ---- the beach promenade, the village, the tropical garden
P.push({ surface: "paving", path: { points: [[-19, 6.2, 1.6], [-8, 6.9, 1.6], [4, 6.2, 1.6], [14, 5.4, 1.6]], wobble: 0.08 } });
// the village lanes: one along the middle, one in the south, and a cross lane down to the beach
P.push({ surface: "paving", rect: R(6.5, 41, 12.4, 14.4) });
P.push({ surface: "paving", rect: R(6.5, 41, 19.2, 20.8) });
P.push({ surface: "paving", rect: R(14.5, 16.1, 5.4, 20.8) });
P.push({ surface: "paving", rect: R(25.5, 27.1, 5.4, 20.8) });
P.push({ surface: "paving", rect: R(36.0, 37.6, 12.4, 20.8) });
// a small square with a well in front of the market
P.push({ surface: "paving", ellipse: { x: 21, z: 13.4, rx: 3.6, rz: 2.2 } });
// the garden: beds, a pond, winding stone paths
P.push({ surface: "bed", blob: { points: [[-12, 9], [-7, 8.2], [-2, 9.4], [1, 12.5], [-1, 16.6], [-7, 17.8], [-12.5, 15.5], [-14, 12]], wobble: 0.2 } });
P.push({ surface: "water", blob: { points: [[-8.8, 11.4], [-5.8, 10.8], [-3.6, 12.4], [-4.4, 14.8], [-7.4, 15.4], [-9.6, 13.8]], wobble: 0.14 } });
P.push({ surface: "paving", path: { points: [[-12, 7.8, 1.3], [-9, 9.5, 1.3], [-9.6, 12.4, 1.3], [-8.6, 16, 1.3], [-4.6, 17, 1.3], [-0.6, 15.4, 1.3], [1.4, 12.6, 1.3], [4.6, 10.6, 1.3], [6.8, 12.4, 1.3]], wobble: 0.05 } });
P.push({ surface: "paving", rect: R(-0.2, 3.4, 4.0, 7.4) });
// the east way, an earth track to Little Errand
P.push({ surface: "dirt", path: { points: [[41, 13.4, 2.2], [44, 13.2, 2.2], [47, 12.8, 2.2]], wobble: 0.08 } });
// the track up to the hill houses, and a rise in the south-east for two of them
P.push({ surface: "grass", height: 0.6, blob: { points: [[30, 16.2], [36, 15.8], [39.6, 17.5], [39, 20.4], [33, 21], [29.5, 19.2]], wobble: 0.15 } });
P.push({ surface: "paving", rect: R(36.0, 37.6, 15.6, 20.8) });

export const GRID = () => rasterizeTerrain(mapSchema.shape.terrain.parse(j.terrain));

if (process.env.PREVIEW) {
  const [x0, x1, z0, z1] = process.env.PREVIEW.split(",").map(Number);
  const g = GRID();
  const step = +(process.env.STEP || 1);
  const glyph = { water: "~", sand: ".", grass: "g", rock: "R", paving: "p", cobbles: "c", dirt: "d", bed: "b", road: "r" };
  console.log(`x ${x0}..${x1}, z ${z0}..${z1}`);
  for (let z = z0; z <= z1; z += step) {
    let row = String(z).padStart(4) + " ";
    for (let x = x0; x <= x1; x += step) {
      const s = surfaceAt(g, x, z);
      const h = heightAt(g, x, z);
      row += h > 0.05 ? (s === "water" ? "~" : s[0].toUpperCase()) : glyph[s] ?? "?";
    }
    console.log(row);
  }
  process.exit(0);
}

// ---------------------------------------------------------------- ground helpers
const grid = GRID();
const shore = shoreDistances(grid, 25);
const shoreAt = (x, z) => {
  const c = Math.min(grid.cols - 1, Math.max(0, Math.floor((x - grid.minX) / grid.cell)));
  const r = Math.min(grid.rows - 1, Math.max(0, Math.floor((z - grid.minZ) / grid.cell)));
  return shore[r * grid.cols + c] / 25;
};
const surf = (x, z) => surfaceAt(grid, x, z);
const isWater = (x, z) => surf(x, z) === "water";
const level = (x, z) => heightAt(grid, x, z);
// land at ground level (not water, not raised) with at least m of dry ground round it
const dry = (x, z, m = 0.4) => [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([dx, dz]) => !isWater(x + dx, z + dz) && level(x + dx, z + dz) < 0.05);
const onSurface = (x, z, ...names) => names.includes(surf(x, z));

// ---------------------------------------------------------------- buildings
const house = (x0, cols, zFront, depth, style, floors, roof, extra = {}) => ({ x0, cols, zFront, depth, style, floors, roof, windowBoxes: true, ...extra });
j.houses = [
  // 0-2: beach huts on the back of the sand, with bright painted roofs
  house(-13, 3, 3.6, 2, "wood", ["cdc"], "roof-high-gable", { roofColor: "coral", roofScaleY: 0.75 }),
  house(-6.5, 3, 3.9, 2, "wood", ["cdc"], "roof-high-gable", { roofColor: "teal", roofScaleY: 0.75 }),
  house(6.4, 3, 3.7, 2, "wood", ["cdc"], "roof-high-gable", { roofColor: "mustard", roofScaleY: 0.75 }),
  // 3-8: the north row of the village, fronts to the middle lane
  house(7.5, 5, 11, 3, "stone", ["cbdac", "cabac"], "roof-high-gable", { roofColor: "teal", roofScaleY: 0.95, chimneyAt: 3 }),
  house(17.2, 4, 11, 3, "wood", ["cadc", "cbac"], "roof-high-gable", { roofColor: "coral", roofScaleY: 0.9, chimneyAt: 1 }),
  house(22.1, 3, 10.6, 2, "stone", ["cdc", "cbc"], "roof-high-gable", { roofColor: "slate", roofScaleY: 0.9, chimneyAt: 0 }),
  house(28, 4, 11, 3, "wood", ["cbdc", "cabc", "cbac"], "roof-high-gable", { roofColor: "mustard", roofScaleY: 0.8, chimneyAt: 2 }),
  house(32.7, 3, 10.7, 2, "stone", ["cdc", "cac"], "roof-high-gable", { roofColor: "terracotta", roofScaleY: 0.95, chimneyAt: 1 }),
  house(38.2, 3, 11, 3, "wood", ["cdc", "cbc"], "roof-high-gable", { roofColor: "teal", roofScaleY: 0.9 }),
  // 9-12: the south row
  house(9, 4, 18.3, 2, "wood", ["cdbc"], "roof-high-gable", { roofColor: "moss", roofScaleY: 0.8 }),
  house(17, 3, 18.3, 2, "wood", ["cdc", "cac"], "roof-high-gable", { roofColor: "coral", roofScaleY: 0.9, chimneyAt: 0 }),
  house(28, 4, 18.3, 2, "stone", ["cbdc", "cabc"], "roof-high-gable", { roofColor: "slate", roofScaleY: 0.8, chimneyAt: 3 }),
  house(32.4, 3, 17.2, 2, "stone", ["cdc", "cac"], "roof-high-gable", { roofColor: "terracotta", roofScaleY: 0.9 }),
  // 13: the lighthouse keeper's cottage, on the headland
  house(-34.5, 3, -11.6, 2, "stone", ["cdc", "cbc"], "roof-high-gable", { roofColor: "terracotta", roofScaleY: 0.95, chimneyAt: 2 }),
  // 14-15: the harbour master's hut and the net store on the quay
  house(29.3, 3, -5.6, 2, "wood", ["cdc"], "roof-high-gable", { roofColor: "slate", roofScaleY: 0.8 }),
  house(16.2, 3, -5.4, 2, "wood", ["cdc"], "roof-high-gable", { roofColor: "mustard", roofScaleY: 0.75 }),
];
// What makes each house its own: dormers, balconies, ivy.
Object.assign(j.houses[3], { dormers: [1, 3], balcony: { floor: 1, from: 1, to: 3 } });
Object.assign(j.houses[4], { dormers: [1], ivy: [{ col: 0, height: 1.8 }], balcony: { floor: 1, from: 1, to: 2 } });
Object.assign(j.houses[5], { dormers: [1] });
Object.assign(j.houses[6], { dormers: [1, 2], balcony: { floor: 2, from: 1, to: 2 }, ivy: [{ col: 3, height: 2.4 }] });
Object.assign(j.houses[7], { dormers: [1], ivy: [{ col: 2, height: 1.4 }] });
Object.assign(j.houses[8], { dormers: [1] });
Object.assign(j.houses[11], { dormers: [1, 2] });
Object.assign(j.houses[12], { dormers: [1] });
Object.assign(j.houses[13], { dormers: [1], ivy: [{ col: 0, height: 1.6 }] });
const rects = j.houses.map((h) => ({ x0: h.x0 - 0.5, x1: h.x0 + h.cols - 0.5, z0: h.zFront - h.depth + 0.5, z1: h.zFront + 0.5 }));
const inHouse = (x, z, m = 1.0) => rects.some((r) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m);

// ---------------------------------------------------------------- model pieces: benches, fences, the gazebo, market stalls
const fenceRow = (x0, x1, z, rot = -HP) => { const out = []; for (let x = x0; x <= x1 + 1e-9; x += 1) out.push({ piece: "fence", position: [x, 0, z], rotationY: rot }); return out; };
const fenceCol = (x, z0, z1) => { const out = []; for (let z = z0; z <= z1 + 1e-9; z += 1) out.push({ piece: "fence", position: [x, 0, z], rotationY: 0 }); return out; };
j.pieces = [
  // benches along the promenade, facing the sea (north)
  { piece: "stall-bench", position: [-15.5, 0, 5.4], rotationY: HP },
  { piece: "stall-bench", position: [-1.5, 0, 5.2], rotationY: HP },
  { piece: "stall-bench", position: [10.5, 0, 4.7], rotationY: HP },
  // the harbour: a bench by the pier root
  { piece: "stall-bench", position: [19.5, 0, -7.2], rotationY: HP },
  // the lookout benches
  { piece: "stall-bench", position: [-36.0, 0.16, 2.2], rotationY: -HP },
  { piece: "stall-bench", position: [-36.0, 0.16, 6.0], rotationY: -HP },
  // the garden: a bench by the pond and one on the path
  { piece: "stall-bench", position: [-2.2, 0, 8.4], rotationY: 0 },
  { piece: "stall-bench", position: [-10.8, 0, 17.2], rotationY: HP },
  // the gazebo in the garden: four posts two high, a pointed roof, a bench inside
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => [{ piece: "pillar-wood", position: [-5 + a * 1.2, 0, 17 + b * 1.2] }, { piece: "pillar-wood", position: [-5 + a * 1.2, 1, 17 + b * 1.2], solid: false }]),
  { piece: "roof-point", position: [-5, 2, 17], scale: [3.2, 1.3, 3.2], solid: false },
  { piece: "stall-bench", position: [-5, 0, 17.8], rotationY: 0 },
  // fences: the village's south edge, the east side, the lighthouse path's cliff edge, the garden
  ...fenceRow(6, 14, 21.4),
  ...fenceRow(26.5, 36, 21.4),
  ...fenceCol(41.2, 15, 20),
  ...fenceRow(-14, -10, 12.6),
  ...fenceCol(-37.6, -14, -8),
  // market stalls against the fronts of the north row, and a counter for the fishing shop
  { piece: "stall", position: [18.0, 0, 12.1], rotationY: HP },
  { piece: "stall", position: [18.8, 0, 12.1], rotationY: HP },
  { piece: "stall", position: [19.6, 0, 12.1], rotationY: HP },
];

// ---------------------------------------------------------------- lamps
const lamp = (x, z) => ({ head: [x, 1.95, z] });
j.lamps = [
  // the harbour quay and the piers
  lamp(18.6, -7.6), lamp(25.4, -8.2), lamp(31.8, -7.6), lamp(23.4, -20.2), lamp(20.6, -20.2), lamp(30.4, -18.2),
  // the promenade
  lamp(-17.5, 6.4), lamp(-9, 6.0), lamp(3, 5.6), lamp(12, 4.7),
  // the village
  lamp(8.4, 13.2), lamp(15.4, 13.2), lamp(21, 15.8), lamp(26.3, 13.2), lamp(32, 13.2), lamp(36.8, 13.2), lamp(15.4, 19.9), lamp(26.3, 19.9), lamp(36.8, 19.9),
  // the garden, the lookout, the lighthouse path
  lamp(-3.4, 10.2), lamp(-9.8, 10), lamp(-33.4, 4.6), lamp(-28.4, -6.4), lamp(-30.6, -14.4), lamp(-26.2, -17.6),
];
// the lighthouse lantern's glow, high over the platform (the beam itself is drawn by the scene)
j.glows = [{ position: [-29, 8.4, -19.5], size: 3.2, kind: "far" }];
j.bunting = [
  { from: [16.2, 2.2, 12.9], to: [26.4, 2.4, 12.9], sag: 0.5, flags: 22, size: 0.12 },
  { from: [26.6, 2.3, 12.9], to: [36.4, 2.1, 12.9], sag: 0.5, flags: 20, size: 0.12 },
  { from: [-9, 2.1, 6.2], to: [3, 2.1, 6.0], sag: 0.6, flags: 22, size: 0.12 },
];
j.posters = [];
j.signs = [{ position: [8.8, 1.6, 11.6], kind: "paw" }];

// ---------------------------------------------------------------- placing things on the real ground
const near = (list, x, z, d) => list.some((o) => Math.hypot(o.position[0] - x, o.position[2] - z) < d);
const roundTo = (v) => +v.toFixed(2);
const at3 = (x, z, y = 0) => [roundTo(x), y, roundTo(z)];
const clean = (list) => list;

// ---------------------------------------------------------------- the coast: piers, the lighthouse, palms, decorations, boats, animals
const decor = [];
const dec = (kind, x, z, extra = {}) => decor.push({ kind, position: at3(x, z, extra.y ?? 0), rotationY: roundTo(extra.rot ?? 0), scale: extra.scale ?? 1, seed: Math.floor(rng() * 9000) + 1 });
const docks = [
  { position: [22, -15.5], axis: "z", length: 12.2, width: 2.2, height: 0.16, rails: true, seed: 1 },
  { position: [29, -14.6], axis: "z", length: 8.8, width: 1.7, height: 0.16, rails: true, seed: 2 },
  { position: [22, -21.5], axis: "x", length: 7.4, width: 1.8, height: 0.16, rails: true, seed: 3 },
  // the lookout on the headland, and a wooden bridge over the garden pond
  { position: [-35.7, 4.1], axis: "z", length: 5.2, width: 2.6, height: 0.16, rails: true, seed: 4 },
  { position: [-6.6, 13.1], axis: "x", length: 6.0, width: 1.4, height: 0.16, rails: true, seed: 5 },
];
const lighthouses = [{ position: [-29, -19.5], scale: 1, seed: 7 }];

// Beach: umbrella spots with loungers, towels, sandcastles and buckets around them, spread over the sand and not in rows.
const BEACH = [-17, 17, -2.4, 3.6];
const sandy = (x, z) => onSurface(x, z, "sand") && dry(x, z, 0.5) && shoreAt(x, z) > 0.9 && !inHouse(x, z, 0.8);
const umbrellas = [];
const spots = [[-11.5, 0.4, 0.3], [-5.5, -0.9, -0.5], [-0.5, 0.8, 0.4], [5.2, -0.6, -0.2], [10.6, 1.2, 0.5], [14.3, -0.4, 0.2]];
const UMB = [["#f4f0e4", "#e0654a"], ["#f4f0e4", "#3a9a9a"], ["#f4f0e4", "#e9b43c"], ["#f4f0e4", "#4a78b8"], ["#f4f0e4", "#d9707e"], ["#f4f0e4", "#5fb87a"]];
spots.forEach(([x, z, rot], i) => {
  if (!sandy(x, z)) return;
  umbrellas.push({ position: at3(x, z), radius: roundTo(1.1 + rng() * 0.3), height: roundTo(1.7 + rng() * 0.3), colors: UMB[i % UMB.length] });
  dec("lounger", x - 0.9, z + 1.0, { rot: rot * 0.3 + 0.2 });
  if (i % 2 === 0) dec("lounger", x + 0.95, z + 0.9, { rot: -0.15 + rot * 0.2 });
  dec("towel", x + (i % 2 ? -1.3 : 1.6), z - 0.3, { rot: rng() * 0.6 - 0.3 });
  if (i % 3 === 0) { dec("sandcastle", x + 2.1, z + 0.4, { scale: 0.8 + rng() * 0.5 }); dec("bucket", x + 2.7, z + 0.9, { rot: rng() * 6 }); }
});
// A loose scatter of the small things, at the tide line and across the dry sand.
function sprinkle(kind, n, zMin, zMax, gap, extra = () => ({})) {
  const placed = [];
  let tries = 0;
  while (placed.length < n && tries++ < 3000) {
    const x = BEACH[0] + rng() * (BEACH[1] - BEACH[0]);
    const z = zMin + rng() * (zMax - zMin);
    if (!onSurface(x, z, "sand") || !dry(x, z, 0.3) || near(placed.map((p) => ({ position: [p[0], 0, p[1]] })), x, z, gap)) continue;
    if (decor.some((d) => Math.hypot(d.position[0] - x, d.position[2] - z) < 0.9)) continue;
    placed.push([x, z]);
    dec(kind, x, z, { rot: rng() * 6.28, ...extra() });
  }
}
sprinkle("shell", 34, -3.6, 4, 1.1, () => ({ scale: 0.8 + rng() * 0.8 }));
sprinkle("starfish", 9, -3.4, -0.8, 2.6, () => ({ scale: 0.8 + rng() * 0.6 }));
sprinkle("pebbles", 8, -3, 3, 3.4, () => ({ scale: 0.8 + rng() * 0.8 }));
sprinkle("seaweed", 10, -3.7, -2.4, 3.2, () => ({ scale: 0.9 + rng() * 0.6 }));
sprinkle("driftwood", 5, -3, 1.5, 6, () => ({ scale: 0.7 + rng() * 0.7 }));
sprinkle("beachgrass", 24, 3.1, 6.2, 1.6, () => ({ scale: 0.9 + rng() * 0.7 }));
// Paw prints from the dunes down to the water, in three trails.
[[-8.6, 2.4, 0.15], [3.2, 2.9, -0.1], [-1.2, 1.6, 0.05]].forEach(([x, z, rot]) => { if (sandy(x, z)) dec("footprints", x, z, { rot }); });
// A rowboat pulled up on the sand, nets and baskets by the huts.
if (sandy(-9.2, 1.9)) dec("rowboat", -9.2, 1.9, { rot: 0.4 });
dec("crabpot", -12.6, 5.0, { rot: 0.5 });
dec("cavemouth", -34.2, 13.75, { rot: 0 });
dec("net", -3.0, 5.2, { rot: 0 });
dec("basket", -4.4, 5.0, {});
dec("ringbuoy", -7.6, 5.3, { rot: 0 });

// The rocky flats on the headland's flank: tide pools, seaweed, pebbles, a crab pot, a half-buried chest in a hidden nook.
dec("tidepool", -21.3, -10.5, { scale: 1.2 });
dec("tidepool", -21.5, -14.0, { scale: 0.9 });
dec("tidepool", -21.4, -6.2, { scale: 0.8 });
[[-21.6, -8.0], [-20.4, -11.6], [-21.0, -15.2], [-20.2, -6.9]].forEach(([x, z], i) => { dec("seaweed", x, z, { rot: i, scale: 1.1 }); dec("pebbles", x + 0.6, z + 0.4, {}); });
dec("shell", -20.9, -12.8, { scale: 1.6 });

// The harbour: crates, baskets, nets, drying racks, crab pots, buoys, an anchor, rowboats on the quay and fish.
[[17.3, -7.6, 0.2], [20.2, -8.0, -0.1], [25.9, -8.3, 0.3], [31.0, -8.2, 0.0], [34.2, -7.0, 0.4]].forEach(([x, z, r], i) => { dec(["crabpot", "basket", "crabpot", "basket", "crabpot"][i], x, z, { rot: r }); });
dec("net", 23.4, -6.6, { rot: 0.1 });
dec("net", 28.4, -6.8, { rot: -0.1 });
dec("fishrack", 36.0, -5.6, { rot: 0.0 });
dec("fishrack", 15.0, -6.0, { rot: 0.0 });
dec("anchor", 26.4, -7.0, { rot: 0.6 });
dec("rowboat", 21.0, -6.1, { rot: -0.15 });
dec("rowboat", 31.5, -5.0, { rot: 0.2 });
dec("ringbuoy", 21.0, -22.2, { rot: 0, y: 0.16 });
dec("basket", 21.7, -17.6, { y: 0.16 });
dec("basket", 22.3, -14.6, { y: 0.16 });
dec("buoy", 15, -14, {});
dec("buoy", 17.6, -23.5, {});
dec("buoy", 27, -22.6, {});
dec("buoy", 9, -10, {});
dec("buoy", -6, -11, {});

// Palms: along the back of the beach, round the garden and the harbour, and a few on the headland. Never in rows.
const palms = [];
{
  const ok = (x, z) => !inHouse(x, z, 1.2) && !isWater(x, z) && level(x, z) < 0.05 && !onSurface(x, z, "paving", "dirt", "bed") && shoreAt(x, z) > 0.8;
  const spread = (box, count, gap, test = ok) => {
    let tries = 0;
    let made = 0;
    while (made < count && tries++ < 4000) {
      const x = box[0] + rng() * (box[1] - box[0]);
      const z = box[2] + rng() * (box[3] - box[2]);
      if (!test(x, z) || near(palms, x, z, gap)) continue;
      palms.push({ position: at3(x, z), scale: roundTo(0.85 + rng() * 0.5), lean: roundTo(0.15 + rng() * 0.45), seed: palms.length + 1 });
      made++;
    }
  };
  spread([-18, 19, 3.8, 6.3], 7, 4.6);
  spread([-15, 3, 8, 19], 6, 4.2);
  spread([13, 36, -8, -3], 4, 5.5);
  spread([-18, -8, 6.2, 12], 3, 4);
  spread([36, 41, 3, 12], 4, 3.6);
  spread([-27, -20, 6, 14], 4, 3.5);
}
// Palms that lean away from the sea: turn each palm to face the shore (their lean is toward +x in their own turn).
const coast = {
  docks,
  lighthouses,
  palms,
  decor: clean(decor),
  boats: [
    { kind: "fishing", position: [24.9, 0, -14.4], rotationY: HP + 0.05, scale: 1, seed: 1 },
    { kind: "fishing", position: [19.1, 0, -17.6], rotationY: -HP + 0.12, scale: 1.05, seed: 2 },
    { kind: "row", position: [27.3, 0, -18.4], rotationY: HP - 0.3, scale: 1, seed: 3 },
    { kind: "sail", position: [11, 0, -19.5], rotationY: 0.5, scale: 1.1, seed: 4 },
    { kind: "sail", position: [-6, 0, -17], rotationY: -0.4, scale: 1.0, seed: 5 },
    { kind: "sail", position: [3, 0, -32], rotationY: 0.2, scale: 1.25, seed: 6 },
    { kind: "fishing", position: [-12, 0, -26], rotationY: 2.4, scale: 1, seed: 7 },
    { id: "skipper-boat", kind: "row", position: [30.9, 0, -16.5], rotationY: HP, scale: 1.05, seed: 9 },
  ],
  npcs: [
    { id: "fisherman", name: "Old Haddock", position: [21.4, 0.16, -12.8], coat: "storm", direction: 2, pose: "sit", scale: 1.05 },
    { id: "keeper", name: "Mr. Beacon", position: [-31.4, 0, -17.8], coat: "tuxedo", direction: 2, pose: "sit", scale: 1 },
    { id: "shell-kitten", name: "Pip", position: [-9.8, 0, -1.8], coat: "biscuit", direction: 4, pose: "sit", scale: 0.82 },
    { id: "skipper", name: "Skipper Salem", position: [33, 0, -7.6], coat: "midnight", direction: 6, pose: "sit", scale: 1 },
  ],
  creatures: [
    { kind: "gull", position: [-2, 0, -1.4], radius: 3.2, count: 4, seed: 1 },
    { kind: "gull", position: [14, 0, 0.8], radius: 2.2, count: 3, seed: 2 },
    { kind: "gull", position: [26.5, 0.5, -7.4], radius: 2, count: 3, seed: 3 },
    { kind: "gull", position: [0, 0, -12], radius: 11, count: 6, seed: 4 },
    { kind: "gull", position: [24, 0, -16], radius: 9, count: 3, seed: 5 },
    { kind: "gull", position: [-28, 0, -22], radius: 8, count: 3, seed: 6 },
    { kind: "crab", position: [-6, 0, -3.2], radius: 3.6, count: 3, seed: 1 },
    { kind: "crab", position: [8, 0, -3.4], radius: 3.2, count: 2, seed: 2 },
    { kind: "crab", position: [-21.2, 0, -11], radius: 1.4, count: 3, seed: 3 },
    { kind: "butterfly", position: [-6.5, 0, 13], radius: 4.2, count: 5, seed: 1 },
    { kind: "butterfly", position: [-9.5, 0, 8.6], radius: 3, count: 3, seed: 2 },
    { kind: "butterfly", position: [13, 0, 8], radius: 3.4, count: 3, seed: 3 },
  ],
};
j.coast = coast;

// ---------------------------------------------------------------- props: umbrellas, flowers, trees, crates and the market
const FLOWERS = [];
const flower = (x, z, r = 0.4) => FLOWERS.push({ position: at3(x, z), radius: r, seed: FLOWERS.length + 1 });
// the garden's beds, the beach edge, and the foot of every house
for (let k = 0; k < 40; k++) {
  const x = -13 + rng() * 14;
  const z = 8.5 + rng() * 9;
  if (surf(x, z) === "bed" && !isWater(x, z) && !isWater(x + 0.5, z) && !isWater(x - 0.5, z)) flower(x, z, 0.35 + rng() * 0.3);
}
j.houses.forEach((h, i) => { if (i === 13) return; for (let c = 0; c < h.cols; c += 2) { const x = h.x0 + c; const z = h.zFront + 0.9; if (!isWater(x, z) && !onSurface(x, z, "paving")) flower(x, z, 0.35); } });
[[-19, 3.5], [-15, 4.4], [-9, 4.0], [1.5, 4.9], [8, 4.2], [12.5, 3.6], [16.5, 3.2]].forEach(([x, z]) => { if (!isWater(x, z) && onSurface(x, z, "sand", "grass")) flower(x, z, 0.45); });

const trees = [];
const tree = (kind, x, z, scale = 1) => trees.push({ position: at3(x, z), kind, scale: roundTo(scale), seed: 100 + trees.length });
// flowering bushes and round trees round the garden and along the village edges; oaks for shade on the meadow
[[-12.5, 9], [-13.4, 14], [-11.4, 18.2], [-2, 18.6], [1.2, 14], [0.6, 9.2], [-7, 8.2], [-3.4, 16], [-9, 18]].forEach(([x, z], i) => tree(i % 2 ? "flowering" : "bush", x, z, 1 + rng() * 0.4));
[[-16, 10], [-17.5, 15], [3.6, 17.5], [5.2, 9.5], [6.4, 14.6]].forEach(([x, z]) => tree("round", x, z, 1.1 + rng() * 0.3));
[[-20.5, 12], [5, 21], [-16, 20.5]].forEach(([x, z]) => tree("oak", x, z, 1.1 + rng() * 0.3));
// bushes by the houses, the huts and along the cliff-top paths
j.houses.forEach((h, i) => { if (i < 3 || i === 13) return; const x = h.x0 - 0.9; const z = h.zFront + 0.7; if (!isWater(x, z) && !onSurface(x, z, "paving")) tree("bush", x, z, 0.9 + rng() * 0.3); });
[[-21.5, 8.5], [-23.5, -2.5], [-31, -7], [-33, -1], [-32, 11.5], [-26, 6]].forEach(([x, z]) => { if (!isWater(x, z)) tree("bush", x, z, 1 + rng() * 0.3); });
// the headland's cliff-top is open grass with a few windswept bushes and small trees
[[-29.5, -9.2], [-33.5, -17.5], [-26, -14], [-31.5, -6.6]].forEach(([x, z]) => tree("bush", x, z, 1.1));

// Woodland beyond the walkable area on the south and east, and a thin line round the western heights.
let wseed = 5000;
for (let x = -37; x <= 47; x += 2.3) {
  for (let z = 23.2; z <= 35; z += 2.3) {
    const jx = jitter(x, 0.9);
    const jz = jitter(z, 0.9);
    if (isWater(jx, jz) || level(jx, jz) > 0.7 || jx > 49 || jz > 35) continue;
    const far = jz > 26.5 || jx > 46;
    trees.push({ position: at3(jx, jz), kind: rng() < 0.4 ? "fir" : "wood", scale: roundTo(1.1 + rng() * 0.7 + (jz - 21.6) * 0.03), seed: far ? wseed++ : 200 + trees.length });
  }
}
for (let z = 1; z <= 22; z += 2.3) {
  for (let x = 42.3; x <= 47.5; x += 2.3) {
    const jx = jitter(x, 0.7);
    const jz = jitter(z, 0.9);
    if (isWater(jx, jz) || level(jx, jz) > 0.7 || onSurface(jx, jz, "dirt") || Math.abs(jz - 13.3) < 2.6) continue;
    trees.push({ position: at3(jx, jz), kind: rng() < 0.45 ? "fir" : "wood", scale: roundTo(1.1 + rng() * 0.7), seed: jx > 45 ? wseed++ : 300 + trees.length });
  }
}

j.props = {
  crates: [
    { position: at3(10.4, 12.3), rotationY: 0.3, size: 0.24 },
    { position: at3(10.7, 12.3, 0.24), rotationY: -0.2, size: 0.18 },
    { position: at3(23.8, -6.0), rotationY: 0.2, size: 0.26 },
    { position: at3(24.2, -6.2, 0.26), rotationY: -0.3, size: 0.2 },
    { position: at3(30.0, -7.0), rotationY: 0.5, size: 0.24 },
    { position: at3(18.3, -6.1), rotationY: 0.1, size: 0.24 },
    { position: at3(21.7, -16.0, 0.16), rotationY: 0.2, size: 0.26 },
    { position: at3(29.6, -12.4, 0.16), rotationY: -0.2, size: 0.24 },
    { position: at3(35.0, -7.6), rotationY: 0.4, size: 0.25 },
  ],
  barrels: [
    { position: at3(12.0, 12.3), scale: 1.1 },
    { position: at3(27.0, -7.2), scale: 1.1 },
    { position: at3(17.4, -7.0), scale: 1.0 },
    { position: at3(33.8, -7.4), scale: 1.05 },
    { position: at3(22.3, -13.4, 0.16), scale: 1 },
    { position: at3(35.2, 12.8), scale: 1.0 },
    { position: at3(8.6, 17.4), scale: 1.0 },
  ],
  produce: [
    { position: at3(18.0, 12.1, 0.37), rotationY: 0.1, seed: 3 },
    { position: at3(18.8, 12.1, 0.37), rotationY: -0.1, seed: 6 },
    { position: at3(19.6, 12.1, 0.37), rotationY: 0.2, seed: 9 },
  ],
  pots: [
    { position: at3(8.3, 12.2), seed: 1, scale: 1 },
    { position: at3(12.1, 12.2), seed: 2, scale: 1 },
    { position: at3(21.0, 11.4), seed: 3, scale: 1 },
    { position: at3(30.2, 12.2), seed: 4, scale: 1 },
    { position: at3(-12.6, 5.4), seed: 5, scale: 1 },
    { position: at3(-5.2, 5.6), seed: 6, scale: 1 },
    { position: at3(8.0, 5.4), seed: 7, scale: 1 },
    { position: at3(35.0, 19.3), seed: 8, scale: 1 },
    { position: at3(-32.9, -9.5, 1.5), seed: 9, scale: 1 },
  ],
  awnings: [
    { position: [17.8, 0.95, 11.5], width: 3.2, reach: 0.9, drop: 0.22, colors: ["#f4f0e4", "#3a9a9a"] },
    { position: [10.4, 0.95, 11.5], width: 2.4, reach: 0.9, drop: 0.22, colors: ["#f4f0e4", "#e0654a"] },
    { position: [23.6, 0.96, 10.1], width: 2.2, reach: 0.55, drop: 0.16, colors: ["#f4f0e4", "#e9b43c"] },
  ],
  planters: [],
  // a beach café under the promenade: tables with chairs round a big striped parasol
  tables: [[-17, 8], [-15.4, 8.4], [-16.2, 9.6]].map(([x, z], i) => ({ position: at3(x, z), radius: 0.3, seed: i + 1 })),
  chairs: [[-17, 7.4, -17, 8], [-17.6, 8, -17, 8], [-15.4, 7.8, -15.4, 8.4], [-14.9, 8.6, -15.4, 8.4], [-16.2, 10.2, -16.2, 9.6], [-16.9, 9.5, -16.2, 9.6]].map(([x, z, tx, tz]) => ({ position: at3(x, z), rotationY: roundTo(Math.atan2(tx - x, tz - z)) })),
  umbrellas: [...clean(umbrellas), { position: at3(-16.2, 8.7), radius: 1.3, height: 1.75, colors: ["#f4f0e4", "#e9b43c"] }],
  chalkboards: [
    { position: at3(8.9, 12.7), rotationY: 0.15, seed: 1 },
    { position: at3(19.4, 13.1), rotationY: -0.2, seed: 2 },
    { position: at3(-15.0, 6.9), rotationY: 0.1, seed: 3 },
  ],
  statues: [{ position: at3(21, 13.4, 0.0), scale: 1.0 }],
  flowers: FLOWERS,
  trees,
  noticeBoards: [{ position: at3(30.2, 15.1), rotationY: 0, seed: 4 }],
  signposts: [{ position: at3(39.8, 14.4), rotationY: 0.3, seed: 5 }, { position: at3(-23.2, -2.0), rotationY: 0.2, seed: 6 }],
  bicycles: [{ position: at3(13.2, 14.6), rotationY: 0.4, seed: 7 }],
  dormers: [],
  balconies: [],
  ivy: [],
  bridges: [],
  boats: [],
  reeds: [],
  rocks: [],
  lilies: [],
  posts: [],
};

// Rocks: boulders on the headland's rock, round the breakwater, and by the tide pools; mooring posts along the quay.
const rocks = [];
const rock = (x, z, s = 1) => rocks.push({ position: at3(x, z), scale: roundTo(s), seed: 20 + rocks.length });
[[-24.6, -24.5, 1.6], [-33.4, -26, 1.4], [-35.6, -9, 1.3], [-20, -4.8, 1.0], [-22, -2.6, 1.2], [-19.2, -12.2, 0.9], [-20.4, -16.2, 1.1], [-24, -18, 1.1], [-32.4, -24.3, 1.0]].forEach(([x, z, s]) => rock(x, z, s));
[[37.6, -12.4, 1.1], [38.4, -16.4, 1.2], [36.8, -20.8, 1.3], [34.6, -22.6, 1.0], [36.2, -9.6, 0.9]].forEach(([x, z, s]) => rock(x, z, s));
j.props.rocks = rocks;
const posts = [];
for (let x = 15.5; x <= 36; x += 2.6) { const z = -8.6 + (x > 28 ? 0.2 : 0) - Math.max(0, (x - 26)) * 0.12; if (!isWater(x, z)) posts.push({ position: at3(x, z), height: 0.6, seed: 60 + posts.length }); }
j.props.posts = posts;

// ---------------------------------------------------------------- things to find and the places to fish
// Where the cat can fish from the rocks: dry rock or sand with open water a step or two to the east.
let rockFishing = null;
for (let z = -15; z <= -5 && !rockFishing; z += 0.25) {
  for (let x = -24; x <= -17 && !rockFishing; x += 0.1) {
    if (onSurface(x, z, "rock") && dry(x, z, 0.3) && isWater(x + 1.4, z) && isWater(x + 2.4, z) && shoreAt(x, z) < 0.9 && !decor.some((d) => Math.hypot(d.position[0] - x, d.position[2] - z) < 1.1)) rockFishing = { x: +x.toFixed(2), z: +z.toFixed(2), castX: +(x + 2.0).toFixed(2) };
  }
}
if (!rockFishing) throw new Error("no place to fish from the rocks");
// Shells, treasures and a bottle, each a different thing, hidden along the tide line, the rocks and the headland.
const collectibles = [
  { id: "shell-1", item: "shell-scallop", kind: "shell", position: [-2.6, 0, 0.9], name: "scallop shell" },
  { id: "shell-2", item: "shell-spiral", kind: "shell", position: [12.8, 0, 2.2], name: "spiral shell" },
  { id: "shell-3", item: "shell-pearly", kind: "shell", position: [-17.4, 0, 1.4], name: "pearly shell" },
  { id: "shell-4", item: "shell-cone", kind: "shell", position: [-21.4, 0, -5.2], name: "cone shell" },
  { id: "star-1", item: "starfish", kind: "starfish", position: [26.2, 0, -6.6], name: "orange starfish" },
  { id: "dollar-1", item: "sand-dollar", kind: "sanddollar", position: [7.4, 0, -2.4], name: "sand dollar" },
  { id: "glass-1", item: "sea-glass", kind: "seaglass", position: [-33.4, 0, 8.2], name: "sea glass" },
  { id: "chest-1", item: "gold-button", kind: "chest", position: [-23, 0, -8.9], name: "little chest", coins: 6 },
  { id: "bottle-1", item: "bottle-note", kind: "bottle", position: [-19.9, 0, -9.9], name: "bottle with a note" },
].map((c, i) => ({ ...c, rotationY: +(i * 1.3).toFixed(2), seed: i + 1 }));
for (const c of collectibles) if (isWater(c.position[0], c.position[2])) throw new Error("a collectible is in the water: " + c.id);
j.coast.collectibles = collectibles;

// ---------------------------------------------------------------- things to do
const loungerAt = decor.find((d) => d.kind === "lounger" && !inHouse(d.position[0], d.position[2] + 1.3, 1.6) && sandy(d.position[0], d.position[2] + 1.3));
j.interactables = [
  { id: "bench-promenade-west", x: -15.5, z: 5.4, radius: 1.0, label: "Sit and watch the waves", verb: "sit", approach: { x: -15.5, z: 4.7 }, facing: 4 },
  { id: "bench-promenade-middle", x: -1.5, z: 5.2, radius: 1.0, label: "Sit and watch the waves", verb: "sit", approach: { x: -1.5, z: 4.5 }, facing: 4 },
  { id: "bench-promenade-east", x: 10.5, z: 4.7, radius: 1.0, label: "Sit and watch the boats", verb: "sit", approach: { x: 10.5, z: 4.0 }, facing: 4 },
  { id: "bench-garden", x: -2.2, z: 8.4, radius: 1.0, label: "Sit by the pond", verb: "sit", approach: { x: -2.2, z: 9.1 }, facing: 0 },
  { id: "pier-end", x: 21.2, z: -21.3, radius: 1.4, label: "Sit at the end of the pier", verb: "sit", approach: { x: 21.2, z: -21.3 }, facing: 4 },
  { id: "lookout-bench", x: -36, z: 2.2, radius: 1.0, label: "Sit and look out to sea", verb: "sit", approach: { x: -35.3, z: 2.2 }, facing: 6 },
  ...(loungerAt ? [{ id: "sun-lounger", x: loungerAt.position[0], z: loungerAt.position[2], radius: 0.9, label: "Nap in the shade of the umbrella", verb: "sleep", approach: { x: loungerAt.position[0] + 0.1, z: loungerAt.position[2] + 1.3 }, facing: 0 }] : []),
  // the characters, who now say different things as the player's story goes on
  { id: "talk-fisherman", x: 21.4, z: -12.8, radius: 1.8, label: "Talk to Old Haddock", verb: "act", approach: { x: 22.5, z: -12.8 }, action: { kind: "talk", dialogue: [
    { when: { notFlags: ["haddock-gift"] }, text: "Old Haddock: \"Ah, a young one with an eye on the water. Take this bait, from one fisher to another. A rod is sold at Marlin's, in the village.\"", effect: { give: [{ item: "bait", count: 3 }], setFlags: ["haddock-gift"] } },
    { when: { has: [{ item: "moonfish" }] }, text: "Old Haddock: \"A moonfish! Forty years on this pier, and I have only seen two. Marlin pays well for those.\"" },
    { text: "Old Haddock: \"Press when the float goes under, not before, and not late. The fish bite best when it is quiet. Try the end of the pier.\"" },
  ] } },
  { id: "talk-keeper", x: -31.4, z: -17.8, radius: 1.8, label: "Talk to Mr. Beacon", verb: "act", approach: { x: -30.2, z: -16.4 }, action: { kind: "talk", dialogue: [
    { when: { has: [{ item: "bottle-note" }] }, text: "Mr. Beacon: \"That note was mine! I dropped it in the sea the year I came here. The light does show the way home. Come up the stairs, if you like.\"" },
    { text: "Mr. Beacon: \"I light the great lamp every evening, so every ship, and every cat, finds the way home. The stairs inside are open: mind your paws, there are a good many.\"" },
  ] } },
  { id: "talk-pip", x: -9.8, z: -1.8, radius: 1.5, label: "Talk to Pip", verb: "act", approach: { x: -9.8, z: -0.7 }, action: { kind: "talk", dialogue: [
    { when: { flags: ["pip-charm"] }, text: "Pip: \"Thank you again! The charm looks lovely on you. There are always more shells at the tide line.\"" },
    { when: { hasKind: { kind: "shell", count: 4 } }, text: "Pip: \"Four shells! Oh, they are beautiful. Here, I made you a charm, and some coins for your trouble.\"", effect: { takeKind: { kind: "shell", count: 4 }, give: [{ item: "shell-charm" }], coins: 12, setFlags: ["pip-charm"] } },
    { when: { notFlags: ["pip-met"] }, text: "Pip: \"I am collecting shells, one for every day of summer! Bring me four, any four, and I will make you a charm. Look along the tide line and the rocks.\"", effect: { setFlags: ["pip-met"] } },
    { text: "Pip: \"Four shells, any four, and I will make you a charm. They hide in the sand and on the rocks!\"" },
  ] } },
  { id: "talk-skipper", x: 33, z: -7.6, radius: 1.6, label: "Talk to Skipper Salem", verb: "act", approach: { x: 33, z: -6.6 }, action: { kind: "talk", dialogue: [
    { when: { flags: ["skipper-done"] }, text: "Skipper Salem: \"The little rowboat is yours whenever you like. Mind the lighthouse rocks, and be back for supper!\"" },
    { when: { hasKind: { kind: "fish", count: 3 } }, text: "Skipper Salem: \"Three fish! That is my supper and then some. Here, the key to my rowboat, on its cork float. Look after her.\"", effect: { takeKind: { kind: "fish", count: 3 }, give: [{ item: "boat-key" }], setFlags: ["skipper-done"] } },
    { when: { notFlags: ["skipper-met"] }, text: "Skipper Salem: \"I would take you out in my rowboat, but my supper is not caught. Bring me three fish, and the key is yours. Marlin sells rods.\"", effect: { setFlags: ["skipper-met"] } },
    { text: "Skipper Salem: \"Three fish for my supper, and the boat key is yours. Any fish will do.\"" },
  ] } },
  // fishing: at the ends of the piers and on the rocks
  { id: "fish-pier", x: 22.6, z: -21.3, radius: 1.3, label: "Fish from the pier", verb: "act", settle: true, approach: { x: 22.6, z: -21.3 }, facing: 4, action: { kind: "fish", spot: "pier", cast: { x: 22.6, z: -25.2 } } },
  { id: "fish-pier-b", x: 29, z: -18.6, radius: 1.3, label: "Fish from the pier", verb: "act", settle: true, approach: { x: 29, z: -18.4 }, facing: 4, action: { kind: "fish", spot: "pier", cast: { x: 29, z: -22.4 } } },
  ...(rockFishing ? [{ id: "fish-rocks", x: rockFishing.x, z: rockFishing.z, radius: 1.3, label: "Fish from the rocks", verb: "act", settle: true, approach: { x: rockFishing.x, z: rockFishing.z }, facing: 2, action: { kind: "fish", spot: "rocks", cast: { x: rockFishing.castX, z: rockFishing.z } } }] : []),
  // Skipper's rowboat, once the key is won
  { id: "row-out", x: 29.45, z: -16.5, radius: 1.5, label: "Row out in Skipper's boat", verb: "act", approach: { x: 29.1, z: -16.5 }, action: { kind: "ride", boat: "skipper-boat", bounds: { minX: -36, maxX: 45, minZ: -34, maxZ: -6 } } },
  // the gulls (a pretend treat: crumbs from Marlin's shop)
  { id: "feed-gulls-beach", x: -1.6, z: -0.2, radius: 2.2, label: "Scatter a few crumbs for the gulls", verb: "act", action: { kind: "feed" } },
  { id: "feed-gulls-east", x: 13.4, z: 1.6, radius: 2.0, label: "Scatter a few crumbs for the gulls", verb: "act", action: { kind: "feed" } },
  // things lying about to pick up
  ...collectibles.map((c) => ({ id: "collect-" + c.id, x: c.position[0], z: c.position[2], radius: 1.0, label: "Pick up: " + c.name, verb: "act", action: { kind: "collect", id: c.id } })),
  // the doors and the cave mouth: three ways into closed places (see interiors-layout.mjs). Each is walked through: the cat steps into the
  // doorway (`walk` is how close, in units; small, so walking past the door in the street does not take it in) and nothing has to be pressed.
  { id: "enter-shop", x: 9.5, z: 12.6, radius: 1.3, label: "Go inside Marlin's shop", verb: "travel", approach: { x: 9.5, z: 12.9 }, travel: { map: "fishing-shop", x: 0, z: 3.7, direction: 4, walk: 0.55 } },
  { id: "enter-lighthouse", x: -29, z: -17.5, radius: 1.5, label: "Climb the lighthouse", verb: "travel", approach: { x: -29, z: -17.4 }, travel: { map: "lighthouse-tower", x: 0, z: 3.2, direction: 4, walk: 0.6 } },
  { id: "enter-cave", x: -34.2, z: 14.9, radius: 1.5, label: "Peek into the sea cave", verb: "travel", approach: { x: -34.2, z: 15.0 }, travel: { map: "sea-cave", x: 0, z: 9.2, direction: 4, walk: 0.6 } },
  { id: "waves", x: 0, z: -2.0, radius: 2.4, label: "Watch the waves", verb: "look", text: "The waves come in, hush, hush, and go out again. A shell glints in the foam. (Made up for this prototype beach.)" },
  { id: "lighthouse", x: -26.6, z: -16.2, radius: 2.4, label: "Look up at the lighthouse", verb: "look", text: "The lighthouse stands taller than anything for miles. At dusk its light sweeps the whole bay. (Made up for this prototype beach.)" },
  { id: "lookout", x: -35.5, z: 5.4, radius: 1.6, label: "Look out to sea", verb: "look", text: "From up here the sea goes on forever. Somewhere beyond the haze is the rest of Pawsfield." },
  { id: "tide-pool", x: -21.3, z: -10.5, radius: 1.4, label: "Peek into the tide pool", verb: "look", text: "Tiny crabs, a pink anemone and a very small fish. Best watched, never touched.", approach: { x: -22.6, z: -10.2 } },
  { id: "fishing-boats", x: 22, z: -17, radius: 1.5, label: "Look at the boats", verb: "look", text: "The little fishing boats bob and creak against the pier, and their owners are at the market." },
  { id: "notice-board", x: 30.2, z: 15.1, radius: 1.2, label: "Read the notice", verb: "look", text: "A notice: \"Fish market on Sundays. Lost: one blue button. Ask at Little Errand.\"", approach: { x: 30.2, z: 15.9 } },
  { id: "signpost", x: 39.8, z: 15.2, radius: 1.3, label: "Read the signpost", verb: "look", text: "East: Little Errand. West: the beach and the lighthouse. North: the harbour.", approach: { x: 39.8, z: 15.8 } },
  { id: "to-little-errand", x: 40.2, z: 13.4, radius: 1.7, label: "Follow the path to Little Errand", verb: "travel", travel: { map: "market-street", x: 1, z: 18.8, direction: 4 }, approach: { x: 40.2, z: 13.4 } },
];

j.colliders = [];
j.bunting = j.bunting ?? [];

// ---------------------------------------------------------------- check and write
const parsed = mapSchema.parse(j);
fs.writeFileSync(OUT, JSON.stringify(parsed, null, 2) + "\n");
console.log("houses", j.houses.length, "palms", palms.length, "decor", decor.length, "trees", trees.length, "flowers", FLOWERS.length, "rocks", rocks.length, "posts", posts.length, "docks", docks.length);
