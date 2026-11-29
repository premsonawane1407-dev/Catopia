// The solid things in the street: the cobbled ground, the merged model pieces, code-built props, bunting,
// the hanging shop sign and wall notices.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { DoubleSide, type Group } from "three";
import { createGroundMaterial, createGroundTextures, createTerrainTexture } from "../render/ground-material";
import { makePosterTexture, makeSignTexture, type SignKind } from "../render/pixel-textures";
import { createSurfaceMaterial, type SurfaceTextures } from "../render/surface-material";
import { createWaterMaterial } from "../render/water-material";
import type { GameAssets } from "./game-assets";
import { SIGN_BOARD_SIZE, buildBuntingGeometry, buildPropGeometries, buildSignChains } from "./props-geometry";
import type { PropSpecs } from "./map/load-map";
import type { Vec3 } from "./stage-constants";
import type { BuntingString, MapData, PosterSpec } from "./map/map-schema";
import type { TerrainGrid } from "./map/terrain";
import { buildTerrainGeometry } from "./map/terrain-mesh";
import { batchPlacements, type Placement } from "./static-batch";

/** What each kind of raised-ground facing is made of: built stone, natural rock, timber, or plastered walls. */
const WALL_PROFILE = { stone: "stone", rock: "stone", wood: "woodwall", plaster: "plaster" } as const;
const WALL_TINT: Record<keyof typeof WALL_PROFILE, [number, number, number]> = { stone: [0.78, 0.72, 0.64], rock: [0.62, 0.55, 0.5], wood: [0.95, 0.9, 0.85], plaster: [1, 0.96, 0.9] };

/**
 * The ground: drawn from the map's terrain grid, each square its own surface, with the edges between them drawn in the
 * shader (render/ground-material.ts). Raised ground adds flat tops at their heights (the same shader paints them) and
 * stone walls wherever a square stands higher than its neighbour: terrace walls, quays, the risers of every stair.
 */
export function Ground({ terrain, grid, surfaces }: { terrain: MapData["terrain"]; grid: TerrainGrid; surfaces: SurfaceTextures }) {
  const textures = useMemo(() => createGroundTextures(), []);
  const index = useMemo(() => createTerrainTexture(grid, terrain.sea), [grid, terrain.sea]);
  // The ground tile repeats `repeat` times across the terrain's width.
  const material = useMemo(() => createGroundMaterial({ textures, terrain: index, grid, tile: terrain.repeat / terrain.size[0], sea: terrain.sea }), [textures, index, grid, terrain.repeat, terrain.size, terrain.sea]);
  const geometry = useMemo(() => buildTerrainGeometry(grid), [grid]);
  const wallMaterial = useMemo(() => createSurfaceMaterial({ profile: WALL_PROFILE[terrain.wall], textures: surfaces, tint: WALL_TINT[terrain.wall] }), [surfaces, terrain.wall]);
  // The coping along the top of every wall is a little lighter, like freshly cut stone.
  const capMaterial = useMemo(() => createSurfaceMaterial({ profile: "stone", textures: surfaces, tint: terrain.wall === "rock" ? [0.72, 0.66, 0.58] : [0.84, 0.8, 0.72] }), [surfaces, terrain.wall]);
  useEffect(() => () => textures.dispose(), [textures]);
  useEffect(() => () => index.dispose(), [index]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => [geometry.tops, geometry.risers, geometry.caps].forEach((g) => g.dispose()), [geometry]);
  useEffect(() => () => wallMaterial.dispose(), [wallMaterial]);
  useEffect(() => () => capMaterial.dispose(), [capMaterial]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[terrain.center?.[0] ?? 0, 0, terrain.center?.[1] ?? 0]} receiveShadow material={material}>
        <planeGeometry args={terrain.size} />
      </mesh>
      {geometry.topCount > 0 && <mesh geometry={geometry.tops} material={material} castShadow receiveShadow />}
      {geometry.riserCount > 0 && <mesh geometry={geometry.risers} material={wallMaterial} castShadow receiveShadow />}
      {geometry.riserCount > 0 && terrain.wall === "stone" && <mesh geometry={geometry.caps} material={capMaterial} receiveShadow />}
    </group>
  );
}

/** Every Kenney model piece, merged into one mesh per surface. */
export function StaticStreet({ assets, textures, placements }: { assets: GameAssets; textures: SurfaceTextures; placements: readonly Placement[] }) {
  const batches = useMemo(() => batchPlacements(placements, assets.pieces), [placements, assets.pieces]);
  const materials = useMemo(
    () => batches.map((b) => (b.surface.profile === "water" ? createWaterMaterial() : createSurfaceMaterial({ profile: b.surface.profile, textures, tint: b.surface.tint, colormap: assets.colormap }))),
    [batches, textures, assets.colormap],
  );
  useEffect(() => () => batches.forEach((b) => b.geometry.dispose()), [batches]);
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);
  return (
    <group>
      {batches.map((b, i) => (
        <mesh key={b.key} geometry={b.geometry} material={materials[i]} castShadow receiveShadow />
      ))}
    </group>
  );
}

/** Crates, barrels, produce and flower pots built in code: two draw calls for the lot. */
export function PropMeshes({ textures, specs }: { textures: SurfaceTextures; specs: PropSpecs }) {
  const geometries = useMemo(() => buildPropGeometries(specs), [specs]);
  const woodMaterial = useMemo(() => createSurfaceMaterial({ profile: "wood", textures, vertexColors: true }), [textures]);
  const plainMaterial = useMemo(() => createSurfaceMaterial({ profile: "none", textures, vertexColors: true }), [textures]);
  const stoneMaterial = useMemo(() => createSurfaceMaterial({ profile: "stone", textures, vertexColors: true }), [textures]);
  useEffect(() => () => [geometries.wood, geometries.plain, geometries.stone].forEach((g) => g.dispose()), [geometries]);
  useEffect(() => () => [woodMaterial, plainMaterial, stoneMaterial].forEach((m) => m.dispose()), [woodMaterial, plainMaterial, stoneMaterial]);
  return (
    <group>
      <mesh geometry={geometries.wood} material={woodMaterial} castShadow receiveShadow />
      <mesh geometry={geometries.plain} material={plainMaterial} castShadow receiveShadow />
      {geometries.stone.getAttribute("position") && <mesh geometry={geometries.stone} material={stoneMaterial} castShadow receiveShadow />}
    </group>
  );
}

/** Strings of flags across the market. They breathe in a light breeze unless motion is reduced. */
export function Bunting({ strings, motion }: { strings: readonly BuntingString[]; motion: boolean }) {
  const group = useRef<Group>(null);
  const geometry = useMemo(() => buildBuntingGeometry(strings), [strings]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const t = motion ? clock.elapsedTime : 0;
    g.rotation.z = Math.sin(t * 1.3) * 0.012;
    g.position.y = Math.sin(t * 0.9) * 0.012;
  });
  return (
    <group ref={group}>
      <mesh geometry={geometry} castShadow>
        <meshBasicMaterial vertexColors side={DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A paw-print shop sign swinging on its bracket. */
export function HangingSign({ position, motion, kind = "paw" }: { position: Vec3; motion: boolean; kind?: SignKind }) {
  const swing = useRef<Group>(null);
  const map = useMemo(() => makeSignTexture(kind), [kind]);
  const chains = useMemo(() => buildSignChains(), []);
  useEffect(() => () => map.dispose(), [map]);
  useEffect(() => () => chains.dispose(), [chains]);
  useFrame(({ clock }) => {
    if (swing.current) swing.current.rotation.z = motion ? Math.sin(clock.elapsedTime * 1.1) * 0.05 : 0;
  });
  return (
    <group position={position}>
      {/* The wall bracket reaches out to the left. */}
      <mesh position={[-0.2, 0, 0]} castShadow>
        <boxGeometry args={[0.4, 0.025, 0.025]} />
        <meshStandardMaterial color="#3a2a22" roughness={0.7} />
      </mesh>
      <group ref={swing} position={[-0.3, 0, 0]}>
        <mesh geometry={chains}>
          <meshStandardMaterial vertexColors roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.18, 0]} castShadow>
          <boxGeometry args={SIGN_BOARD_SIZE} />
          <meshStandardMaterial map={map} roughness={0.9} />
        </mesh>
      </group>
    </group>
  );
}

function Poster({ position, seed, rotationZ }: { position: Vec3; seed: number; rotationZ: number }) {
  const map = useMemo(() => makePosterTexture(seed), [seed]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={position} rotation-z={rotationZ}>
      <planeGeometry args={[0.13, 0.17]} />
      <meshStandardMaterial map={map} roughness={1} />
    </mesh>
  );
}

export function Posters({ posters }: { posters: readonly PosterSpec[] }) {
  return (
    <group>
      {posters.map((p) => (
        <Poster key={p.seed} position={p.position} seed={p.seed} rotationZ={p.rotationZ} />
      ))}
    </group>
  );
}
