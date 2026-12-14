// The throne hall the story happens in: a gothic stone hall with a marble floor, pillars, banners, a stepped dais and a crowned throne, a tall moonlit window behind it,
// and torches along the pillars. It answers to the encounter's live values: the flames go down and turn red as dread and the throne's glow rise, the throne's runes
// burn, and lightning (when dread is high) flashes the window. Every material takes the shared dissolve, so the same hall can be eaten away and built back.
// Modest geometry on purpose (boxes, cylinders, cones): at the sizes it is seen the look comes from the light, the floor pattern and the fog.
import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  UnsignedByteType,
  type BufferGeometry,
  type Material,
} from "three";
import type { EncounterLive } from "@/features/game/encounter/live";
import { HALL } from "@/features/game/encounter/story/layout";
import { PixelBuffer } from "@/features/game/encounter/sprite/raster";
import { makeDissolvable, type DissolveUniforms } from "./dissolve";

const tex = (b: PixelBuffer, repeat?: [number, number]): DataTexture => {
  const t = new DataTexture(new Uint8Array(b.data), b.w, b.h, RGBAFormat, UnsignedByteType);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = NearestFilter;
  t.minFilter = NearestFilter;
  t.generateMipmaps = false;
  t.flipY = true;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.needsUpdate = true;
  return t;
};

/** Dark marble in two tones set as a chequer, with thin gold lines between the tiles. */
function floorPicture(): PixelBuffer {
  const b = new PixelBuffer(64, 64);
  const fill = (x0: number, y0: number, color: number) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      // veins: a few diagonal lighter pixels
      const vein = ((x * 3 + y * 5 + x0 * 7) % 23 === 0) || ((x + y * 2 + y0) % 29 === 0);
      b.pixel(x0 + x, y0 + y, vein ? color + 0x0a0a10 : color);
    }
  };
  fill(0, 0, 0x1a1c2c);
  fill(32, 0, 0x242640);
  fill(0, 32, 0x242640);
  fill(32, 32, 0x1a1c2c);
  for (let i = 0; i < 64; i++) {
    for (const k of [0, 31, 32, 63]) {
      b.pixel(i, k, 0x6a5a3a);
      b.pixel(k, i, 0x6a5a3a);
    }
  }
  return b;
}

/** A small flame: a hot white core inside yellow inside orange, with a licking tip. */
function flamePicture(): PixelBuffer {
  const b = new PixelBuffer(16, 28);
  const flame = (w: number, h: number, color: number, lean: number) => {
    b.beginPart();
    b.polygon([8 - w, 27, 8 - w * 0.9, 27 - h * 0.45, 8 - w * 0.4 + lean, 27 - h * 0.8, 8 + lean, 27 - h, 8 + w * 0.4 + lean, 27 - h * 0.78, 8 + w * 0.9, 27 - h * 0.45, 8 + w, 27]);
    b.endPart({ base: color, line: null });
  };
  flame(7, 26, 0xff6a1c, 1);
  flame(5, 20, 0xffb03c, 0);
  flame(3, 13, 0xfff0a0, 0);
  flame(1.6, 7, 0xffffff, 0);
  return b;
}

export interface HallSet {
  group: Group;
  /** Brings the hall up to date with the live values (`time` seconds, for the flicker and the sway). */
  update(live: EncounterLive, time: number, dt: number): void;
  /** Where the throne's seat is (for the kitten and the Knight). */
  seat: [number, number, number];
  dispose(): void;
}

export function createHall(dissolve: DissolveUniforms): HallSet {
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: DataTexture[] = [];

  const std = (color: number, o: { rough?: number; metal?: number; emissive?: number; emissiveIntensity?: number; map?: DataTexture } = {}) => {
    const m = new MeshStandardMaterial({ color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0.1, emissive: new Color(o.emissive ?? 0x000000), emissiveIntensity: o.emissiveIntensity ?? 1, map: o.map ?? null, side: DoubleSide });
    makeDissolvable(m, dissolve);
    materials.push(m);
    return m;
  };
  const basic = (color: number) => {
    const m = new MeshBasicMaterial({ color, toneMapped: false, side: DoubleSide });
    makeDissolvable(m, dissolve);
    materials.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number, m: Material, x: number, y: number, z: number) => {
    const g = new BoxGeometry(w, h, d);
    geometries.push(g);
    const mesh = new Mesh(g, m);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  const stone = std(0x3a3e62, { rough: 0.92 });
  const stoneLight = std(0x575e8a, { rough: 0.9 });
  const gold = std(0x8a7040, { rough: 0.4, metal: 0.7 });
  const cloth = std(0x7a1830, { rough: 1 });
  const rune = std(0x200606, { emissive: 0xff2a3a, emissiveIntensity: 0 });
  const floorTex = tex(floorPicture(), [HALL.halfWidth, 12]);
  textures.push(floorTex);

  // ---- floor and shell
  const floorGeometry = new PlaneGeometry(HALL.halfWidth * 2, HALL.zMax - HALL.zMin);
  geometries.push(floorGeometry);
  const floor = new Mesh(floorGeometry, std(0xffffff, { rough: 0.55, metal: 0.25, map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (HALL.zMax + HALL.zMin) / 2);
  group.add(floor);
  // (a cutaway: the near wall, its pillars, banners and torches are left out, because the camera always looks in from that side)
  box(0.8, 9.5, HALL.zMax - HALL.zMin + 1, stone, HALL.halfWidth + 0.4, 4.75, (HALL.zMax + HALL.zMin) / 2);
  box(HALL.halfWidth * 2 + 2, 9.5, 0.8, stone, 0, 4.75, HALL.zMax + 0.4);
  box(HALL.halfWidth * 2 + 2, 9.5, 0.8, stone, 0, 4.75, HALL.zMin - 0.4);
  box(HALL.halfWidth * 2 + 2, 0.4, HALL.zMax - HALL.zMin + 2, std(0x08080f), 0, 9.6, (HALL.zMax + HALL.zMin) / 2);

  // ---- pillars with bases and capitals
  const pillarGeometry = new CylinderGeometry(0.5, 0.56, 8.4, 10);
  geometries.push(pillarGeometry);
  const pillarZ = [-10.5, -6.5, -2.5, 1.5];
  for (const x of [5.7]) {
    for (const z of pillarZ) {
      const p = new Mesh(pillarGeometry, stoneLight);
      p.position.set(x, 4.2, z);
      group.add(p);
      box(1.5, 0.4, 1.5, stone, x, 0.2, z);
      box(1.4, 0.5, 1.4, gold, x, 8.5, z);
    }
  }

  // ---- banners between the pillars
  const banners: Mesh[] = [];
  for (const x of [7.35]) {
    for (const z of [-8.5, -4.5, -0.5]) {
      const b = box(0.05, 5.2, 1.5, cloth, x, 5.4, z);
      banners.push(b);
    }
  }

  // ---- the dais, its steps and the throne
  box(9, 0.38, 1.2, stoneLight, 0, 0.19, 5.2);
  box(8.4, 0.76, 1.2, stoneLight, 0, 0.38, 6.4);
  box(7.6, 1.15, 3, stoneLight, 0, 0.575, 8.5);
  for (const x of [-1.2, 0, 1.2]) box(0.3, 0.2, 0.05, rune, x, 0.19, 4.58);
  const seatY = HALL.daisTop;
  box(1.6, 0.5, 1.5, std(0x2a1620), 0, seatY + 0.25, 9.2);
  box(2.0, 3.9, 0.4, std(0x24121c), 0, seatY + 2.1, 10.1);
  for (const x of [-0.9, 0.9]) box(0.25, 1.0, 1.3, std(0x24121c), x, seatY + 0.8, 9.2);
  const spikeGeometry = new ConeGeometry(0.18, 1, 5);
  geometries.push(spikeGeometry);
  [-0.85, -0.45, 0, 0.45, 0.85].forEach((x, i) => {
    const h = i === 2 ? 1.6 : i % 2 === 0 ? 1.1 : 0.8;
    const s = new Mesh(spikeGeometry, std(0x2a1520));
    s.scale.set(1, h, 1);
    s.position.set(x, seatY + 4.05 + h / 2, 10.1);
    group.add(s);
  });
  box(0.5, 2.6, 0.06, rune, 0, seatY + 2.15, 9.88);
  box(1.2, 0.18, 0.06, rune, 0, seatY + 1.3, 9.88);
  box(1.2, 0.18, 0.06, rune, 0, seatY + 3.0, 9.88);
  box(1.8, 0.1, 1.4, rune, 0, seatY + 0.52, 9.2).visible = false;

  // ---- the window behind the throne, and its bars
  const windowMaterial = basic(0x5a78d0);
  box(3.4, 6.4, 0.1, windowMaterial, 0, 5.8, HALL.zMax - 0.1);
  for (const x of [-1.1, 0, 1.1]) box(0.14, 6.6, 0.16, stone, x, 5.8, HALL.zMax - 0.2);
  for (const y of [3.4, 5.4, 7.4]) box(3.6, 0.14, 0.16, stone, 0, y, HALL.zMax - 0.2);

  // ---- torches
  const flameTexture = tex(flamePicture());
  textures.push(flameTexture);
  const torches: { sprite: Sprite; light: PointLight | null; base: number; phase: number }[] = [];
  let lightsLeft = 6;
  for (const x of [-5.15, 5.15]) {
    for (const z of pillarZ) {
      if (x > 0) box(0.16, 0.5, 0.16, gold, x, 3.0, z);
      const m = new SpriteMaterial({ map: flameTexture, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
      materials.push(m);
      const sprite = new Sprite(m);
      sprite.scale.set(0.5, 0.85, 1);
      sprite.position.set(x, 3.6, z);
      // the near side keeps its light (the hall is lit from both sides) but not its flame, which would float in the air
      sprite.visible = x > 0;
      group.add(sprite);
      let light: PointLight | null = null;
      if (lightsLeft > 0 && (z === pillarZ[1] || z === pillarZ[3] || z === pillarZ[2])) {
        lightsLeft--;
        light = new PointLight(0xff9a50, 34, 18, 1.5);
        light.position.set(x * 0.9, 3.7, z);
        group.add(light);
      }
      torches.push({ sprite, light, base: 34, phase: x * 3 + z });
    }
  }
  const throneLight = new PointLight(0xff2a3a, 0, 11, 1.6);
  throneLight.position.set(0, seatY + 2.2, 8.2);
  group.add(throneLight);

  // ---- ambient and moon light
  const ambient = new AmbientLight(0x5a66a8, 1.9);
  const hemi = new HemisphereLight(0x7a8ad0, 0x20182c, 1.0);
  const moon = new DirectionalLight(0x9ab4ff, 2.2);
  moon.position.set(0, 8, HALL.zMax - 1);
  moon.target.position.set(0, 0, 0);
  group.add(ambient, hemi, moon, moon.target);

  const tmp = new Color();
  const warm = new Color(0xff9a50);
  const red = new Color(0xff2a3a);
  let lightning = 0;
  let nextLightning = 2;

  return {
    group,
    seat: [0, seatY + 0.5, 9.2],
    update(live, time, dt) {
      const dim = 1 - live.flameDim;
      tmp.copy(warm).lerp(red, Math.min(1, live.redGlow * 0.8));
      for (const t of torches) {
        const flick = 0.82 + 0.18 * Math.sin(time * 9 + t.phase) * Math.sin(time * 5.3 + t.phase * 1.7);
        const k = dim * flick;
        t.sprite.scale.set(0.5 * (0.5 + 0.5 * k), 0.85 * (0.35 + 0.65 * k), 1);
        (t.sprite.material as SpriteMaterial).color.copy(tmp);
        (t.sprite.material as SpriteMaterial).opacity = 0.35 + 0.65 * dim;
        if (t.light) {
          t.light.intensity = t.base * k;
          t.light.color.copy(tmp);
        }
      }
      // the throne: its runes burn and it throws a red light
      (rune as MeshStandardMaterial).emissiveIntensity = live.redGlow * 1.6;
      throneLight.intensity = live.redGlow * 30;
      // the hall goes darker and colder as the dread rises, with lightning at the worst of it
      ambient.intensity = 1.9 * (1 - 0.6 * live.dread);
      hemi.intensity = 1.0 * (1 - 0.55 * live.dread);
      moon.intensity = 2.2 * (1 - 0.45 * live.dread);
      lightning = Math.max(0, lightning - dt * 6);
      if (live.dread > 0.3 && time > nextLightning) {
        lightning = 1;
        nextLightning = time + 1.4 + ((Math.sin(time * 12.9898) * 43758.5453) % 1 + 1) % 1 * 3.2;
      }
      windowMaterial.color.setHex(0x5a78d0).lerp(tmp.setHex(0xeaf0ff), lightning);
      moon.intensity += lightning * 5;
      for (const [i, b] of banners.entries()) b.rotation.z = Math.sin(time * (0.7 + live.dread * 1.6) + i) * (0.02 + 0.07 * live.dread);
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
