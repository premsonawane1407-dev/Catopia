/* eslint-disable react-hooks/immutability -- the renderer's statistics and flags are configured in place by design */

// The 3D canvas: renderer settings that follow the quality tier, the stage scene, the post-processing
// stack (or a plain render at the lowest tier) and the hooks the shell needs: per-frame timing for the
// quality governor, "first frames drawn" so the loading screen can lift, and graphics-context loss.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { HalfFloatType, WebGLRenderTarget } from "three";
import type { InputHub } from "../player/input-hub";
import type { ActionRequest, Interactable, Travel } from "../player/interactions";
import type { WorldFx } from "../world/world-fx";
import type { CatVisual } from "../world/cat-sprite";
import type { PlayerDebug } from "../world/player-rig";
import { setBenchTarget } from "../debug/bench";
import { perfStore } from "../debug/perf-store";
import { TIERS, type TierName } from "../quality/tiers";
import { computePixelGrid } from "../quality/pixel-grid";
import { cameraPose, viewDepth } from "../world/camera-pose";
import { catFocusPoint } from "../world/cat-size";
import type { GameAssets } from "../world/game-assets";
import type { LoadedMap } from "../world/map/load-map";
import { CAT_BODY_CENTER, CAT_FRAME_PX } from "../world/stage-constants";
import { StageScene } from "../world/stage-scene";
import { PlainRender, PostStack } from "./post-stack";
import { DayCycle } from "./day-cycle";
import { presetAtHour, type DayClock, type TimeSetting } from "./day-clock";

export interface Viewport {
  /** CSS pixels. */
  width: number;
  height: number;
  /** Device pixel ratio of the display. */
  dpr: number;
}

export interface GameCanvasProps {
  /** The area to play in: the scene, the collision and the camera preset all come from it. */
  map: LoadedMap;
  assets: GameAssets;
  tier: TierName;
  /** "auto" lets the day pass; anything else holds the street at that moment. */
  time: TimeSetting;
  /** The day's clock, kept by the shell so it keeps its place if the canvas is rebuilt. */
  clock: DayClock;
  /** Ambient movement on (true) or reduced (false). */
  motion: boolean;
  /** A paused game stops animating (and drawing, apart from redraws after a change) to save battery. */
  paused: boolean;
  viewport: Viewport;
  /** Called every frame with its duration in milliseconds. */
  onFrame?: (ms: number) => void;
  /** Called once, after the first few frames have been drawn (shaders compiled, textures uploaded). */
  onFirstFrames?: () => void;
  /** Called when the browser takes the graphics context away. */
  onContextLost?: () => void;
  hub: InputHub;
  /** The interaction the cat is standing at (or null), and the line of text on show (or null). */
  onPrompt: (prompt: Interactable | null) => void;
  onCaption: (text: string | null) => void;
  /** The cat has taken a way out to another map. */
  onTravel?: (travel: Travel) => void;
  /** The cat has asked for an action. */
  onAction?: (request: ActionRequest) => void;
  /** What the world draws that changes too fast for React state (the fishing line, crumbs, a boat ride), and what has been picked up. */
  fx?: WorldFx;
  collected?: readonly string[];
  /** Receives the player's check hooks while the game runs. */
  debugRef?: RefObject<PlayerDebug | null>;
  /** Draw the collision boxes (/play?greybox=1). */
  greybox?: boolean;
  footLock?: number;
}

/** Frames to draw before saying the scene is ready: the first ones include shader compiles and uploads. */
const WARMUP_FRAMES = 4;

/**
 * Starts the compile of every material's program before the first frame draws. Left to itself the renderer builds each program the first time something using it is drawn, and
 * waits for it before going on to the next, so a scene with sixty programs builds them one after another; asked up front it hands them all to the graphics driver at once, which
 * builds them side by side. The post-processed tiers draw the scene into a render target (a different colour output from the canvas's), so the programs are made for one of those.
 * Measured on the dev server at Full (2026-12-05, interleaved): loading the joined world took 31 to 33 s without it and 25 s with it, and the first frame after the cat arrived at
 * the castle's forecourt (inside the hall) stalled 2.5 s (1.6 s) without it and 0.2 s (0.7 s) with it, because the castle's programs are no longer first built mid-walk.
 */
function PreLink({ post }: { post: boolean }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const previous = gl.getRenderTarget();
    const target = post ? new WebGLRenderTarget(4, 4, { type: HalfFloatType }) : null;
    try {
      gl.setRenderTarget(target);
      gl.compile(scene, camera);
    } catch (error) {
      console.warn("The shaders could not be compiled ahead of the first frame; they will compile as they are drawn.", error);
    } finally {
      gl.setRenderTarget(previous);
      target?.dispose();
    }
  }, [gl, scene, camera, post]);
  return null;
}

/** How far the cat is from the camera along the viewing direction; this is what sets its size per pixel. */
function catDepth(map: LoadedMap): number {
  // The camera keeps the cat where the preset puts it (the approved framing), wherever in the map the cat starts.
  const { camera } = map;
  return viewDepth(CAT_BODY_CENTER, cameraPose(camera.target, camera.pitch, camera.distance));
}

/** Reports each frame's duration, counts frames and collects renderer statistics for the stats overlay. */
function FrameReporter({ tierName, onFrame, onFirstFrames }: { tierName: TierName; onFrame?: (ms: number) => void; onFirstFrames?: () => void }) {
  const gl = useThree((s) => s.gl);
  const advance = useThree((s) => s.advance);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const callbacks = useRef({ onFrame, onFirstFrames });
  const frames = useRef(0);
  useEffect(() => {
    callbacks.current = { onFrame, onFirstFrames };
  });

  // Lets verification draw frames on demand and time them (see debug/bench.ts), and look at the live scene (a check can hide a part of it to see what it costs).
  useEffect(() => {
    setBenchTarget({ gl, advance });
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __catopiaScene: { scene, gl, camera } });
    return () => {
      setBenchTarget(null);
      if (process.env.NODE_ENV !== "production") Object.assign(window, { __catopiaScene: undefined });
    };
  }, [gl, advance, scene, camera]);

  // Draw calls are summed over every pass of a frame (scene, shadow, post effects), not just the last one.
  useFrame(() => {
    gl.info.autoReset = false;
    gl.info.reset();
  }, -1000);

  useFrame((_, delta) => {
    const ms = delta * 1000;
    frames.current += 1;
    perfStore.pushFrame(ms);
    perfStore.setTier(tierName);
    if (frames.current % 15 === 0) {
      const { render, memory, programs } = gl.info;
      perfStore.setRenderer({
        drawCalls: render.calls,
        triangles: render.triangles,
        geometries: memory.geometries,
        textures: memory.textures,
        programs: programs?.length ?? 0,
        buffer: `${gl.domElement.width}x${gl.domElement.height}`,
      });
    }
    // The first frames include shader compilation and texture uploads: keep them out of the timing.
    if (frames.current > WARMUP_FRAMES) callbacks.current.onFrame?.(ms);
    if (frames.current === WARMUP_FRAMES) callbacks.current.onFirstFrames?.();
  }, 1000);
  return null;
}

export function GameCanvas({ map, assets, tier, time, clock, motion, paused, viewport, onFrame, onFirstFrames, onContextLost, hub, onPrompt, onCaption, onTravel, onAction, fx, collected, debugRef, greybox = false, footLock = 0 }: GameCanvasProps) {
  const spec = TIERS[tier];
  // One live look for the life of the canvas; the day cycle rewrites the look every frame.
  const preset = useMemo(() => presetAtHour(clock.hour), [clock]);
  const handlers = useRef({ onContextLost });
  useEffect(() => {
    handlers.current = { onContextLost };
  });

  // The cat's frame covers about CAT_SCREEN_FRACTION of the window height, in whole drawing-buffer pixels per
  // sprite pixel (at the full-quality density, which is capped at 2), so its pixels stay even. The sprite quad
  // is sized to match, and the blur's sharp band follows the cat's body at whatever size that turns out to be.
  const grid = useMemo(
    () =>
      computePixelGrid({
        cssWidth: viewport.width,
        cssHeight: viewport.height,
        dpr: Math.min(viewport.dpr, 2),
        spriteScreenFraction: map.camera.catScreen,
        fovDeg: map.camera.fov,
        depth: catDepth(map),
        spritePx: CAT_FRAME_PX,
      }),
    [viewport.width, viewport.height, viewport.dpr, map],
  );
  // The blur's sharp point and the sprite's frame are shared objects the player rig updates every frame.
  const focus = useMemo(() => [...catFocusPoint(grid.spriteWorldWidth)] as [number, number, number], [grid.spriteWorldWidth]);
  const visual = useRef<CatVisual>({ x: map.spawn.x, z: map.spawn.z, frame: 0, lift: 0, shadowY: 0, bubble: null });
  const deviceUnit = grid.unitsPerGamePx / grid.scale;

  return (
    <Canvas
      // A paused game stops animating, but still redraws when something changes (turning the phone, a new
      // quality setting) so the picture behind the pause card is never blank.
      frameloop={paused ? "demand" : "always"}
      dpr={Math.min(viewport.dpr, 2) * spec.renderScale}
      // "percentage" is the filtered shadow map; three.js removed the old "soft" type and warns if it is asked for.
      shadows={spec.shadows ? "percentage" : false}
      flat
      camera={{ fov: map.camera.fov, near: 0.1, far: 120, position: [0, 9, 12] }}
      gl={{ antialias: false, alpha: false, stencil: false, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        perfStore.contextCreated();
        const canvas = gl.domElement;
        canvas.addEventListener("webglcontextlost", (event) => {
          // Tearing the canvas down on purpose also "loses" its context; only a loss while it is on screen matters.
          if (!canvas.isConnected) {
            perfStore.contextReleased();
            return;
          }
          event.preventDefault();
          perfStore.contextLost();
          handlers.current.onContextLost?.();
        });
      }}
    >
      <DayCycle clock={clock} look={preset} setting={time} mood={map.mood} />
      <StageScene map={map} assets={assets} preset={preset} tier={spec} motion={motion} unitsPerPx={grid.unitsPerGamePx} deviceUnit={deviceUnit} deviceHeight={grid.deviceHeight} hub={hub} visual={visual} focus={focus} onPrompt={onPrompt} onCaption={onCaption} onTravel={onTravel} onAction={onAction} fx={fx} collected={collected} debugRef={debugRef} greybox={greybox} footLock={footLock} fireflySize={5} />
      {spec.post ? <PostStack tier={spec} preset={preset} focus={focus} /> : <PlainRender />}
      <PreLink post={spec.post} />
      <FrameReporter tierName={tier} onFrame={onFrame} onFirstFrames={onFirstFrames} />
    </Canvas>
  );
}
