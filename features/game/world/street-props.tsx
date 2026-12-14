// The solid things in the street: the cobbled ground, the merged model pieces, code-built props, bunting,
// the hanging shop sign and wall notices.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { DoubleSide, type Group } from "three";
import { Chunked } from "./chunked";
import { createGloomGroundTextures } from "../render/gloom-textures";
import { withFlameLights } from "../render/flame-lights";
import { createGroundMaterial, createGroundTextures, createTerrainTexture } from "../render/ground-material";
import { makePosterTexture, makeSignTexture, type SignKind } from "../render/pixel-textures";
import { seeThroughCat } from "../render/see-through";
import { createSurfaceMaterial, type SurfaceTextures } from "../render/surface-material";
import { createWaterMaterial } from "../render/water-material";
import type { GameAssets } from "./game-assets";
import { SIGN_BOARD_SIZE, buildBunting, buildPropGeometries, buildSignChains } from "./props-geometry";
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
  const realistic = terrain.look === "realistic";
  const textures = useMemo(() => (realistic ? createGloomGroundTextures(createGroundTextures()) : createGroundTextures()), [realistic]);
  const index = useMemo(() => createTerrainTexture(grid, terrain.sea), [grid, terrain.sea]);
  // The ground tile repeats `repeat` times across the terrain's width.
  const material = useMemo(() => {
    const m = createGroundMaterial({ textures, terrain: index, grid, tile: terrain.repeat / terrain.size[0], sea: terrain.sea });
    // a castle's flames light the stair and the forecourt: the ground takes their light too (it costs nothing where there are none)
    withFlameLights(m);
    return m;
  }, [textures, index, grid, terrain.repeat, terrain.size, terrain.sea]);
  const geometry = useMemo(() => buildTerrainGeometry(grid), [grid]);
  const wallMaterial = useMemo(() => createSurfaceMaterial({ profile: WALL_PROFILE[terrain.wall], textures: surfaces, tint: WALL_TINT[terrain.wall] }), [surfaces, terrain.wall]);
  // The coping along the top of every wall is a little lighter, like freshly cut stone.
  const capMaterial = useMemo(() => createSurfaceMaterial({ profile: "stone", textures: surfaces, tint: terrain.wall === "rock" ? [0.72, 0.66, 0.58] : [0.84, 0.8, 0.72] }), [surfaces, terrain.wall]);
  useEffect(() => () => textures.dispose(), [textures]);
  useEffect(() => () => index.dispose(), [index]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => [geometry.tops, geometry.risers, geometry.slopes, geometry.caps].forEach((g) => g.dispose()), [geometry]);
  useEffect(() => () => wallMaterial.dispose(), [wallMaterial]);
  useEffect(() => () => capMaterial.dispose(), [capMaterial]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[terrain.center?.[0] ?? 0, 0, terrain.center?.[1] ?? 0]} receiveShadow material={material}>
        <planeGeometry args={terrain.size} />
      </mesh>
      {geometry.topCount > 0 && <Chunked geometry={geometry.tops} material={material} castShadow receiveShadow />}
      {geometry.slopes.getAttribute("position") && <Chunked geometry={geometry.slopes} material={material} receiveShadow />}
      {geometry.riserCount > 0 && <Chunked geometry={geometry.risers} material={wallMaterial} castShadow receiveShadow />}
      {geometry.riserCount > 0 && terrain.wall === "stone" && <Chunked geometry={geometry.caps} material={capMaterial} receiveShadow />}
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
        <Chunked key={b.key} geometry={b.geometry} material={materials[i]} castShadow receiveShadow />
      ))}
    </group>
  );
}

/** How the cut-away round the cat reaches through the leaves (see render/see-through.ts): a tree is far bigger than a frond, so it opens wider. */
const TREE_SEE_THROUGH = { near: 0.9, far: 2.4, amount: 0.92, key: "tree-see-through-1" } as const;

/**
 * Crates, barrels, produce and flower pots built in code: two draw calls for the lot. Trees and bushes are in the plain mesh; when `focus`
 * (the cat's centre, moved every frame) is given, whatever of it stands between the camera and the cat is thinned out round the cat, so
 * the cat never disappears behind a tree. Props that ride with the camera (the framing layer) leave it out, they cannot hide the cat.
 */
export function PropMeshes({ textures, specs, focus }: { textures: SurfaceTextures; specs: PropSpecs; focus?: Vec3 }) {
  const geometries = useMemo(() => buildPropGeometries(specs), [specs]);
  const woodMaterial = useMemo(() => createSurfaceMaterial({ profile: "wood", textures, vertexColors: true }), [textures]);
  const plainMaterial = useMemo(() => {
    const material = createSurfaceMaterial({ profile: "none", textures, vertexColors: true });
    if (focus) seeThroughCat(material, focus, TREE_SEE_THROUGH);
    return material;
  }, [textures, focus]);
  const stoneMaterial = useMemo(() => createSurfaceMaterial({ profile: "stone", textures, vertexColors: true }), [textures]);
  useEffect(() => () => [geometries.wood, geometries.plain, geometries.stone].forEach((g) => g.dispose()), [geometries]);
  useEffect(() => () => [woodMaterial, plainMaterial, stoneMaterial].forEach((m) => m.dispose()), [woodMaterial, plainMaterial, stoneMaterial]);
  return (
    <group>
      <Chunked geometry={geometries.wood} material={woodMaterial} castShadow receiveShadow />
      <Chunked geometry={geometries.plain} material={plainMaterial} castShadow receiveShadow />
      {geometries.stone.getAttribute("position") && <Chunked geometry={geometries.stone} material={stoneMaterial} castShadow receiveShadow />}
    </group>
  );
}

/**
 * Strings of flags across the market, hanging from ropes. They hang perfectly still.
 *
 * They used to sway as one group, but a group turns about its own origin, which is the world's (0, 0, 0): a turn of
 * 0.012 radians moves a string 79 units away by almost a whole unit, so once the village was joined to the beach
 * (it now stands at x 62 to 103) the flags bobbed up and down by about 85 pixels. A sway has to turn about each
 * string's own anchor; until that is worth a draw call per string, they stay put.
 */
export function Bunting({ strings }: { strings: readonly BuntingString[] }) {
  const geometry = useMemo(() => buildBunting(strings), [strings]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow>
      <meshBasicMaterial vertexColors side={DoubleSide} toneMapped={false} />
    </mesh>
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
