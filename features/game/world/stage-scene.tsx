// The whole street, assembled: ground, merged buildings and props, lit windows, lamp halos, the cat,
// drifting particles, lights and camera. Everything that depends on the time of day or the quality tier
// arrives as a prop, so the shell can change either while the game runs.
import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import { heightAt } from "./map/terrain";
import type { Group } from "three";
import { useFrame } from "@react-three/fiber";
import { Lighting } from "../render/lighting";
import { waterUniforms } from "../render/water-material";
import { createSurfaceTextures } from "../render/surface-material";
import { TIERS, TIER_ORDER, type TierSpec } from "../quality/tiers";
import type { TimePreset } from "../render/time-presets";
import type { InputHub } from "../player/input-hub";
import type { ActionRequest, Interactable, Travel } from "../player/interactions";
import { createWorldFx, type WorldFx } from "./world-fx";
import { CatSprite, type CatVisual } from "./cat-sprite";
import { GreyboxOverlay } from "./greybox-overlay";
import { PlayerRig, type PlayerDebug } from "./player-rig";
import type { GameAssets } from "./game-assets";
import { GlowBatch } from "./glow-batch";
import { Particles } from "./particles";
import { SPRITE_LEAN, type Vec3 } from "./stage-constants";
import type { LoadedMap } from "./map/load-map";
import { Bunting, Ground, HangingSign, PropMeshes, Posters, StaticStreet } from "./street-props";
import { WindowLights } from "./window-lights";
import { createGloomSurfaceTextures } from "../render/gloom-textures";
import { KingdomMeshes } from "./kingdom/kingdom-meshes";
import { Boats, CoastMeshes, Creatures, LighthouseBeams, NpcCats } from "./coast-meshes";
import { thinCreatures, thinTrees } from "../quality/scene-detail";
import { BoatWake } from "./boat-wake";
import { FishingGear } from "./fishing-gear";
import { Collectibles } from "./play-meshes";

/** The warm yellow of a firefly: the blue hour's window colour, whatever the hour. */
const FIREFLY_COLOR = "#ffc46e";
/** The drifting lights over the castle are pale blue-violet motes, not warm fireflies. */
const MOTE_COLOR = "#a9b8ff";

export interface StageSceneProps {
  /** The area to build and play in; everything in the scene comes from it. */
  map: LoadedMap;
  assets: GameAssets;
  preset: TimePreset;
  tier: TierSpec;
  /** Gentle ambient movement (flicker, sway, drifting particles, the cat's idle loop). */
  motion: boolean;
  /** World size of one sprite pixel and of one screen pixel at the cat's depth, from the pixel grid. */
  unitsPerPx: number;
  deviceUnit: number;
  /** The drawing buffer's height in pixels at the sprite grid's density (the third-person camera's distance follows from it). */
  deviceHeight: number;
  hub: InputHub;
  visual: RefObject<CatVisual>;
  /** Mutated every frame to where the blur should stay sharp. */
  focus: Vec3;
  onPrompt: (prompt: Interactable | null) => void;
  onCaption: (text: string | null) => void;
  onTravel?: (travel: Travel) => void;
  onAction?: (request: ActionRequest) => void;
  fx?: WorldFx;
  collected?: readonly string[];
  debugRef?: RefObject<PlayerDebug | null>;
  /** Draw the collision boxes and interaction circles. */
  greybox: boolean;
  /** How much of the step cycle's leftover is taken out of the cat's picture (0 to 1). */
  footLock: number;
  /** Rough on-screen size of a firefly in CSS pixels. */
  fireflySize: number;
}

export function StageScene({ map, assets, preset, tier, motion, unitsPerPx, deviceUnit, deviceHeight, hub, visual, focus, onPrompt, onCaption, onTravel, onAction, fx: given, collected, debugRef, greybox, footLock, fireflySize }: StageSceneProps) {
  const groundAt = useCallback((x: number, z: number) => heightAt(map.terrainGrid, x, z), [map]);
  // The shell shares its effects with the scene; without a shell (a lab, a test) the scene has its own.
  const fx = useMemo(() => given ?? createWorldFx(), [given]);
  // The cheaper tiers draw less of the far woodland and smaller flocks (what the cat can reach is never thinned).
  const tierName = TIER_ORDER.find((n) => TIERS[n] === tier) ?? "full";
  const worldProps = useMemo(() => ({ ...map.worldProps, trees: thinTrees(map.worldProps.trees, map.walkBounds, tierName) }), [map, tierName]);
  const creatures = useMemo(() => thinCreatures(map.coast.creatures, tier), [map, tier]);
  // The Forgotten Kingdom has its own smoother, more realistic textures; every other place uses the village's pixel textures.
  const realistic = map.terrain.look === "realistic";
  const textures = useMemo(() => (realistic ? createGloomSurfaceTextures() : createSurfaceTextures()), [realistic]);
  const framing = useRef<Group>(null);
  useEffect(() => () => textures.dispose(), [textures]);
  // Every water surface ripples from this one clock (it stands still with reduced motion).
  useFrame(({ clock }) => {
    waterUniforms.uWaterTime.value = motion ? clock.elapsedTime : 0;
  });

  return (
    <>
      <Lighting preset={preset} tier={tier} lamps={map.lamps} motion={motion} shadowExtent={Math.max(11, map.camera.distance * 0.6)} follow={focus} />
      <Ground terrain={map.terrain} grid={map.terrainGrid} surfaces={textures} />
      <StaticStreet assets={assets} textures={textures} placements={map.worldPlacements} />
      <PropMeshes textures={textures} specs={worldProps} focus={focus} />
      <CoastMeshes textures={textures} coast={map.coast} />
      <KingdomMeshes textures={textures} kingdom={map.kingdom} focus={focus} preset={preset} tier={tier} motion={motion} groundAt={groundAt} fx={fx} />
      <Boats boats={map.coast.boats} textures={textures} fx={fx} />
      <Creatures creatures={creatures} fx={fx} />
      <Collectibles collectibles={map.coast.collectibles} collected={collected ?? []} textures={textures} />
      <FishingGear fx={fx} />
      <BoatWake fx={fx} />
      <NpcCats npcs={map.coast.npcs} unitsPerPx={unitsPerPx} lean={SPRITE_LEAN} pitchDeg={map.camera.pitch} look={preset} castShadow={tier.shadows} />
      <LighthouseBeams lighthouses={map.coast.lighthouses} preset={preset} motion={motion} />
      <WindowLights windows={map.windows} preset={preset} motion={motion} />
      <GlowBatch glows={map.worldGlows} preset={preset} motion={motion} />
      {/* The big objects framing the bottom corners ride along with the camera, so they never end up in front of the cat. */}
      <group ref={framing}>
        <StaticStreet assets={assets} textures={textures} placements={map.framingPlacements} />
        <PropMeshes textures={textures} specs={map.framingProps} />
        <GlowBatch glows={map.framingGlows} preset={preset} motion={motion} />
      </group>
      <Bunting strings={map.bunting} />
      {map.sign && <HangingSign position={map.sign} motion={motion} />}
      {map.signs.map((s, i) => (
        <HangingSign key={i} position={s.position} kind={s.kind} motion={motion} />
      ))}
      <Posters posters={map.posters} />
      <Particles scale={tier.particleScale} fireflySize={fireflySize} fireflyColor={map.mood === "moonlit" ? MOTE_COLOR : FIREFLY_COLOR} look={preset} motion={motion} />
      <CatSprite visual={visual} textures={assets.cat} unitsPerPx={unitsPerPx} lean={SPRITE_LEAN} pitchDeg={map.camera.pitch} look={preset} castShadow={tier.shadows} />
      <PlayerRig map={map} fx={fx} hub={hub} visual={visual} unitsPerPx={unitsPerPx} deviceUnit={deviceUnit} deviceHeight={deviceHeight} focus={focus} framing={framing} motion={motion} footLock={footLock} onPrompt={onPrompt} onCaption={onCaption} onTravel={onTravel} onAction={onAction} debugRef={debugRef} />
      {greybox && <GreyboxOverlay map={map} />}
    </>
  );
}
