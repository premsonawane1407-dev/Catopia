"use client";
/* eslint-disable react-hooks/immutability -- three.js objects are mutated by design (refs, useFrame); this is a developer lab */

// The encounter lab (dev only): the fighters on a dark floor with the game's kind of light and bloom, a clip picker, a scrubber and camera presets, and
// a small `window.__encLab` so a script can pose them and take pictures. Nothing in the real app imports this folder.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import { PCFShadowMap, Vector3, type Group } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { createKnight, type Knight } from "@/features/game/encounter/characters/knight";
import { buildKnightClips } from "@/features/game/encounter/characters/knight-clips";
import { buildKnightMoves } from "@/features/game/encounter/combat/knight-moves";
import type { Source } from "@/features/game/encounter/characters/clip";

interface LabState {
  clip: string | null;
  paused: boolean;
  speed: number;
  /** Set to cut to a clip at this time (seconds), after `warm` seconds of playing up to it so the cloth has settled into the motion. */
  seek: number | null;
  warm: number;
  sword: boolean;
  yaw: number;
}

const state: LabState = { clip: null, paused: false, speed: 1, seek: null, warm: 0, sword: true, yaw: 0 };

/** How fast each looping clip would carry the fighter, so the cloak streams the way it would in the game (units a second, along the way he faces). */
const VELOCITY: Record<string, number> = { run: 6.5, walk: 2.2 };
const BREEZE: [number, number, number] = [0.5, 0, 0.3];

interface LabApi {
  clips: () => string[];
  play: (name: string | null, time?: number, warm?: number) => void;
  pause: (on: boolean) => void;
  speed: (s: number) => void;
  view: (azimuthDeg: number, elevationDeg: number, distance: number, targetY?: number) => void;
  yaw: (deg: number) => void;
  sword: (on: boolean) => void;
  stats: () => unknown;
  /** A point on a joint (in its own frame) in the fighter's frame, for checking arcs and reach. */
  probe: (joint: string, x?: number, y?: number, z?: number) => [number, number, number];
}

declare global {
  interface Window {
    __encLab?: LabApi;
  }
}

function LabScene({ onClips }: { onClips: (names: string[]) => void }) {
  const knight = useMemo<Knight>(() => createKnight(), []);
  const clips = useMemo<Record<string, Source>>(() => ({ ...buildKnightClips(knight.rig), ...buildKnightMoves().clips }), [knight]);
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  const holder = useRef<Group>(null);
  const current = useRef<string | null>(null);

  useEffect(() => {
    onClips(Object.keys(clips));
    state.clip = "idle";
    return () => knight.dispose();
  }, [knight, clips, onClips]);

  useEffect(() => {
    const api: LabApi = {
      clips: () => Object.keys(clips),
      play: (name, time, warm) => {
        state.clip = name;
        state.seek = time ?? 0;
        state.warm = warm ?? 0;
      },
      pause: (on) => (state.paused = on),
      speed: (s) => (state.speed = s),
      yaw: (deg) => (state.yaw = (deg * Math.PI) / 180),
      sword: (on) => (state.sword = on),
      view: (az, el, distance, targetY = 0.95) => {
        const a = (az * Math.PI) / 180;
        const e = (el * Math.PI) / 180;
        camera.position.set(Math.sin(a) * Math.cos(e) * distance, targetY + Math.sin(e) * distance, Math.cos(a) * Math.cos(e) * distance);
        controls.current?.target.set(0, targetY, 0);
        controls.current?.update();
      },
      stats: () => ({ ...knight.stats, clips: Object.keys(clips).length }),
      probe: (joint, x = 0, y = 0, z = 0) => {
        const v = knight.rig.pointInRoot(joint, [x, y, z], new Vector3());
        return [v.x, v.y, v.z];
      },
    };
    window.__encLab = api;
    api.view(28, 10, 4.6);
    return () => {
      delete window.__encLab;
    };
  }, [camera, clips, knight]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const place = () => {
      if (holder.current) {
        holder.current.rotation.y = state.yaw;
        holder.current.updateMatrixWorld(true);
      }
    };
    const velocity = (): [number, number, number] => {
      const v = (state.clip && VELOCITY[state.clip]) || 0;
      return [Math.sin(state.yaw) * v, 0, Math.cos(state.yaw) * v];
    };
    place();
    const cut = state.seek !== null;
    if (state.clip !== current.current || cut) {
      current.current = state.clip;
      // A scrub (a time was given) cuts straight to the clip at that time, warming the cloth up on the way; picking a clip from the buttons fades.
      if (cut) knight.blender.clear();
      const source = state.clip ? clips[state.clip] : undefined;
      if (source) {
        const warm = cut ? (source.loop ? state.warm : Math.min(state.warm, state.seek ?? 0)) : 0;
        const wrap = (t: number) => (source.loop ? ((t % source.duration) + source.duration) % source.duration : Math.max(0, t));
        knight.blender.base(source, { fade: cut ? 0 : 0.15, time: wrap((state.seek ?? 0) - warm) });
        if (cut) {
          knight.blender.timeScale = 1;
          knight.blender.update(0);
          knight.pose();
          knight.resetCloth();
          for (let i = 0; i < Math.round(warm * 60); i++) {
            knight.blender.update(1 / 60);
            knight.pose();
            knight.updateCloth(1 / 60, velocity(), BREEZE);
          }
        }
      }
      state.seek = null;
      state.warm = 0;
    }
    knight.blender.timeScale = state.paused ? 0 : state.speed;
    knight.blender.update(dt);
    knight.pose();
    knight.updateCloth(state.paused ? 0 : dt * state.speed, velocity(), BREEZE);
    knight.sword.group.visible = state.sword;
  });

  return (
    <>
      <color attach="background" args={["#07070f"]} />
      <fog attach="fog" args={["#07070f", 9, 22]} />
      <ambientLight color="#8088a8" intensity={0.4} />
      <hemisphereLight args={["#a0a8d0", "#14101c", 0.35]} />
      <directionalLight color="#f2f0ff" intensity={3.0} position={[2.5, 4.2, 3.2]} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3} shadow-bias={-0.0004} />
      <directionalLight color="#ff3a66" intensity={0.9} position={[-3.2, 2.4, -3]} />
      <directionalLight color="#6fd8ff" intensity={0.9} position={[3.4, 1.6, -1.2]} />
      <group ref={holder}>
        <primitive object={knight.group} />
      </group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[7, 72]} />
        <meshStandardMaterial color="#0b0b14" roughness={0.9} metalness={0.05} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.002}>
        <ringGeometry args={[1.18, 1.2, 96]} />
        <meshBasicMaterial color="#3a4a9a" toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.002}>
        <ringGeometry args={[2.38, 2.4, 96]} />
        <meshBasicMaterial color="#2a3270" toneMapped={false} />
      </mesh>
      <OrbitControls ref={controls} target={[0, 0.95, 0]} enablePan={false} minDistance={1.2} maxDistance={12} />
      <EffectComposer multisampling={4}>
        <Bloom intensity={0.9} luminanceThreshold={0.9} luminanceSmoothing={0.2} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>
    </>
  );
}

export default function EncounterLab() {
  const [clips, setClips] = useState<string[]>([]);
  const [clip, setClip] = useState<string | null>("idle");
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [sword, setSword] = useState(true);

  useEffect(() => {
    state.clip = clip;
    state.paused = paused;
    state.speed = speed;
    state.sword = sword;
  }, [clip, paused, speed, sword]);

  const view = (az: number, el: number, d: number) => window.__encLab?.view(az, el, d);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#07070f", color: "#d8dcff", fontFamily: "system-ui, sans-serif", fontSize: 13 }}>
      <Canvas shadows={{ type: PCFShadowMap }} dpr={[1, 2]} camera={{ fov: 32, near: 0.05, far: 60, position: [2, 1.6, 4] }} gl={{ antialias: true, powerPreference: "high-performance" }}>
        <LabScene onClips={setClips} />
      </Canvas>
      <div style={{ position: "absolute", top: 10, left: 10, display: "flex", flexDirection: "column", gap: 6, maxWidth: 260 }}>
        <strong>The Forgotten Knight</strong>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {clips.map((c) => (
            <button key={c} onClick={() => setClip(c)} style={{ padding: "2px 8px", background: c === clip ? "#3a4a9a" : "#1b1c2e", color: "inherit", border: "1px solid #3a3f66", borderRadius: 4 }}>
              {c}
            </button>
          ))}
        </div>
        <label>
          speed {speed.toFixed(2)}
          <input type="range" min={0.05} max={2} step={0.05} value={speed} onChange={(e) => setSpeed(+e.target.value)} style={{ width: "100%" }} />
        </label>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          <button onClick={() => setPaused((p) => !p)}>{paused ? "play" : "pause"}</button>
          <button onClick={() => setSword((s) => !s)}>{sword ? "hide sword" : "show sword"}</button>
          <button onClick={() => view(0, 8, 4.6)}>front</button>
          <button onClick={() => view(35, 12, 4.6)}>3/4</button>
          <button onClick={() => view(90, 8, 4.6)}>side</button>
          <button onClick={() => view(180, 8, 4.6)}>back</button>
          <button onClick={() => view(0, 70, 5)}>top</button>
        </div>
      </div>
    </div>
  );
}
