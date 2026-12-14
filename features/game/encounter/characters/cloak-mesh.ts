// Draws a CapeSim: a grid mesh whose vertices follow the simulation every frame, wearing a small hand-drawn cloth texture (folds, a torn and ragged hem, a few
// holes) whose cut-out edges are what make a cloak look tattered. The sim works in world space; the mesh lives under the fighter's group, so each frame
// the world positions are brought into the group's own space.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, NearestFilter, SRGBColorSpace, Vector3, type Material, type Object3D } from "three";
import { lcg } from "../../world/part-list";
import type { CapeSim } from "./cloak-sim";

export interface ClothLook {
  base: string;
  dark: string;
  light: string;
  seed: number;
  /** How much of the bottom is cut into a ragged edge (0 to 0.5), and how many holes are torn near it. */
  hem: number;
  holes: number;
  /** Pixels across; the cloth reads as pixel-art at this size. */
  size?: number;
}

/** A cloth texture: v = 1 at the top (the pinned edge). Browser only. */
export function makeClothTexture(look: ClothLook): CanvasTexture {
  const w = look.size ?? 48;
  const h = Math.round(w * 1.5);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  const rand = lcg(look.seed);
  const base = new Color(look.base);
  const dark = new Color(look.dark);
  const light = new Color(look.light);
  const tmp = new Color();
  const img = g.createImageData(w, h);
  // vertical folds: a few overlapping sine ridges
  const phase = [rand() * 6, rand() * 6, rand() * 6];
  const ragged: number[] = [];
  for (let x = 0; x < w; x++) {
    // teeth along the hem: a sawtooth of random depth, so no two tears match
    const tooth = ((x * 0.37 + phase[0]) % 1 + 1) % 1;
    ragged.push(h * (1 - look.hem) + (0.15 + rand() * 0.85) * Math.abs(tooth - 0.5) * 2 * h * look.hem * 1.6 + rand() * 3);
  }
  const holes: [number, number, number, number][] = [];
  for (let i = 0; i < look.holes; i++) holes.push([Math.floor(rand() * (w - 6)) + 2, Math.floor(h * (0.45 + rand() * 0.3)), 2 + Math.floor(rand() * 3), 2 + Math.floor(rand() * 4)]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const fold = 0.5 + 0.5 * Math.sin(x * 0.55 + phase[0]) * 0.6 + 0.5 * Math.sin(x * 1.3 + phase[1]) * 0.25;
      tmp.copy(dark).lerp(base, Math.min(1, Math.max(0, fold)));
      // a lighter edge at the sides and a darker, rougher lower half
      if (x <= 1 || x >= w - 2) tmp.lerp(light, 0.35);
      if (y > h * 0.55) tmp.lerp(dark, ((y / h - 0.55) / 0.45) * 0.45);
      if (rand() < 0.05) tmp.lerp(dark, 0.4);
      let alpha = 255;
      if (y > ragged[x]) alpha = 0;
      for (const [hx, hy, hw, hh] of holes) if (x >= hx && x < hx + hw && y >= hy && y < hy + hh) alpha = 0;
      const o = (y * w + x) * 4;
      img.data[o] = Math.round(tmp.r * 255);
      img.data[o + 1] = Math.round(tmp.g * 255);
      img.data[o + 2] = Math.round(tmp.b * 255);
      img.data[o + 3] = alpha;
    }
  }
  g.putImageData(img, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

export class ClothMesh {
  readonly mesh: Mesh;
  private readonly geometry: BufferGeometry;
  private readonly position: BufferAttribute;
  private readonly scratch = new Vector3();

  constructor(readonly sim: CapeSim, material: Material, shade: { top: number; bottom: number } = { top: 1, bottom: 0.7 }) {
    const { cols, rows } = sim;
    const n = sim.count;
    const g = new BufferGeometry();
    this.position = new BufferAttribute(new Float32Array(n * 3), 3);
    const uv = new Float32Array(n * 2);
    const color = new Float32Array(n * 3);
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const i = r * (cols + 1) + c;
        uv[i * 2] = c / cols;
        uv[i * 2 + 1] = 1 - r / rows;
        const k = shade.top + (shade.bottom - shade.top) * (r / rows);
        color.set([k, k, k], i * 3);
      }
    }
    const index: number[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c;
        const b = a + 1;
        const d = a + cols + 1;
        index.push(a, d, b, b, d, d + 1);
      }
    }
    g.setAttribute("position", this.position);
    g.setAttribute("uv", new BufferAttribute(uv, 2));
    g.setAttribute("color", new BufferAttribute(color, 3));
    g.setIndex(index);
    g.setAttribute("normal", new BufferAttribute(new Float32Array(n * 3), 3));
    this.geometry = g;
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
  }

  /** Copies the simulation's world positions into the mesh, expressed in `space`'s own coordinates, and recomputes the normals. */
  update(space: Object3D): void {
    const { pos, count } = this.sim;
    for (let i = 0; i < count; i++) {
      this.scratch.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      space.worldToLocal(this.scratch);
      this.position.setXYZ(i, this.scratch.x, this.scratch.y, this.scratch.z);
    }
    this.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  dispose(): void {
    this.geometry.dispose();
    (this.mesh.material as { map?: { dispose(): void } | null }).map?.dispose();
    this.mesh.removeFromParent();
  }
}
