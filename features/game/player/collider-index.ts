// A coarse spatial index over a list of colliders, so a query only looks at the few things near it. A village with a shore, a
// terrace and a ring of woods has well over a thousand colliders; the cat only ever touches the handful around it.
//
// The index is built once per list (kept by the list's identity, so the same array is never indexed twice) and answers with the
// colliders in their original order, so a result is exactly what scanning the whole list and skipping the far ones would give.
import type { Collider } from "./colliders";

/** Side of an index square in world units. */
const CELL = 2;
/** Lists shorter than this are not worth indexing. */
const MIN_INDEXED = 48;

interface Index {
  cells: Map<number, number[]>;
  /** The collider's place in the list, for putting results back in order. */
  order: readonly Collider[];
}

const indexes = new WeakMap<readonly Collider[], Index>();

const key = (cx: number, cz: number): number => cx * 100003 + cz;

function extent(c: Collider): [number, number, number, number] {
  return c.kind === "circle" ? [c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r] : [c.x - c.hx, c.x + c.hx, c.z - c.hz, c.z + c.hz];
}

function build(list: readonly Collider[]): Index {
  const cells = new Map<number, number[]>();
  list.forEach((c, i) => {
    const [x0, x1, z0, z1] = extent(c);
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const k = key(cx, cz);
        const bucket = cells.get(k);
        if (bucket) bucket.push(i);
        else cells.set(k, [i]);
      }
    }
  });
  return { cells, order: list };
}

/** The colliders that may overlap the rectangle [x0, x1] x [z0, z1], in the list's own order. */
export function collidersNear(list: readonly Collider[], x0: number, x1: number, z0: number, z1: number): readonly Collider[] {
  if (list.length < MIN_INDEXED) return list;
  let index = indexes.get(list);
  if (!index) {
    index = build(list);
    indexes.set(list, index);
  }
  const seen = new Set<number>();
  for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
    for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
      const bucket = index.cells.get(key(cx, cz));
      if (bucket) for (const i of bucket) seen.add(i);
    }
  }
  return [...seen].sort((a, b) => a - b).map((i) => index.order[i]);
}
