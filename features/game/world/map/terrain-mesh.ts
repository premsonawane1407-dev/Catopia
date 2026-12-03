// The raised ground of a map as geometry: flat tops at each height (the ground shader paints them, since it works from
// world position), the walls between a square and a lower neighbour (the retaining walls of a terrace, the face of a quay, every
// step of a stair), and a stone coping along the top of each wall. Plain geometry maths: the caller gives it materials.
//
// The ground is a fine grid, so a curved terrace or a bend of the canal is a staircase of tiny steps. Drawn as it is, a wall would be
// a row of thin slats. So the walls are not drawn square by square: the edge squares are chained into outlines, the outlines are
// smoothed (long straight runs and real corners stay put) and each is drawn as one ribbon with smooth shading. The coping strip along
// its top also covers the few hundredths where the stepped top and the smooth wall differ.
import { BufferGeometry, Float32BufferAttribute } from "three";
import { heightColliders, type TerrainGrid } from "./terrain";

/** Smallest height difference that gets a wall (anything smaller is the same floor). */
const MIN_RISE = 0.004;
/** A wall is drawn this far out from the edge of its square, so the top never pokes beyond it. */
const OUT = 0.02;
/** A step lower than this is part of a smooth slope: its riser is drawn in the ground's own colour, so a ramp has no stripes. */
const SLOPE_RISE = 0.1;
/** Walls lower than this (a stair's risers) get no coping. */
const CAP_FROM = 0.3;
/** Width of the coping on top of a wall, toward the high ground. */
const CAP = 0.1;
/** A corner between two straight runs at least this many squares long is a real corner and is kept sharp. */
const KEEP_RUN = 6;
/** How many vertices each side of a point are averaged when smoothing, and how many times. */
const WINDOW = 4;
const PASSES = 2;

class Quads {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  count = 0;

  /** A quad from four corners given in order around it; `n` is the way it faces. */
  add(a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], n: [number, number, number]): void {
    // Wind the triangles so they face along n.
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const facing = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] > 0;
    const tris = facing ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const v of tris) {
      this.positions.push(...v);
      this.normals.push(...n);
    }
    this.count++;
  }

  geometry(): BufferGeometry {
    return toGeometry(this.positions, this.normals, this.count > 0);
  }
}

function toGeometry(positions: number[], normals: number[], filled: boolean): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  if (filled) {
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  return g;
}

export interface TerrainGeometry {
  /** The flat tops of every raised block, each at its height. */
  tops: BufferGeometry;
  /** The walls between a square and a lower neighbour, smooth along curves. */
  risers: BufferGeometry;
  /** The tiny risers of a smooth slope (see SLOPE_RISE): drawn with the ground's own material. */
  slopes: BufferGeometry;
  /** A stone coping along the top of each wall. */
  caps: BufferGeometry;
  /** Quads in the tops, and wall outlines (runs between sharp corners) in the risers, for checks. */
  topCount: number;
  riserCount: number;
}

/** One edge between a higher and a lower square, running so that the lower square is on its right. Ends are grid corners. */
interface Edge {
  i0: number;
  j0: number;
  i1: number;
  j1: number;
  /** Which way the lower square lies (a unit vector along x or z). */
  nx: number;
  nz: number;
  top: number;
  low: number;
}

const cornerKey = (i: number, j: number): number => i * 65537 + j;

/** Every edge between squares of different height, grouped by the pair of heights. */
function collectEdges(grid: TerrainGrid): Map<string, Edge[]> {
  const h = (c: number, r: number): number => (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows ? 0 : grid.height[r * grid.cols + c]);
  const groups = new Map<string, Edge[]>();
  const push = (e: Edge) => {
    const key = `${e.top.toFixed(3)}|${e.low.toFixed(3)}`;
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  };
  // Edges on a vertical line (between a square and its east neighbour).
  for (let r = 0; r < grid.rows; r++) {
    for (let c = -1; c < grid.cols; c++) {
      const a = h(c, r);
      const b = h(c + 1, r);
      if (Math.abs(a - b) <= MIN_RISE) continue;
      const i = c + 1;
      // a is the west square. The lower one is on the right of the edge: east lower means walking toward -z, west lower toward +z.
      if (a > b) push({ i0: i, j0: r + 1, i1: i, j1: r, nx: 1, nz: 0, top: a, low: b });
      else push({ i0: i, j0: r, i1: i, j1: r + 1, nx: -1, nz: 0, top: b, low: a });
    }
  }
  // Edges on a horizontal line (between a square and the one to its south, +z).
  for (let c = 0; c < grid.cols; c++) {
    for (let r = -1; r < grid.rows; r++) {
      const a = h(c, r);
      const b = h(c, r + 1);
      if (Math.abs(a - b) <= MIN_RISE) continue;
      const j = r + 1;
      if (a > b) push({ i0: c, j0: j, i1: c + 1, j1: j, nx: 0, nz: 1, top: a, low: b });
      else push({ i0: c + 1, j0: j, i1: c, j1: j, nx: 0, nz: -1, top: b, low: a });
    }
  }
  return groups;
}

/** Links the edges of one group into outlines: runs from a loose end or a junction to the next, and closed loops. */
function chainEdges(edges: Edge[]): [number, number][][] {
  const out = new Map<number, number[]>();
  const incoming = new Map<number, number>();
  edges.forEach((e, n) => {
    const k = cornerKey(e.i0, e.j0);
    const list = out.get(k);
    if (list) list.push(n);
    else out.set(k, [n]);
    const ke = cornerKey(e.i1, e.j1);
    incoming.set(ke, (incoming.get(ke) ?? 0) + 1);
  });
  const used = new Array<boolean>(edges.length).fill(false);
  const chains: [number, number][][] = [];
  const follow = (first: number): [number, number][] => {
    const points: [number, number][] = [[edges[first].i0, edges[first].j0]];
    let n = first;
    for (;;) {
      used[n] = true;
      const e = edges[n];
      points.push([e.i1, e.j1]);
      const k = cornerKey(e.i1, e.j1);
      const next = out.get(k);
      // Carry on only through a plain bend: one edge in, one edge out.
      if (!next || next.length !== 1 || incoming.get(k) !== 1 || used[next[0]]) break;
      n = next[0];
    }
    return points;
  };
  // Open outlines first: they start where nothing simply leads in.
  edges.forEach((e, n) => {
    if (used[n]) return;
    const k = cornerKey(e.i0, e.j0);
    if (incoming.get(k) === 1 && out.get(k)?.length === 1) return;
    chains.push(follow(n));
  });
  // What is left is closed loops.
  edges.forEach((_, n) => {
    if (!used[n]) chains.push(follow(n));
  });
  return chains;
}

/** Splits an outline at its real corners (two long straight runs meeting), so the stretches between can be smoothed alone. */
function splitAtCorners(points: [number, number][], closed: boolean): { points: [number, number][]; closed: boolean }[] {
  const n = points.length - 1; // edges
  if (n < 2) return [{ points, closed: false }];
  const dir = (k: number) => {
    const a = points[((k % n) + n) % n];
    const b = points[(((k % n) + n) % n) + 1];
    return `${Math.sign(b[0] - a[0])},${Math.sign(b[1] - a[1])}`;
  };
  // Length of the straight run that ends with edge k (looking back) and the one that starts with edge k (looking forward).
  const back = (k: number) => {
    let len = 1;
    while (len < n && (closed || k - len >= 0) && dir(k - len) === dir(k)) len++;
    return len;
  };
  const forward = (k: number) => {
    let len = 1;
    while (len < n && (closed || k + len < n) && dir(k + len) === dir(k)) len++;
    return len;
  };
  const corners: number[] = [];
  const start = closed ? 0 : 1;
  for (let k = start; k < (closed ? n : n); k++) {
    // The vertex between edge k-1 and edge k.
    const before = k - 1;
    if (!closed && before < 0) continue;
    if (dir(before) !== dir(k) && back(before) >= KEEP_RUN && forward(k) >= KEEP_RUN) corners.push(k);
  }
  if (corners.length === 0) return [{ points, closed }];
  const pieces: { points: [number, number][]; closed: boolean }[] = [];
  if (closed) {
    for (let c = 0; c < corners.length; c++) {
      const from = corners[c];
      const to = corners[(c + 1) % corners.length];
      const run: [number, number][] = [];
      let k = from;
      for (;;) {
        run.push(points[k % n]);
        if (k % n === to % n && run.length > 1) break;
        k++;
        if (run.length > n + 1) break;
      }
      pieces.push({ points: run, closed: false });
    }
  } else {
    let prev = 0;
    for (const k of [...corners, n]) {
      pieces.push({ points: points.slice(prev, k + 1), closed: false });
      prev = k;
    }
  }
  return pieces;
}

/** Averages each point with its neighbours (the ends stay where they are), a couple of times. */
function smooth(points: [number, number][], closed: boolean): [number, number][] {
  let current = points;
  const n = closed ? points.length - 1 : points.length;
  for (let pass = 0; pass < PASSES; pass++) {
    const next: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      const w = closed ? WINDOW : Math.min(WINDOW, k, n - 1 - k);
      let x = 0;
      let z = 0;
      for (let d = -w; d <= w; d++) {
        const p = current[closed ? (((k + d) % n) + n) % n : k + d];
        x += p[0];
        z += p[1];
      }
      next.push([x / (2 * w + 1), z / (2 * w + 1)]);
    }
    if (closed) next.push(next[0]);
    current = next;
  }
  return current;
}

export function buildTerrainGeometry(grid: TerrainGrid): TerrainGeometry {
  const tops = new Quads();
  for (const box of heightColliders(grid)) {
    if (box.kind !== "box" || box.height === undefined) continue;
    const y = box.height;
    const x0 = box.x - box.hx;
    const x1 = box.x + box.hx;
    const z0 = box.z - box.hz;
    const z1 = box.z + box.hz;
    tops.add([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0]);
  }

  const wallPos: number[] = [];
  const wallNorm: number[] = [];
  const slopePos: number[] = [];
  const slopeNorm: number[] = [];
  const capPos: number[] = [];
  const capNorm: number[] = [];
  let outlines = 0;
  const world = (p: [number, number]): [number, number] => [grid.minX + p[0] * grid.cell, grid.minZ + p[1] * grid.cell];

  for (const edges of collectEdges(grid).values()) {
    const { top, low } = edges[0];
    for (const raw of chainEdges(edges)) {
      const closed = raw.length > 2 && raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1];
      for (const piece of splitAtCorners(raw, closed)) {
        const straight = piece.points.length <= 2 || piece.points.every((p, k) => k < 2 || (p[0] - piece.points[0][0]) * (piece.points[1][1] - piece.points[0][1]) === (p[1] - piece.points[0][1]) * (piece.points[1][0] - piece.points[0][0]));
        const shaped = straight ? piece.points : smooth(piece.points, piece.closed);
        const pts = shaped.map(world);
        // Which way each point faces (toward the lower ground): the right of the outline's direction there.
        const m = pts.length;
        const normal = (k: number): [number, number] => {
          const a = pts[piece.closed ? (k - 1 + (m - 1)) % (m - 1) : Math.max(0, k - 1)];
          const b = pts[piece.closed ? (k + 1) % (m - 1) : Math.min(m - 1, k + 1)];
          const tx = b[0] - a[0];
          const tz = b[1] - a[1];
          const len = Math.hypot(tx, tz) || 1;
          return [-tz / len, tx / len];
        };
        const ns = pts.map((_, k) => normal(k));
        const out = pts.map((p, k) => [p[0] + ns[k][0] * OUT, p[1] + ns[k][1] * OUT] as [number, number]);
        for (let k = 0; k + 1 < m; k++) {
          const [a, b] = [out[k], out[k + 1]];
          const [na, nb] = [ns[k], ns[k + 1]];
          // The wall: two triangles from the foot to the top, smooth along its length.
          const slope = top - low < SLOPE_RISE;
          (slope ? slopePos : wallPos).push(a[0], low, a[1], b[0], low, b[1], b[0], top, b[1], a[0], low, a[1], b[0], top, b[1], a[0], top, a[1]);
          (slope ? slopeNorm : wallNorm).push(na[0], 0, na[1], nb[0], 0, nb[1], nb[0], 0, nb[1], na[0], 0, na[1], nb[0], 0, nb[1], na[0], 0, na[1]);
          // The coping: a strip on top of the wall, going back over the high ground (not on a stair's low risers).
          if (top - low < CAP_FROM) continue;
          const y = top + 0.003;
          const ia: [number, number] = [a[0] - na[0] * CAP, a[1] - na[1] * CAP];
          const ib: [number, number] = [b[0] - nb[0] * CAP, b[1] - nb[1] * CAP];
          capPos.push(a[0], y, a[1], b[0], y, b[1], ib[0], y, ib[1], a[0], y, a[1], ib[0], y, ib[1], ia[0], y, ia[1]);
          for (let v = 0; v < 6; v++) capNorm.push(0, 1, 0);
        }
        outlines++;
      }
    }
  }
  return {
    tops: tops.geometry(),
    risers: toGeometry(wallPos, wallNorm, wallPos.length > 0),
    slopes: toGeometry(slopePos, slopeNorm, slopePos.length > 0),
    caps: toGeometry(capPos, capNorm, capPos.length > 0),
    topCount: tops.count,
    riserCount: outlines,
  };
}
