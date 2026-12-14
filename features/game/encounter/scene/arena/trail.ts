// The slash trail: while a blade is swinging, the strip between where its base and tip were over the last instants, drawn as a glowing crescent that fades from
// white-hot at the front through its colour to dark at the back, in four flat bands. It lives in the character's own space (so it follows him and flips with him)
// and is fed the blade's two end points each frame; it knows nothing about the sword or the simulation.
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Vector2 } from "three";

const MAX = 14;

interface Sample {
  a: Vector2;
  b: Vector2;
  t: number;
}

export class SlashTrail {
  readonly mesh: Mesh;
  private readonly samples: Sample[] = [];
  private readonly position: BufferAttribute;
  private readonly color: BufferAttribute;
  private readonly ramp: [number, number, number][];

  /** `life` is how long a sample lasts (seconds); `colors` run from the newest to the oldest (hex), at least three. */
  constructor(
    private readonly life = 0.16,
    colors: readonly number[] = [0xffffff, 0x9ae8ff, 0x3a7aff, 0x101a60],
  ) {
    const g = new BufferGeometry();
    this.position = new BufferAttribute(new Float32Array(MAX * 4 * 3), 3);
    this.color = new BufferAttribute(new Float32Array(MAX * 4 * 4), 4);
    g.setAttribute("position", this.position);
    g.setAttribute("color", this.color);
    const index: number[] = [];
    for (let i = 0; i < MAX; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    g.setIndex(index);
    g.setDrawRange(0, 0);
    this.mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false }));
    this.mesh.frustumCulled = false;
    this.mesh.position.z = 0.1;
    this.ramp = colors.map((c) => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]);
  }

  /** Records the blade's base `a` and tip `b` (the character's plane, units) at `now` (seconds) when `active`, and redraws. */
  update(now: number, active: boolean, a: [number, number], b: [number, number]): void {
    if (active) this.samples.push({ a: new Vector2(a[0], a[1]), b: new Vector2(b[0], b[1]), t: now });
    while (this.samples.length && now - this.samples[0].t > this.life) this.samples.shift();
    while (this.samples.length > MAX + 1) this.samples.shift();
    const n = this.samples.length - 1;
    if (n < 1) {
      this.mesh.geometry.setDrawRange(0, 0);
      return;
    }
    for (let i = 0; i < n; i++) {
      const s0 = this.samples[i];
      const s1 = this.samples[i + 1];
      this.position.setXYZ(i * 4, s0.a.x, s0.a.y, 0);
      this.position.setXYZ(i * 4 + 1, s0.b.x, s0.b.y, 0);
      this.position.setXYZ(i * 4 + 2, s1.a.x, s1.a.y, 0);
      this.position.setXYZ(i * 4 + 3, s1.b.x, s1.b.y, 0);
      // newer is brighter; the age picks one of the flat bands
      for (let v = 0; v < 4; v++) {
        const age = (now - (v < 2 ? s0.t : s1.t)) / this.life;
        const u = Math.min(0.999, Math.max(0, age));
        const band = Math.min(this.ramp.length - 1, Math.floor(u * this.ramp.length));
        const c = this.ramp[band];
        const alpha = Math.floor((1 - u) * 4) / 4;
        // the tip's edge is brighter than the base's, so the crescent has a lit leading rim
        const tipBoost = v % 2 === 1 ? 1 : 0.55;
        this.color.setXYZW(i * 4 + v, c[0], c[1], c[2], alpha * tipBoost);
      }
    }
    this.position.needsUpdate = true;
    this.color.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n * 6);
  }

  clear(): void {
    this.samples.length = 0;
    this.mesh.geometry.setDrawRange(0, 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
  }
}
