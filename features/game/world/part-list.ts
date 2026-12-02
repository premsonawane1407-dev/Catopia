// Collects small pieces of geometry, bakes a colour into each one's vertices and merges them into one mesh.
import { BufferGeometry, Color, Float32BufferAttribute, Matrix4 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** The small repeatable random sequence the Phase 0 look test used, so the props look the way they were approved. */
export function lcg(start: number): () => number {
  let s = start;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export class PartList {
  private readonly parts: BufferGeometry[] = [];
  /** The height of the ground the parts being added stand on (written into each vertex as `ground` when `trackGround` is set). */
  ground = 0;

  constructor(private readonly trackGround = false) {}

  private tag(geometry: BufferGeometry): void {
    if (!this.trackGround) return;
    const count = geometry.getAttribute("position").count;
    geometry.setAttribute("ground", new Float32BufferAttribute(new Float32Array(count).fill(this.ground), 1));
  }

  add(source: BufferGeometry, color: string | Color, matrix?: Matrix4): void {
    // The primitives mix indexed and plain triangle lists; merging needs them all the same.
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    if (matrix) geometry.applyMatrix4(matrix);
    const c = typeof color === "string" ? new Color(color) : color;
    const count = geometry.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    this.tag(geometry);
    this.parts.push(geometry);
  }

  /** Adds a piece whose colours are already in its vertices (a merged tree, say), moved by `matrix`. */
  addBaked(source: BufferGeometry, matrix?: Matrix4): void {
    const geometry = source.clone();
    if (matrix) geometry.applyMatrix4(matrix);
    this.tag(geometry);
    this.parts.push(geometry);
  }

  merge(): BufferGeometry {
    if (this.parts.length === 0) return new BufferGeometry();
    // Hand-made geometry (a boat's hull, a frond) has no texture coordinates; the primitives do, and merging needs them all alike.
    for (const part of this.parts) {
      if (!part.getAttribute("uv")) part.setAttribute("uv", new Float32BufferAttribute(new Float32Array(part.getAttribute("position").count * 2), 2));
      if (!part.getAttribute("normal")) part.computeVertexNormals();
    }
    const merged = mergeGeometries(this.parts, false);
    for (const part of this.parts) part.dispose();
    if (!merged) throw new Error("Could not merge the prop geometry: attributes differ");
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }
}
