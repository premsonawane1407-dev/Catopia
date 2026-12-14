// Impact effects, in the same pixel-art language as the rest: a starburst where a blow lands, shards that fly from it and fall, and a ring of force on the floor for the
// heavy ones. Their pictures are drawn once with the pixel painter (flat colours, hard edges) and shown as billboards that grow and fade. Colours say who hit whom:
// cold blue-white for the Knight's blows, hot pink for the Sovereign's, violet for her magic.
import { AdditiveBlending, DataTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, RGBAFormat, SRGBColorSpace, Sprite, SpriteMaterial, UnsignedByteType } from "three";
import { PixelBuffer } from "@/features/game/encounter/sprite/raster";

export type FxKind = "light" | "heavy" | "hurt" | "magic";

const PALETTE: Record<FxKind, [number, number, number]> = {
  light: [0xffffff, 0x9ae8ff, 0x3a7aff],
  heavy: [0xffffff, 0xb8f0ff, 0x4a8aff],
  hurt: [0xffffff, 0xffa6d8, 0xf0327e],
  magic: [0xffffff, 0xd8b0ff, 0x8a40ff],
};

const textureOf = (b: PixelBuffer): DataTexture => {
  const t = new DataTexture(new Uint8Array(b.data), b.w, b.h, RGBAFormat, UnsignedByteType);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = NearestFilter;
  t.minFilter = NearestFilter;
  t.generateMipmaps = false;
  t.flipY = true;
  t.needsUpdate = true;
  return t;
};

/** A starburst: long spikes between short ones, in three nested layers, with a hot core. */
function starburst(size: number, [core, mid, edge]: [number, number, number], spikes = 8): PixelBuffer {
  const b = new PixelBuffer(size, size);
  const c = size / 2;
  const star = (R: number, r: number, color: number) => {
    const pts: number[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? R : r;
      pts.push(c + Math.cos(ang) * rad, c + Math.sin(ang) * rad);
    }
    b.beginPart();
    b.polygon(pts);
    b.endPart({ base: color, line: null });
  };
  star(c - 0.5, c * 0.3, edge);
  star(c * 0.74, c * 0.26, mid);
  star(c * 0.46, c * 0.2, core);
  return b;
}

/** A flat ring (for the floor): drawn pixel by pixel, a bright rim inside a dim band. */
function ring(size: number, [core, mid, edge]: [number, number, number]): PixelBuffer {
  const b = new PixelBuffer(size, size);
  const c = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c;
      if (d > 0.98 || d < 0.7) continue;
      b.pixel(x, y, d > 0.9 ? edge : d > 0.8 ? mid : core);
    }
  }
  return b;
}

function shard(size: number, [core, mid]: [number, number, number]): PixelBuffer {
  const b = new PixelBuffer(size, size);
  const c = size / 2;
  b.beginPart();
  b.polygon([c, 0.5, size - 0.5, c, c, size - 0.5, 0.5, c]);
  b.endPart({ base: mid, light: core, line: null });
  return b;
}

interface Item {
  object: Sprite | Mesh;
  material: SpriteMaterial | MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  life: number;
  from: number;
  to: number;
}

export class Fx {
  readonly root = new Group();
  private readonly items: Item[] = [];
  private readonly textures = new Map<string, DataTexture>();
  private readonly ringGeometry = new PlaneGeometry(1, 1);

  private tex(key: string, make: () => PixelBuffer): DataTexture {
    let t = this.textures.get(key);
    if (!t) {
      t = textureOf(make());
      this.textures.set(key, t);
    }
    return t;
  }

  private sprite(map: DataTexture, x: number, y: number, z: number, size: number, life: number, o: Partial<Item> = {}): void {
    const material = new SpriteMaterial({ map, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
    const s = new Sprite(material);
    s.position.set(x, y, z);
    s.scale.setScalar(size * (o.from ?? 0.6));
    this.root.add(s);
    this.items.push({ object: s, material, vx: 0, vy: 0, vz: 0, gravity: 0, age: 0, life, from: o.from ?? 0.6, to: o.to ?? 1.3, ...o, ...{ size } } as Item & { size: number });
    (this.items[this.items.length - 1] as Item & { size: number }).size = size;
  }

  /** A blow landing at a point: a starburst and shards, with a ring on the floor for a heavy one. `dir` is the way the blow was travelling on the floor. */
  burst(x: number, y: number, z: number, kind: FxKind, dirX = 0, dirZ = 0): void {
    const heavy = kind === "heavy" || kind === "magic";
    const pal = PALETTE[kind];
    const size = heavy ? 1.7 : 1.05;
    this.sprite(this.tex(`burst:${kind}`, () => starburst(48, pal, heavy ? 10 : 8)), x, y, z, size, heavy ? 0.26 : 0.18, { from: 0.35, to: 1.15 });
    const shards = heavy ? 9 : 5;
    const tex = this.tex(`shard:${kind}`, () => shard(10, pal));
    for (let i = 0; i < shards; i++) {
      const ang = (i / shards) * Math.PI * 2 + (kind.length + i) * 0.7;
      const speed = (heavy ? 4.5 : 3) + ((i * 37) % 5) * 0.5;
      this.sprite(tex, x, y, z, 0.17, 0.42, { vx: Math.cos(ang) * speed + dirX * 1.5, vy: 1.2 + ((i * 53) % 4) * 0.7, vz: Math.sin(ang) * speed + dirZ * 1.5, gravity: 11, from: 1, to: 0.3 });
    }
    if (heavy) this.ring(x, z, kind, 1.6);
  }

  private seed = 7;
  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** One mote of light drawn in toward a point from a ring round it: call every few frames while something gathers power. */
  gather(x: number, y: number, z: number, kind: FxKind, radius = 1.1): void {
    const life = 0.34;
    const a = this.rnd() * Math.PI * 2;
    const r = radius * (0.8 + 0.4 * this.rnd());
    const sx = x + Math.cos(a) * r;
    const sz = z + Math.sin(a) * r;
    const sy = y + (this.rnd() - 0.5) * r;
    // small, in the colour of the power (not white), and gone by the time they arrive
    this.sprite(this.tex(`mote:${kind}`, () => shard(8, [PALETTE[kind][1], PALETTE[kind][2], PALETTE[kind][2]])), sx, sy, sz, 0.085, life, { vx: (x - sx) / life, vy: (y - sy) / life, vz: (z - sz) / life, from: 1, to: 0.25 });
  }

  /** A small puff of motes thrown out along the floor (a dash, a hard step). */
  puff(x: number, z: number, kind: FxKind): void {
    const tex = this.tex(`shard:${kind}`, () => shard(10, PALETTE[kind]));
    for (let i = 0; i < 6; i++) {
      const a = this.rnd() * Math.PI * 2;
      const speed = 1.4 + this.rnd() * 1.6;
      this.sprite(tex, x, 0.1, z, 0.18, 0.45, { vx: Math.cos(a) * speed, vy: 0.5 + this.rnd(), vz: Math.sin(a) * speed, gravity: 4, from: 1, to: 0.2 });
    }
  }

  /** A ring of force on the floor, growing to `radius` units across. */
  ring(x: number, z: number, kind: FxKind, radius: number): void {
    const pal = PALETTE[kind];
    const material = new MeshBasicMaterial({ map: this.tex(`ring:${kind}`, () => ring(64, pal)), transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false });
    const m = new Mesh(this.ringGeometry, material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.04, z);
    m.scale.setScalar(radius * 0.3);
    this.root.add(m);
    this.items.push(Object.assign({ object: m, material, vx: 0, vy: 0, vz: 0, gravity: 0, age: 0, life: 0.34, from: 0.3, to: 1 }, { size: radius }) as Item);
  }

  update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i] as Item & { size: number };
      it.age += dt;
      const u = it.age / it.life;
      if (u >= 1) {
        this.root.remove(it.object);
        it.material.dispose();
        this.items.splice(i, 1);
        continue;
      }
      it.vy -= it.gravity * dt;
      it.object.position.x += it.vx * dt;
      it.object.position.y = Math.max(0.02, it.object.position.y + it.vy * dt);
      it.object.position.z += it.vz * dt;
      const k = it.from + (it.to - it.from) * Math.min(1, u * 1.6);
      it.object.scale.setScalar(it.size * k);
      // flat bands of opacity, so it fades in steps rather than smoothly
      it.material.opacity = Math.max(0.2, Math.floor((1 - u * u) * 4) / 4);
    }
  }

  dispose(): void {
    for (const it of this.items) it.material.dispose();
    this.items.length = 0;
    for (const t of this.textures.values()) t.dispose();
    this.ringGeometry.dispose();
  }
}
