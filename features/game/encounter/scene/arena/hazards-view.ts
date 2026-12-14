// Draws the Sovereign's hazards in the same pixel-art language as the rest of the game. The orb is the orb from her painting (cut from its atlas) with a ghost trail;
// each crystal spike is a floor glyph (a ritual circle that brightens and turns) and then a cluster of violet crystals that erupt past their height and settle,
// throwing a burst as they break through; the nova is a jagged three-tone ring of force. A floor wedge shows where one of her melee strikes will land while she
// telegraphs it. Everything is read straight from the simulation each frame; this only keeps one small group of objects per hazard and drops it when the hazard is gone.
import { DoubleSide, Group, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace, Sprite, SpriteMaterial, DataTexture, RGBAFormat, TextureLoader, UnsignedByteType, Vector2, type Texture } from "three";
import { novaRadius, type Hazard } from "@/features/game/encounter/combat/hazards";
import { PixelBuffer } from "@/features/game/encounter/sprite/raster";
import { SOVEREIGN_ART } from "@/features/game/encounter/sprite/sovereign-art";
import type { Fx } from "./fx";

const asTexture = (b: PixelBuffer): DataTexture => {
  const t = new DataTexture(new Uint8Array(b.data), b.w, b.h, RGBAFormat, UnsignedByteType);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = NearestFilter;
  t.minFilter = NearestFilter;
  t.generateMipmaps = false;
  t.flipY = true;
  t.needsUpdate = true;
  return t;
};

/** A cluster of violet crystal prisms standing on a base line, the tallest in the middle. */
function crystalCluster(): PixelBuffer {
  const b = new PixelBuffer(64, 96);
  const prism = (cx: number, base: number, w: number, h: number, lean: number) => {
    b.beginPart();
    b.polygon([cx - w, base, cx - w * 0.78 + lean, base - h * 0.78, cx + lean, base - h, cx + w * 0.78 + lean, base - h * 0.78, cx + w, base]);
    b.endPart({ base: 0x6a34d4, light: 0xd4b4ff, shade: 0x2c1074, line: 0x12083a, depth: 2 });
    // a bright facet line down the face
    b.line(cx - w * 0.2 + lean * 0.5, base - h * 0.85, cx - w * 0.4, base - 2, 0xeadcff);
  };
  prism(16, 94, 9, 44, -3);
  prism(48, 94, 8, 38, 3);
  prism(26, 94, 10, 60, -1);
  prism(40, 94, 9, 70, 2);
  prism(32, 94, 11, 88, 0);
  return b;
}

/** A ritual circle for the floor: two rings, ticks between them and a six-pointed star, in pink on nothing. */
function glyph(): PixelBuffer {
  const b = new PixelBuffer(64, 64);
  const c = 32;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      if ((d > 29 && d < 31) || (d > 21 && d < 22.6)) b.pixel(x, y, d > 25 ? 0xff5cb4 : 0xf0327e);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.line(c + Math.cos(a) * 23, c + Math.sin(a) * 23, c + Math.cos(a) * 28, c + Math.sin(a) * 28, 0xffa6d8);
  }
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 2) / 6) * Math.PI * 2 - Math.PI / 2;
    b.line(c + Math.cos(a0) * 20, c + Math.sin(a0) * 20, c + Math.cos(a1) * 20, c + Math.sin(a1) * 20, 0xff7cc4);
  }
  return b;
}

/** The nova's ring: a bright rim with a jagged outer edge, a violet band, a dark inner band that fades into nothing. */
function novaRing(): PixelBuffer {
  const b = new PixelBuffer(128, 128);
  const c = 64;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy) / c;
      const a = Math.atan2(dy, dx);
      // spikes on the outer edge
      const edge = 0.985 - (0.045 * ((Math.floor(a * 14 + 40) % 2 + 2) % 2) + 0.03 * ((Math.floor(a * 33 + 90) % 3 + 3) % 3 === 0 ? 1 : 0));
      if (d > edge || d < 0.62) continue;
      b.pixel(x, y, d > edge - 0.04 ? 0xf4e8ff : d > 0.84 ? 0xb078ff : d > 0.72 ? 0x5a28b0 : 0x2a0e60);
    }
  }
  return b;
}

/** A fan on the floor, pointing up in the picture: where a strike will land. Hatched, with a bright edge. */
function wedge(): PixelBuffer {
  const b = new PixelBuffer(64, 64);
  const c = [32, 62];
  const pts: number[] = [c[0], c[1]];
  for (let i = 0; i <= 12; i++) {
    const a = -Math.PI / 2 - 0.62 + (i / 12) * 1.24;
    pts.push(c[0] + Math.cos(a) * 60, c[1] + Math.sin(a) * 60);
  }
  b.beginPart();
  b.polygon(pts);
  b.endPart({ base: 0x9a1858, light: 0xff5cb4, shade: 0x5a0a38, line: null, depth: 1 });
  // hatching: every other pair of rows is darker
  for (let y = 0; y < 64; y++) if (y % 4 < 2) for (let x = 0; x < 64; x++) if (b.solid(x, y) && (x + y) % 2 === 0) b.pixel(x, y, 0x70103c);
  return b;
}

const mat = (map: Texture, opacity = 1) => new MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, side: DoubleSide, toneMapped: false });

interface View {
  group: Group;
  parts: { sprite?: Sprite; mesh?: Mesh; material: SpriteMaterial | MeshBasicMaterial }[];
  erupted: boolean;
}

export class HazardsView {
  readonly root = new Group();
  private readonly views = new Map<number, View>();
  private readonly crystalTex = asTexture(crystalCluster());
  private readonly glyphTex = asTexture(glyph());
  private readonly novaTex = asTexture(novaRing());
  private readonly wedgeTex = asTexture(wedge());
  private readonly floor = new PlaneGeometry(1, 1);
  private readonly orbTex: Texture;
  private readonly orbSize: number;
  private readonly wedgeMesh: Mesh;

  constructor() {
    // the orb, cut from the painting's atlas
    const part = SOVEREIGN_ART.parts.find((p) => p.name === "orb")!;
    const [aw, ah] = SOVEREIGN_ART.atlas.size;
    this.orbTex = new TextureLoader().load(`/game/encounter/art/${SOVEREIGN_ART.atlas.file}`);
    this.orbTex.colorSpace = SRGBColorSpace;
    this.orbTex.magFilter = NearestFilter;
    this.orbTex.minFilter = NearestFilter;
    this.orbTex.generateMipmaps = false;
    this.orbTex.offset = new Vector2(part.atlas[0] / aw, 1 - (part.atlas[1] + part.size[1]) / ah);
    this.orbTex.repeat = new Vector2(part.size[0] / aw, part.size[1] / ah);
    this.orbSize = Math.max(part.size[0], part.size[1]) * SOVEREIGN_ART.scale * 1.5;
    this.wedgeMesh = new Mesh(this.floor, mat(this.wedgeTex, 0));
    this.wedgeMesh.visible = false;
    this.wedgeMesh.rotation.order = "YXZ";
    this.root.add(this.wedgeMesh);
  }

  private make(h: Hazard): View {
    const group = new Group();
    const parts: View["parts"] = [];
    if (h.kind === "orb") {
      // the orb and two ghosts behind it
      for (let i = 0; i < 3; i++) {
        const m = new SpriteMaterial({ map: this.orbTex, transparent: true, opacity: i === 0 ? 1 : 0.5 - i * 0.18, depthWrite: false, toneMapped: false });
        const s = new Sprite(m);
        s.scale.setScalar(this.orbSize * (1 - i * 0.18));
        group.add(s);
        parts.push({ sprite: s, material: m });
      }
    } else if (h.kind === "spike") {
      const g = new Mesh(this.floor, mat(this.glyphTex, 0.2));
      g.rotation.x = -Math.PI / 2;
      g.scale.setScalar(1.25);
      g.position.y = 0.03;
      group.add(g);
      parts.push({ mesh: g, material: g.material as MeshBasicMaterial });
      const m = new SpriteMaterial({ map: this.crystalTex, transparent: true, opacity: 1, depthWrite: false, toneMapped: false });
      const s = new Sprite(m);
      s.center.set(0.5, 0.04);
      s.scale.set(0.01, 0.01, 1);
      group.add(s);
      parts.push({ sprite: s, material: m });
    } else {
      const r = new Mesh(this.floor, mat(this.novaTex, 0.95));
      r.rotation.x = -Math.PI / 2;
      r.position.y = 0.05;
      group.add(r);
      parts.push({ mesh: r, material: r.material as MeshBasicMaterial });
    }
    this.root.add(group);
    return { group, parts, erupted: false };
  }

  /** Brings every hazard's picture up to date; `fx` (optional) gets the burst where a crystal breaks through the floor. */
  update(list: readonly Hazard[], fx?: Fx): void {
    const alive = new Set<number>();
    for (const h of list) {
      alive.add(h.id);
      let v = this.views.get(h.id);
      if (!v) {
        v = this.make(h);
        this.views.set(h.id, v);
      }
      const { group, parts } = v;
      if (h.kind === "orb") {
        group.position.set(h.x, 1.15, h.z);
        const len = Math.hypot(h.vx, h.vz) || 1;
        // the ghosts trail behind along the way it is flying (on the floor plane, seen from the side)
        parts.forEach((p, i) => {
          p.sprite!.position.set(-(h.vx / len) * i * 0.35, 0, -(h.vz / len) * i * 0.35);
          p.sprite!.material.rotation = h.age * 0.12 + i;
        });
      } else if (h.kind === "spike") {
        group.position.set(h.x, 0, h.z);
        const warn = h.age < h.delay;
        const glyphPart = parts[0];
        const crystal = parts[1].sprite!;
        // the circle brightens and turns as the eruption nears, then fades as the crystals stand
        glyphPart.mesh!.rotation.z = h.age * 0.05;
        glyphPart.material.opacity = warn ? 0.22 + 0.7 * (h.age / h.delay) : Math.max(0, 0.9 - (h.age - h.delay) / 22);
        const t = warn ? 0 : h.age - h.delay;
        // up past its height in three frames, settle, hold, then sink
        const rise = warn ? 0 : t < 3 ? (t / 3) * 1.18 : t < 7 ? 1.18 - 0.18 * ((t - 3) / 4) : 1;
        const sink = t > 10 ? Math.max(0, 1 - (t - 10) / 14) : 1;
        const hgt = Math.max(0.001, 2.3 * rise * sink);
        crystal.scale.set(1.5 * Math.min(1, 0.4 + rise), hgt, 1);
        parts[1].material.opacity = Math.min(1, sink * 1.4);
        if (!warn && !v.erupted) {
          v.erupted = true;
          fx?.burst(h.x, 0.5, h.z, "magic");
        }
      } else {
        group.position.set(h.x, 0, h.z);
        const r = Math.max(0.01, novaRadius(h));
        group.scale.set(r * 2.1, 1, r * 2.1);
        parts[0].material.opacity = Math.max(0, 0.95 - r / 13);
      }
    }
    for (const [id, v] of this.views) {
      if (alive.has(id)) continue;
      this.root.remove(v.group);
      for (const p of v.parts) p.material.dispose();
      this.views.delete(id);
    }
  }

  /**
   * The floor wedge for one of her strikes, drawn while she telegraphs it: where she stands, which way she faces, how far it reaches, and how far through the
   * telegraph she is (0 to 1; null hides it). It brightens as the blow nears and flashes in its last frames.
   */
  telegraph(x: number, z: number, yaw: number, reach: number, progress: number | null, frame = 0): void {
    if (progress === null) {
      this.wedgeMesh.visible = false;
      return;
    }
    this.wedgeMesh.visible = true;
    this.wedgeMesh.position.set(x, 0.035, z);
    this.wedgeMesh.rotation.set(-Math.PI / 2, yaw + Math.PI, 0);
    // the picture's point is at its bottom edge: the mesh is centred, so slide it out along the way she faces
    this.wedgeMesh.position.x += Math.sin(yaw) * reach * 0.5;
    this.wedgeMesh.position.z += Math.cos(yaw) * reach * 0.5;
    this.wedgeMesh.scale.set(reach * 1.25, reach, 1);
    const flash = progress > 0.8 && frame % 4 < 2;
    (this.wedgeMesh.material as MeshBasicMaterial).opacity = Math.min(0.85, 0.18 + 0.5 * progress + (flash ? 0.25 : 0));
  }

  dispose(): void {
    for (const v of this.views.values()) for (const p of v.parts) p.material.dispose();
    this.views.clear();
    this.crystalTex.dispose();
    this.glyphTex.dispose();
    this.novaTex.dispose();
    this.wedgeTex.dispose();
    this.orbTex.dispose();
    this.floor.dispose();
    (this.wedgeMesh.material as MeshBasicMaterial).dispose();
  }
}
