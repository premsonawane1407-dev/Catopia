// The ground of a map as a grid: which surface is under each square and how high it stands. Maps describe it as a
// base surface plus painted strokes (map-schema.ts): rectangles and discs that set a surface, a height or both, and
// flights of stairs. This turns that into grids the ground shader and mesh read and the loader asks questions of
// (is there water here? how high is the floor? what can the cat walk onto?). Plain data and maths, no rendering.
import type { Collider } from "../../player/colliders";
import { SURFACES, type MapData, type Surface } from "./map-schema";
import { strokeShape } from "./terrain-shapes";

export interface TerrainGrid {
  cols: number;
  rows: number;
  /** Side of a square in world units. */
  cell: number;
  /** World position of the grid's minimum corner. */
  minX: number;
  minZ: number;
  /** Row-major (z rows of x columns): an index into SURFACES. */
  data: Uint8Array;
  /** The same shape: how high each square's floor is, in world units above the base level. */
  height: Float32Array;
}

export const surfaceIndex = (s: Surface): number => SURFACES.indexOf(s);

/** Paints the terrain description into grids. A square takes a stroke when its centre is inside it. */
export function rasterizeTerrain(terrain: MapData["terrain"]): TerrainGrid {
  const [w, d] = terrain.size;
  const cell = terrain.cell;
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(d / cell);
  const [cx, cz] = terrain.center ?? [0, 0];
  const minX = cx - w / 2;
  const minZ = cz - d / 2;
  const data = new Uint8Array(cols * rows).fill(surfaceIndex(terrain.surface));
  const height = new Float32Array(cols * rows);
  for (const stroke of terrain.paint) {
    const surface = stroke.surface === undefined ? null : surfaceIndex(stroke.surface);
    const shape = strokeShape(stroke);
    // Only the squares near the stroke are visited.
    const c0 = Math.max(0, Math.floor((shape.minX - minX) / cell) - 1);
    const c1 = Math.min(cols - 1, Math.ceil((shape.maxX - minX) / cell) + 1);
    const r0 = Math.max(0, Math.floor((shape.minZ - minZ) / cell) - 1);
    const r1 = Math.min(rows - 1, Math.ceil((shape.maxZ - minZ) / cell) + 1);
    for (let r = r0; r <= r1; r++) {
      const z = minZ + (r + 0.5) * cell;
      for (let c = c0; c <= c1; c++) {
        const x = minX + (c + 0.5) * cell;
        if (!shape.has(x, z)) continue;
        const i = r * cols + c;
        if (surface !== null) data[i] = surface;
        if (stroke.height !== undefined) height[i] = stroke.height;
        if (stroke.stairs) {
          const { axis, from, to, tread } = stroke.stairs;
          // The flight runs over the stroke's bounding box (a rectangle's own sides, a disc's or oval's diameter).
          const lo = axis === "x" ? shape.minX : shape.minZ;
          const hi = axis === "x" ? shape.maxX : shape.maxZ;
          const treads = Math.max(1, Math.round((hi - lo) / tread));
          const k = Math.min(treads - 1, Math.max(0, Math.floor(((axis === "x" ? x : z) - lo) / ((hi - lo) / treads))));
          height[i] = from + ((to - from) * (k + 1)) / treads;
        }
      }
    }
  }
  return { cols, rows, cell, minX, minZ, data, height };
}

const clampCell = (grid: TerrainGrid, x: number, z: number): number => {
  const c = Math.min(grid.cols - 1, Math.max(0, Math.floor((x - grid.minX) / grid.cell)));
  const r = Math.min(grid.rows - 1, Math.max(0, Math.floor((z - grid.minZ) / grid.cell)));
  return r * grid.cols + c;
};

/** The surface under a point (anything off the grid counts as the nearest edge square). */
export function surfaceAt(grid: TerrainGrid, x: number, z: number): Surface {
  return SURFACES[grid.data[clampCell(grid, x, z)]];
}

/** How high the floor is at a point, in world units. */
export function heightAt(grid: TerrainGrid, x: number, z: number): number {
  return grid.height[clampCell(grid, x, z)];
}

/** Boxes covering every square for which `pick` is true, merged into few: runs along x, joined down the rows where they line up. */
function mergedBoxes(grid: TerrainGrid, pick: (index: number) => number | null, id: (n: number) => string, heightOf?: (index: number) => number | undefined): Collider[] {
  type Run = { c0: number; c1: number; r0: number; r1: number; key: number; h?: number };
  const open: Run[] = [];
  const done: Run[] = [];
  for (let r = 0; r < grid.rows; r++) {
    const runs: { c0: number; c1: number; key: number; h?: number }[] = [];
    let start = -1;
    let startKey = 0;
    for (let c = 0; c <= grid.cols; c++) {
      const key = c < grid.cols ? pick(r * grid.cols + c) : null;
      if (start >= 0 && (key === null || key !== startKey)) {
        runs.push({ c0: start, c1: c - 1, key: startKey, h: heightOf?.(r * grid.cols + start) });
        start = -1;
      }
      if (key !== null && start < 0) {
        start = c;
        startKey = key;
      }
    }
    const next: Run[] = [];
    for (const run of runs) {
      const same = open.find((o) => o.c0 === run.c0 && o.c1 === run.c1 && o.key === run.key && o.r1 === r - 1);
      if (same) {
        same.r1 = r;
        next.push(same);
      } else next.push({ ...run, r0: r, r1: r });
    }
    for (const o of open) if (!next.includes(o)) done.push(o);
    open.length = 0;
    open.push(...next);
  }
  done.push(...open);
  return done.map((run, i) => {
    const x0 = grid.minX + run.c0 * grid.cell;
    const x1 = grid.minX + (run.c1 + 1) * grid.cell;
    const z0 = grid.minZ + run.r0 * grid.cell;
    const z1 = grid.minZ + (run.r1 + 1) * grid.cell;
    const box: Collider = { kind: "box", id: id(i), x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 };
    if (run.h !== undefined) box.height = run.h;
    return box;
  });
}

/** Water is not walkable: one wall per merged block of water squares. */
/** `holes` are rectangles the cat may cross (under a bridge's roadway): the water there is not a wall. */
export function waterColliders(grid: TerrainGrid, holes: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[] = []): Collider[] {
  const water = surfaceIndex("water");
  const open = (i: number) => {
    if (holes.length === 0) return false;
    const x = grid.minX + ((i % grid.cols) + 0.5) * grid.cell;
    const z = grid.minZ + (Math.floor(i / grid.cols) + 0.5) * grid.cell;
    return holes.some((h) => x >= h.minX && x <= h.maxX && z >= h.minZ && z <= h.maxZ);
  };
  return mergedBoxes(grid, (i) => (grid.data[i] === water && !open(i) ? 1 : null), (n) => `water-${n}`);
}

/**
 * Raised ground as solid blocks the cat can climb: one box per merged block of squares of the same height, as tall as
 * that height. A block no higher than a step is walked onto; a taller one is a wall seen from below, a floor from above,
 * and a flight of stairs is a run of blocks each a little higher than the last.
 */
export function heightColliders(grid: TerrainGrid): Collider[] {
  return mergedBoxes(
    grid,
    (i) => (grid.height[i] > 0.004 ? Math.round(grid.height[i] * 1000) : null),
    (n) => `ground-${n}`,
    (i) => grid.height[i],
  );
}

/**
 * For every square, how far it is (in world units, times `perUnit` (100, or 25 for a sea that is many units wide), at most 255) from the other side of the shore: a water square's
 * distance to the nearest land, a land square's distance to the nearest water. The ground shader uses it to paint shallows and foam
 * on the water and a sandy fringe on the bank. A two-pass sweep, so it is cheap even on a fine grid.
 */
export function shoreDistances(grid: TerrainGrid, perUnit = 100): Uint8Array {
  const { cols, rows, cell } = grid;
  const water = surfaceIndex("water");
  const DIAG = Math.SQRT2;
  const BIG = 1e6;
  // d[i] is the distance in squares to the nearest square of the other kind.
  const d = new Float32Array(cols * rows);
  for (let i = 0; i < d.length; i++) d[i] = BIG;
  // Squares touching a square of the other kind are half a square from it.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const isWater = grid.data[i] === water;
      const other = (cc: number, rr: number) => cc >= 0 && rr >= 0 && cc < cols && rr < rows && (grid.data[rr * cols + cc] === water) !== isWater;
      if (other(c - 1, r) || other(c + 1, r) || other(c, r - 1) || other(c, r + 1)) d[i] = 0.5;
    }
  }
  const relax = (i: number, c: number, r: number, dc: number, dr: number, w: number) => {
    const cc = c + dc;
    const rr = r + dr;
    if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) return;
    const v = d[rr * cols + cc] + w;
    if (v < d[i]) d[i] = v;
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      relax(i, c, r, -1, 0, 1);
      relax(i, c, r, 0, -1, 1);
      relax(i, c, r, -1, -1, DIAG);
      relax(i, c, r, 1, -1, DIAG);
    }
  }
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      relax(i, c, r, 1, 0, 1);
      relax(i, c, r, 0, 1, 1);
      relax(i, c, r, 1, 1, DIAG);
      relax(i, c, r, -1, 1, DIAG);
    }
  }
  const out = new Uint8Array(cols * rows);
  for (let i = 0; i < out.length; i++) out[i] = Math.min(255, Math.round(d[i] * cell * perUnit));
  return out;
}
