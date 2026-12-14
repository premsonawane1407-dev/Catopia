// Draws a cut-out character: every part of the painting is a textured quad hung on its joint of the skeleton, so posing the skeleton poses the painting. The cloak is
// not a rigid quad but a strip whose rows follow the chain of joints down it, so it sways and trails with the springs. Plain three.js objects with no renderer
// needed to build them (the tests check where the parts end up); the caller supplies the atlas texture.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, type Object3D, type Texture } from "three";
import { Rig } from "../characters/rig";
import { artRigSpec, artUnits, type ArtManifest, type ArtPart } from "./art";

const Z_STEP = 0.004;
const ROWS = 12;
/** How much of the chain's rise and fall a row follows (the rest is held, so a cloak streaming out behind does not collapse into a line). */
const LIFT = 0.35;

class Strip {
  readonly mesh: Mesh;
  private readonly position: BufferAttribute;
  private readonly points: Vector3[];
  /** Where the chain's points are when it hangs straight (the painting), and the one beyond the last joint. */
  private readonly rest: Vector3[];
  private readonly half: number;
  /** How far along the strip's width its middle is from the chain (units). */
  private readonly offset: number;

  constructor(
    private readonly rig: Rig,
    private readonly chain: readonly string[],
    part: ArtPart,
    manifest: ArtManifest,
    material: MeshBasicMaterial,
    offset = 0,
  ) {
    this.offset = offset * manifest.scale;
    const [aw, ah] = manifest.atlas.size;
    this.half = (part.size[0] * manifest.scale) / 2;
    const positions = new Float32Array((ROWS + 1) * 2 * 3);
    const uvs = new Float32Array((ROWS + 1) * 2 * 2);
    for (let k = 0; k <= ROWS; k++) {
      const v = 1 - (part.atlas[1] + (k / ROWS) * part.size[1]) / ah;
      uvs.set([part.atlas[0] / aw, v, (part.atlas[0] + part.size[0]) / aw, v], k * 4);
    }
    const index: number[] = [];
    for (let k = 0; k < ROWS; k++) {
      const a = k * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new BufferGeometry();
    this.position = new BufferAttribute(positions, 3);
    g.setAttribute("position", this.position);
    g.setAttribute("uv", new BufferAttribute(uvs, 2));
    g.setIndex(index);
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.position.z = part.z * Z_STEP;
    this.points = Array.from({ length: chain.length + 1 }, () => new Vector3());
    const at = new Map(manifest.joints.map((j) => [j.name, j.at] as const));
    this.rest = chain.map((j) => {
      const u = artUnits(manifest, at.get(j)![0], at.get(j)![1]);
      return new Vector3(u[0], u[1], 0);
    });
    this.rest.push(this.rest[chain.length - 1].clone().add(this.rest[chain.length - 1].clone().sub(this.rest[chain.length - 2])));
  }

  /** Re-lays the rows down the chain's current shape (call after the rig is posed). */
  update(): void {
    const n = this.chain.length;
    for (let i = 0; i < n; i++) this.rig.pointInRoot(this.chain[i], [0, 0, 0], this.points[i]);
    // one more bone's length beyond the last joint, in the direction the chain was last going
    this.points[n].copy(this.points[n - 1]).add(this.points[n - 1].clone().sub(this.points[n - 2]));
    const p = new Vector3();
    const r = new Vector3();
    for (let k = 0; k <= ROWS; k++) {
      const t = (k / ROWS) * n;
      const i = Math.min(n - 1, Math.floor(t));
      const f = t - i;
      p.copy(this.points[i]).lerp(this.points[i + 1], f);
      r.copy(this.rest[i]).lerp(this.rest[i + 1], f);
      // The rows stay level (a cloak shears like a curtain rather than turning like a plank): the chain moves each row's middle sideways, and lifts it a little.
      const cx = p.x + this.offset;
      const cy = r.y + (p.y - r.y) * LIFT;
      this.position.setXYZ(k * 2, cx - this.half, cy, 0);
      this.position.setXYZ(k * 2 + 1, cx + this.half, cy, 0);
    }
    this.position.needsUpdate = true;
  }
}

export class ArtView {
  readonly rig: Rig;
  readonly material: MeshBasicMaterial;
  readonly parts = new Map<string, Object3D>();
  private readonly strips: Strip[] = [];

  constructor(
    readonly manifest: ArtManifest,
    texture: Texture | null,
  ) {
    this.rig = new Rig(artRigSpec(manifest));
    this.material = new MeshBasicMaterial({ map: texture, alphaTest: 0.5, side: DoubleSide, toneMapped: false });
    const s = manifest.scale;
    const [aw, ah] = manifest.atlas.size;
    const joints = new Map(manifest.joints.map((j) => [j.name, j.at] as const));
    for (const part of manifest.parts) {
      const chain = manifest.chains.find((c) => c.part === part.name);
      if (chain) {
        const strip = new Strip(this.rig, chain.joints, part, manifest, this.material, chain.offset ?? 0);
        this.rig.root.add(strip.mesh);
        this.strips.push(strip);
        this.parts.set(part.name, strip.mesh);
        continue;
      }
      const g = new PlaneGeometry(part.size[0] * s, part.size[1] * s);
      const u0 = part.atlas[0] / aw;
      const u1 = (part.atlas[0] + part.size[0]) / aw;
      const v1 = 1 - part.atlas[1] / ah;
      const v0 = 1 - (part.atlas[1] + part.size[1]) / ah;
      g.setAttribute("uv", new BufferAttribute(new Float32Array([u0, v1, u1, v1, u0, v0, u1, v0]), 2));
      const mesh = new Mesh(g, this.material);
      mesh.frustumCulled = false;
      // the part's middle, relative to its joint, in units; a part with a rest turn is turned about the joint
      const ja = joints.get(part.joint)!;
      const dx = (part.at[0] + part.size[0] / 2 - ja[0]) * s;
      const dy = -(part.at[1] + part.size[1] / 2 - ja[1]) * s;
      const turn = ((part.rest ?? 0) * Math.PI) / 180;
      mesh.position.set(dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn), part.z * Z_STEP);
      mesh.rotation.z = turn;
      this.rig.node(part.joint).add(mesh);
      this.parts.set(part.name, mesh);
    }
  }

  /** Brings the cloak strips up to date with the posed skeleton (call after `rig.apply`). */
  update(): void {
    for (const s of this.strips) s.update();
  }

  dispose(): void {
    this.material.dispose();
    for (const m of this.parts.values()) (m as Mesh).geometry.dispose();
  }
}
