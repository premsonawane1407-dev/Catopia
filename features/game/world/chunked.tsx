// Draws a big merged mesh as spatial chunks, so the camera only draws what is near it. The world is one map now (the village and the beach side by
// side, and more to come), and its merged meshes (the ground's raised parts, the street's pieces, the props, the seaside) would otherwise be drawn
// whole, the far end of the world included. Triangles are sorted into square chunks of the ground by their centres; each chunk is its own mesh with
// its own bounds, which the renderer culls when it is off screen (and out of the shadow camera's view).
import { useEffect, useMemo } from "react";
import { BufferAttribute, BufferGeometry, type Material } from "three";

/** Side of one chunk, in world units: a few screens wide, so a view touches only a handful. */
export const CHUNK = 32;

/** Splits a geometry into chunks by where each triangle's centre falls on the ground. A geometry that fits in one chunk comes back as it is. */
export function chunkGeometry(source: BufferGeometry, size = CHUNK): BufferGeometry[] {
  const g = source.index ? source.toNonIndexed() : source;
  const pos = g.getAttribute("position");
  if (!pos || pos.count === 0) return [];
  const triangles = Math.floor(pos.count / 3);
  const groups = new Map<string, number[]>();
  for (let t = 0; t < triangles; t++) {
    const i = t * 3;
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const key = `${Math.floor(cx / size)},${Math.floor(cz / size)}`;
    const list = groups.get(key);
    if (list) list.push(t);
    else groups.set(key, [t]);
  }
  if (groups.size === 1) {
    if (g !== source) g.dispose();
    return [source];
  }
  const out: BufferGeometry[] = [];
  const names = Object.keys(g.attributes);
  for (const list of groups.values()) {
    const part = new BufferGeometry();
    for (const name of names) {
      const a = g.getAttribute(name) as BufferAttribute;
      const n = a.itemSize;
      const Array_ = a.array.constructor as new (length: number) => typeof a.array;
      const data = new Array_(list.length * 3 * n);
      let w = 0;
      for (const t of list) for (let v = 0; v < 3; v++) for (let k = 0; k < n; k++) data[w++] = a.array[(t * 3 + v) * n + k];
      part.setAttribute(name, new BufferAttribute(data, n, a.normalized));
    }
    part.computeBoundingSphere();
    part.computeBoundingBox();
    out.push(part);
  }
  if (g !== source) g.dispose();
  return out;
}

export function Chunked({ geometry, material, castShadow = false, receiveShadow = false, size = CHUNK }: { geometry: BufferGeometry; material: Material; castShadow?: boolean; receiveShadow?: boolean; size?: number }) {
  const chunks = useMemo(() => chunkGeometry(geometry, size), [geometry, size]);
  useEffect(
    () => () => {
      for (const c of chunks) if (c !== geometry) c.dispose();
    },
    [chunks, geometry],
  );
  return (
    <>
      {chunks.map((c, i) => (
        <mesh key={i} geometry={c} material={material} castShadow={castShadow} receiveShadow={receiveShadow} />
      ))}
    </>
  );
}
