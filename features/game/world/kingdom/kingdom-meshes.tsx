// The Forgotten Kingdom as it appears in the scene: the castle's outside and the throne hall, each a handful of merged meshes (stone, slate roof, wood,
// plain metal, foliage, and the unlit glow of lit slits and coals). The camera looks down from the south, so a wall, a tower or a pillar between the camera
// and the cat would hide it: anything that would is thinned out in a fine dither round the cat, the way trees and the palm fronds are.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferGeometry, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, type Group as ThreeGroup, type Material, type Texture } from "three";
import { ROOF_WEATHERING, STONE_WEATHERING, WOOD_WEATHERING, weather, type Weathering } from "../../render/weathering";
import { Chunked } from "../chunked";
import { createSurfaceMaterial, type SurfaceTextures } from "../../render/surface-material";
import type { TierSpec } from "../../quality/tiers";
import type { TimePreset } from "../../render/time-presets";
import { CASE_LAMP, FLAME_POWER, flameLights, setFlameSources, updateFlameLights, withFlameLights, type FlameLightSource } from "../../render/flame-lights";
import { seeThroughCat } from "../../render/see-through";
import { hasKingdom, type KingdomSpecs } from "../map/kingdom";
import type { Vec3 } from "../stage-constants";
import type { WorldFx } from "../world-fx";
import { hallAtmosphere } from "./atmosphere-state";
import { CASE_HEIGHT, PLINTH_TOP } from "./chamber-layout";
import { flameBases } from "./fire-points";
import type { Fire as FireSpec } from "./layout";
import { buildGateGeometries } from "./gate-geometry";
import { Chandelier } from "./chandelier";
import { Carpet, Cloth } from "./cloth";
import { Fire } from "./fire";
import { PolishedFloor } from "./floor";
import { StainedGlass, type LightRoom } from "./glass";
import { HallAir } from "./hall-atmosphere";
import { Kitten, ThroneLights } from "./kitten";
import { buildChamberGeometries } from "./chamber-geometry";
import { buildHallGeometries } from "./hall-geometry";
import { useCastleEnvironment } from "./shine";
import type { KitLists } from "./kit";

type Geometries = Record<keyof KitLists, BufferGeometry>;

/** How far round the cat on the screen the cut-away reaches: fully open inside the first number, solid beyond the second. */
const NEAR = 1.7;
const FAR = 4.4;

/** The cut-away for an unlit (basic) material, which has no `vViewPosition`. */
function seeThroughBasic(material: Material, focus: Vec3): void {
  // The glow remains solid; keep the signature while older callers are migrated.
  void material;
  void focus;
}

/** How strongly each castle surface reads as relief (render/surface-material.ts): the joints of the ashlar, the courses of the slates, the grain of the boards. */
const RELIEF = { stone: 1.6, roof: 1.3, wood: 1.1, none: 0 } as const;

export interface KingdomMaterials {
  stone: Material;
  slate: Material;
  wood: Material;
  plain: Material;
  metal: Material;
  foliage: Material;
  glow: Material;
}

export function useKingdomMaterials(textures: SurfaceTextures, focus: Vec3, environment: Texture | null = null): KingdomMaterials {
  const materials = useMemo<KingdomMaterials>(() => {
    const make = (profile: "stone" | "wood" | "none" | "roof", weathering?: Weathering) => {
      const m = createSurfaceMaterial({ profile, textures, vertexColors: true, relief: RELIEF[profile] });
      if (weathering) weather(m, weathering);
      seeThroughCat(m, focus, { near: NEAR, far: FAR, amount: 0.95, key: "kingdom-see-through" });
      return m;
    };
    const foliage = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: DoubleSide });
    seeThroughCat(foliage, focus, { near: NEAR, far: FAR, amount: 0.95, key: "kingdom-see-through-foliage" });
    // (the castle's metal is lit by the environment of shine.ts as well as by every flame, so it shines with what is round it: windows, fires, the dark vault)
    const metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.78, envMap: environment, envMapIntensity: 1.15 });
    seeThroughCat(metal, focus, { near: NEAR, far: FAR, amount: 0.95, key: "kingdom-see-through-metal" });
    const glow = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: DoubleSide });
    seeThroughBasic(glow, focus);
    const lit = { stone: make("stone", STONE_WEATHERING), slate: make("roof", ROOF_WEATHERING), wood: make("wood", WOOD_WEATHERING), plain: make("none"), metal, foliage };
    // every flame's light falls on all of it (see render/flame-lights.ts)
    for (const m of Object.values(lit)) withFlameLights(m);
    return { ...lit, glow };
  }, [textures, focus, environment]);
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  return materials;
}

// Drawn in 32-unit chunks (world/chunked.tsx), like the world's other big merged meshes. Drawing each material as one mesh instead was measured against it (2026-12-05,
// Full tier, interleaved, both pages open at once): it saves 32 to 96 draw calls but draws 100k to 260k more triangles, and it was no faster at the hall's middle (52.9
// against 53.2 ms) or the forecourt (35.0 against 35.2) and 2 ms slower in the relic gallery (69.1 against 67.3), so the chunks stay.
function Group({ geometries, materials }: { geometries: Geometries; materials: KingdomMaterials }) {
  const has = (g: BufferGeometry) => Boolean(g.getAttribute("position"));
  return (
    <group>
      {has(geometries.stone) && <Chunked geometry={geometries.stone} material={materials.stone} castShadow receiveShadow />}
      {has(geometries.slate) && <Chunked geometry={geometries.slate} material={materials.slate} castShadow receiveShadow />}
      {has(geometries.wood) && <Chunked geometry={geometries.wood} material={materials.wood} castShadow receiveShadow />}
      {has(geometries.plain) && <Chunked geometry={geometries.plain} material={materials.plain} castShadow receiveShadow />}
      {has(geometries.metal) && <Chunked geometry={geometries.metal} material={materials.metal} castShadow receiveShadow />}
      {has(geometries.foliage) && <Chunked geometry={geometries.foliage} material={materials.foliage} castShadow receiveShadow />}
      {has(geometries.glow) && <Chunked geometry={geometries.glow} material={materials.glow} />}
    </group>
  );
}

export interface KingdomMeshesProps {
  textures: SurfaceTextures;
  kingdom: KingdomSpecs;
  focus: Vec3;
  preset: TimePreset;
  tier: TierSpec;
  motion: boolean;
  /** The height of the ground at a spot (the carpet follows it down the dais steps). */
  groundAt: (x: number, z: number) => number;
  /** The world's shared effects (the story flags: the sleeping kitten wakes when she is whispered to). */
  fx: WorldFx;
}

/** Lightning is seen through the glass; the thunder follows a moment later, for the sound to play. */
const thunder = (delay: number) => window.dispatchEvent(new CustomEvent("catopia:thunder", { detail: { delay } }));

/** One light for each flame-holder of the castle: the gate's torches and braziers, the hall's, the chambers', the chandeliers'. */
function flameSourcesOf(kingdom: KingdomSpecs): FlameLightSource[] {
  const out: FlameLightSource[] = [];
  const add = (fire: FireSpec, ox: number, oy: number, oz: number) => {
    const spec = FLAME_POWER[fire.kind] ?? FLAME_POWER.candle;
    const base = flameBases(fire)[0] ?? fire.position;
    out.push({ x: base[0] + ox, y: base[1] + oy + 0.12, z: base[2] + oz, radius: spec.radius * Math.sqrt(fire.scale), power: spec.power * fire.scale, seed: (fire.seed % 997) / 997, weight: 0, on: true });
  };
  for (const f of kingdom.gate?.fires ?? []) add(f, 0, 0, 0);
  const hall = kingdom.hall;
  if (hall) {
    for (const f of [...hall.fires, ...hall.chambers.flatMap((c) => c.fires)]) add(f, hall.origin[0], hall.origin[1], hall.origin[2]);
    // every display case has its own small lamp under its cap, so what is in it is seen: a soft light close to the relic, reaching only a little way
    for (const c of hall.chambers) {
      for (const p of c.props) {
        if (!c.relics[p.id]) continue;
        out.push({ x: p.position[0] + hall.origin[0], y: p.position[1] + PLINTH_TOP + CASE_HEIGHT - 0.1 + hall.origin[1], z: p.position[2] + hall.origin[2], radius: CASE_LAMP.radius, power: CASE_LAMP.power, seed: (p.seed % 997) / 997, weight: 0, on: true });
      }
    }
  }
  return out;
}

/** How far from the castle's middle the inside is still drawn (past this, nothing of it could be seen, and its lights and flames are not worth the cost). */
const INSIDE_DRAWN_WITHIN = 62;

export function KingdomMeshes({ textures, kingdom, focus, preset, tier, motion, groundAt, fx }: KingdomMeshesProps) {
  const present = hasKingdom(kingdom);
  // what the metal reflects (not made on the lowest tier, which has no post stack either)
  const environment = useCastleEnvironment(tier.post);
  const materials = useKingdomMaterials(textures, focus, environment);
  const gate = useMemo(() => (kingdom.gate ? buildGateGeometries(kingdom.gate) : null), [kingdom.gate]);
  const hall = useMemo(() => (kingdom.hall ? buildHallGeometries(kingdom.hall) : null), [kingdom.hall]);
  const chambers = useMemo(() => (kingdom.hall ? buildChamberGeometries(kingdom.hall) : null), [kingdom.hall]);
  useEffect(() => () => void (gate && Object.values(gate).forEach((g) => g.dispose())), [gate]);
  useEffect(() => () => void (hall && Object.values(hall).forEach((g) => g.dispose())), [hall]);
  useEffect(() => () => void (chambers && Object.values(chambers).forEach((g) => g.dispose())), [chambers]);
  const inside = useRef<ThreeGroup>(null);
  // the flames' light: the nearest to the cat light everything round them, at the quality the tier allows
  const flameSources = useMemo(() => flameSourcesOf(kingdom), [kingdom]);
  useEffect(() => {
    setFlameSources(flameSources);
    return () => setFlameSources([]);
  }, [flameSources]);
  useEffect(() => {
    flameLights.slots = tier.pointLights >= 4 ? 16 : tier.pointLights >= 2 ? 8 : 0;
  }, [tier]);
  useFrame(({ camera, clock }, delta) => {
    updateFlameLights(camera, focus, motion ? clock.elapsedTime : 0, Math.min(delta, 0.05), hallAtmosphere.gust);
  });
  const origin = kingdom.hall?.origin;
  // The carpet follows the ground's height down the dais steps; the hall's own frame is the world's moved by its origin.
  const hallGround = useMemo(() => (origin ? (x: number, z: number) => groundAt(x + origin[0], z + origin[2]) - origin[1] : groundAt), [groundAt, origin]);
  // The floor each window's light falls on: the nave for the hall's own windows, the room for a chamber's.
  const roomOf = useMemo(() => {
    const hallLayout = kingdom.hall;
    if (!hallLayout) return undefined;
    return (w: { position: [number, number, number] }): LightRoom => {
      if (Math.abs(w.position[0]) > 8.7) {
        const c = hallLayout.chambers.find((q) => Math.sign(w.position[0]) === q.side && w.position[2] >= q.zN - 0.1 && w.position[2] <= q.zS + 0.1);
        if (c) return { x0: Math.min(c.side * c.x0, c.side * c.x1), x1: Math.max(c.side * c.x0, c.side * c.x1), z0: c.zN, z1: c.zS };
      }
      return { x0: -8, x1: 8, z0: -18, z1: 14 };
    };
  }, [kingdom.hall]);
  // The inside of the castle is only drawn while the cat is near it.
  useFrame(() => {
    const g = inside.current;
    if (!g || !origin) return;
    g.visible = Math.hypot(focus[0] - origin[0], focus[2] - origin[2]) < INSIDE_DRAWN_WITHIN;
  });
  if (!present) return null;
  const layout = kingdom.hall;
  return (
    <>
      {gate && <Group geometries={gate} materials={materials} />}
      {kingdom.gate && <Fire fires={kingdom.gate.fires} focus={focus} tier={tier} motion={motion} />}
      {kingdom.gate && <StainedGlass windows={kingdom.gate.windows} kind="gate" preset={preset} tier={tier} motion={motion} />}
      {layout && hall && chambers && origin && (
        <group ref={inside} position={origin}>
          <Group geometries={hall} materials={materials} />
          <Group geometries={chambers} materials={materials} />
          <Fire fires={[...layout.fires, ...layout.chambers.flatMap((c) => c.fires)]} focus={focus} tier={tier} motion={motion} />
          <Cloth banners={[...layout.banners, ...layout.chambers.flatMap((c) => c.banners)]} tier={tier} motion={motion} cat={() => ({ x: fx.cat.x - origin[0], z: fx.cat.z - origin[2] })} focus={focus} />
          <PolishedFloor layout={layout} tier={tier} />
          <Carpet groundAt={hallGround} fromZ={12.9} toZ={-14.8} />
          {layout.chandeliers.map((c) => (
            <Chandelier key={c.id} id={c.id} position={c.position} seed={c.seed} light={false} focus={focus} tier={tier} motion={motion} environment={environment} />
          ))}
          <Kitten position={layout.seat} motion={motion} fx={fx} />
          <ThroneLights throne={layout.throne.position} tier={tier} motion={motion} />
          <HallAir tier={tier} motion={motion} onThunder={thunder} />
          <StainedGlass windows={[...layout.windows, ...layout.chambers.flatMap((c) => c.windows)]} kind="hall" preset={preset} tier={tier} motion={motion} roomOf={roomOf} />
        </group>
      )}
    </>
  );
}
