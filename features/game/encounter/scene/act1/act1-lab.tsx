"use client";

// Act I: Rebirth, playable end to end in the lab: the throne hall, the awakening, the kitten's change, the cat's death and rebirth as the Knight, the world's collapse into
// the void, the real boss fight, the Sovereign's end, the castle's return and the empty throne. The story is the director (features/game/encounter/story); this file draws
// what it says: the hall, the void, the little characters, the camera and the overlays, and it hosts the combat arena (the same Knight and Sovereign, the same simulation) as
// the scene for the fight. Dev only (the route 404s in production); nothing in the real game imports it.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { CombatArena } from "@/features/game/encounter/combat/arena";
import { EncounterController } from "@/features/game/encounter/controller";
import { createEncounterLive } from "@/features/game/encounter/live";
import { ENCOUNTER_STATES, stateIndex, type EncounterState } from "@/features/game/encounter/states";
import { StoryDirector } from "@/features/game/encounter/story/director";
import { daisHeight, HALL } from "@/features/game/encounter/story/layout";
import { shotFor } from "@/features/game/encounter/story/shots";
import { createStoryState } from "@/features/game/encounter/story/state";
import { ArenaScene, FREE_CONTROL, type ArenaControl, type ArenaStory } from "../arena/arena-lab";
import { Fx } from "../arena/fx";
import { applyDissolve, createDissolveUniforms } from "./dissolve";
import { createHall } from "./hall-set";
import { createOverlay } from "./overlay";
import { PetBillboard } from "./pet-billboard";
import { createVoid } from "./void-set";

const CAM_YAW = Math.PI / 2;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
/** States whose first shot is blended in from wherever the camera was, rather than cut to. */
const BLEND_FROM_CAMERA: Partial<Record<EncounterState, number>> = { THRONE_INTERACTION: 0.9, BOSS_DEFEAT: 1.4, VOID_COLLAPSE: 1.4, CASTLE_RETURN: 0.8 };

declare global {
  interface Window {
    __act1?: {
      state: () => unknown;
      interact: () => void;
      jump: (s: EncounterState) => void;
      speed: (k: number) => void;
      reset: () => void;
      walk: (z: number) => void;
    };
  }
}

function useRuntime() {
  return useMemo(() => {
    const controller = new EncounterController();
    const live = createEncounterLive();
    const story = createStoryState();
    const director = new StoryDirector(controller, live, story);
    return { controller, live, story, director, dissolve: createDissolveUniforms(), hosted: false };
  }, []);
}

/** Everything the scene's frame needs, gathered so the per-frame logic can live outside the component (it moves a lot of objects that React should not be asked to track). */
interface Env {
  onComplete: { current: (() => void) | undefined };
  completed: { current: boolean };
  rt: ReturnType<typeof useRuntime>;
  camera: PerspectiveCamera;
  hall: ReturnType<typeof createHall>;
  voidSet: ReturnType<typeof createVoid>;
  cat: PetBillboard;
  kitten: PetBillboard;
  fx: Fx;
  overlay: { current: ReturnType<typeof createOverlay> | null };
  clock: { current: number };
  speedScale: { current: number };
  keys: { current: Set<string> };
  me: { current: { catZ: number; catWalking: boolean; catFacing: number; kitSince: number; kitPose: string; knightZ: number; knightMoving: boolean; finishedAt: number } };
  cam: { current: { pos: Vector3; target: Vector3; fov: number; state: EncounterState; from: { pos: Vector3; target: Vector3; fov: number }; blendFor: number; anchor: { x: number; z: number } } };
  prevState: { current: EncounterState };
  tmp: Vector3;
}

function stepAct1(env: Env, rawDt: number): void {
  const { rt, camera, hall, voidSet, cat, kitten, fx, overlay, clock, speedScale, keys, me, cam, prevState, tmp, onComplete, completed } = env;
  const { controller, live, story, director } = rt;

    const dt = Math.min(rawDt, 0.1) * speedScale.current;
    clock.current += dt;
    const m = me.current;
    const state = controller.state;

    // ---- the player's cat walks the hall before the throne is used
    if (!controller.started && !controller.finished) {
      const left = keys.current.has("KeyA") || keys.current.has("ArrowLeft");
      const right = keys.current.has("KeyD") || keys.current.has("ArrowRight");
      const dz = (right ? 1 : 0) - (left ? 1 : 0);
      m.catWalking = dz !== 0;
      if (dz !== 0) {
        m.catFacing = dz > 0 ? 0 : Math.PI;
        m.catZ = MathUtils.clamp(m.catZ + dz * 2.6 * dt, HALL.zMin + 1.5, HALL.start[2] + 12);
      }
      director.nearThrone = m.catZ >= HALL.useFrom && m.catZ <= HALL.useTo;
    } else if (story.player.walkTo) {
      const goal = story.player.walkTo[1];
      const d = goal - m.catZ;
      m.catWalking = Math.abs(d) > 0.05;
      if (m.catWalking) {
        m.catFacing = d > 0 ? 0 : Math.PI;
        m.catZ += Math.sign(d) * Math.min(Math.abs(d), 2.2 * dt);
      }
    } else m.catWalking = false;
    // the Knight walks to the foot of the dais when the castle returns
    if (state === "CASTLE_RETURN" && story.knight.walkTo) {
      const d = story.knight.walkTo[1] - m.knightZ;
      m.knightMoving = Math.abs(d) > 0.05;
      if (m.knightMoving) m.knightZ += Math.sign(d) * Math.min(Math.abs(d), 1.9 * dt);
    } else m.knightMoving = false;

    // ---- the story's clock
    // (from black, over the first second; the director does not touch the fade again until the death)
    if (rt.hosted && clock.current < 1) live.screen.fade = 1 - clock.current / 1;
    director.update(dt);
    // the title is dismissed and the act is over: the banner stays a few seconds
    if (controller.finished && m.finishedAt < 0) m.finishedAt = clock.current;
    if (!controller.finished) m.finishedAt = -1;
    if (m.finishedAt >= 0 && clock.current - m.finishedAt > 5) story.ui.banner = null;
    // in the game the act hands control back a little after the banner has been read
    if (m.finishedAt >= 0 && clock.current - m.finishedAt > 4 && !completed.current) {
      completed.current = true;
      onComplete.current?.();
    }

    // ---- the cues the director raised: effects (the sound is a later stage)
    for (const cue of story.cues.splice(0)) {
      if (cue === "boom") fx.burst(0, 1.6, HALL.fightBoss[2], "magic");
      else if (cue === "death") fx.burst(0, 0.9, HALL.fightKnight[2], "hurt");
      else if (cue === "revive") fx.ring(0, HALL.fightKnight[2], "light", 2.4);
      else if (cue === "transform") {
        fx.burst(0, 1.2, HALL.fightKnight[2], "heavy");
        fx.ring(0, HALL.fightKnight[2], "light", 5);
      } else if (cue === "disintegrate") fx.burst(0, 1.6, HALL.fightBoss[2], "magic");
      else if (cue === "sit") fx.ring(0, 8.8, "light", 1.4);
    }
    fx.update(dt);

    // ---- the world, answering the live bus
    hall.group.visible = live.worldVisible;
    hall.update(live, clock.current, dt);
    applyDissolve(rt.dissolve, live.dissolve);
    voidSet.update(live.voidMix, clock.current, dt, camera);

    // ---- the little characters
    const kitDone = story.kitten.pose === "walk";
    if (story.kitten.pose !== m.kitPose) {
      m.kitPose = story.kitten.pose;
      m.kitSince = clock.current;
    }
    const kz = MathUtils.lerp(9.0, 5.0, story.kitten.along);
    const kitY = kitDone ? daisHeight(kz) : HALL.throne[1] + 0.5;
    kitten.update(
      { kind: "kitten", pose: story.kitten.pose, t: story.kitten.pose === "sleep" ? clock.current * 0.5 : clock.current - m.kitSince, glow: story.kitten.glow },
      0,
      kitY,
      kitDone ? kz : 9.0,
      Math.PI,
      CAM_YAW,
      story.kitten.visible && live.worldVisible,
    );
    const mode = story.player.mode;
    const catPose = mode === "struck" ? "struck" : mode === "fallen" || mode === "revive" ? "fallen" : m.catWalking ? "walk" : "stand";
    cat.update(
      { kind: "cat", pose: catPose, t: mode === "struck" || mode === "fallen" || mode === "revive" ? story.player.t : clock.current, rim: mode === "revive" ? clamp01(story.player.t / 2.5) : 0 },
      0,
      0,
      m.catZ,
      m.catFacing,
      CAM_YAW,
      story.player.visible && live.worldVisible,
    );

    // ---- the camera: a story shot, or the explore camera, or (in the fight) the arena's own
    const c = cam.current;
    const fight = state === "BOSS_COMBAT";
    if (prevState.current !== state) {
      const blend = BLEND_FROM_CAMERA[state];
      if (blend) {
        c.from.pos.copy(camera.position);
        camera.getWorldDirection(tmp);
        c.from.target.copy(camera.position).addScaledVector(tmp, 10);
        c.from.fov = camera.fov;
        c.blendFor = blend;
      } else c.blendFor = 0;
      prevState.current = state;
    }
    if (fight) {
      if (camera.fov !== 42) {
        camera.fov = 42;
        camera.updateProjectionMatrix();
      }
    } else {
      const shot = controller.started && !controller.finished ? shotFor(state, controller.stateTime, story.knight.climb * 0.5 + story.knight.sit * 0.5) : null;
      let pos: Vector3;
      let target: Vector3;
      let fov: number;
      if (shot) {
        const a = state === "BOSS_DEFEAT" ? c.anchor : { x: 0, z: 0 };
        pos = tmp.set(shot.position[0] + a.x, shot.position[1], shot.position[2] + a.z).clone();
        target = new Vector3(shot.target[0] + a.x, shot.target[1], shot.target[2] + a.z);
        fov = shot.fov;
        const w = c.blendFor > 0 ? smooth(clamp01(controller.stateTime / c.blendFor)) : 1;
        if (w < 1) {
          pos.lerpVectors(c.from.pos, pos, w);
          target.lerpVectors(c.from.target, target, w);
          fov = MathUtils.lerp(c.from.fov, fov, w);
        }
      } else {
        // exploring: a side-on camera that follows the cat down the hall
        const ez = m.catZ;
        pos = new Vector3(-9.5, 2.1, ez + 1.2);
        target = new Vector3(0, 1.1, ez + 1.8);
        fov = 40;
        const blend = 1 - Math.exp(-5 * dt);
        pos.lerpVectors(c.pos, pos, blend);
        target.lerpVectors(c.target, target, blend);
        fov = MathUtils.lerp(c.fov, fov, blend);
      }
      c.pos.copy(pos);
      c.target.copy(target);
      c.fov = fov;
      const shake = live.trauma * live.trauma * 0.2;
      const t = clock.current;
      camera.position.set(pos.x + Math.sin(t * 61) * shake, pos.y + Math.cos(t * 53) * shake, pos.z + Math.sin(t * 47) * shake);
      camera.lookAt(target);
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }

    // ---- the overlay
    // (the state readout is for the lab; a player is not shown it)
    overlay.current?.update(live, story, rt.hosted ? "" : `${state}  ${controller.stateTime.toFixed(1)}s${controller.jumped ? "  (jumped)" : ""}`);
  }

/** How the act is hosted: in the lab it stands alone; in the game it starts at the throne, says when it is finished and can be left. */
export interface Act1Props {
  /** Start the moment it appears (the player has just used the throne): the cat is already near it and the act begins. */
  autoBegin?: boolean;
  /** Called once, a few seconds after the last scene, when the act has been played to its end. */
  onComplete?: () => void;
  /** Called when the player leaves part-way (Escape). */
  onExit?: () => void;
}

/** Writes a value into a ref (kept out of the component so the callbacks it holds can change without the scene being rebuilt). */
function syncRef<T>(ref: { current: T }, value: T): void {
  ref.current = value;
}

function markHosted(rt: ReturnType<typeof useRuntime>, hosted: boolean): void {
  rt.hosted = hosted;
}

/** The throne has just been used: the cat is already close to it, and the act begins at once, from black. */
function beginHostedAct(rt: ReturnType<typeof useRuntime>, me: Env["me"]["current"], cam: Env["cam"]["current"]): void {
  me.catZ = HALL.fightKnight[2] - 1.1;
  cam.pos.set(-9.5, 2.1, me.catZ + 1.2);
  cam.target.set(0, 1.1, me.catZ + 1.8);
  rt.live.screen.fade = 1;
  rt.director.nearThrone = true;
  rt.director.interact();
}

function Act1Scene({ autoBegin, onComplete, onExit }: Act1Props) {
  const rt = useRuntime();
  const { controller, live, story, director } = rt;
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const hall = useMemo(() => createHall(rt.dissolve), [rt.dissolve]);
  const voidSet = useMemo(() => createVoid(), []);
  const cat = useMemo(() => new PetBillboard(2.4), []);
  const kitten = useMemo(() => new PetBillboard(2.6), []);
  const fx = useMemo(() => new Fx(), []);
  const overlay = useRef<ReturnType<typeof createOverlay> | null>(null);
  const clock = useRef(0);
  const speedScale = useRef(1);
  const keys = useRef(new Set<string>());
  // where each thing is, as the scene walks it
  const me = useRef<{ catZ: number; catWalking: boolean; catFacing: number; kitSince: number; kitPose: string; knightZ: number; knightMoving: boolean; finishedAt: number }>({ catZ: HALL.start[2], catWalking: false, catFacing: 0, kitSince: 0, kitPose: "sleep", knightZ: HALL.fightKnight[2], knightMoving: false, finishedAt: -1 });
  const cam = useRef({ pos: new Vector3(-9.5, 2.1, HALL.start[2] + 1.2), target: new Vector3(0, 1.1, HALL.start[2] + 1.8), fov: 40, state: "EXPLORATION" as EncounterState, from: { pos: new Vector3(), target: new Vector3(), fov: 40 }, blendFor: 0, anchor: { x: 0, z: 0 } });
  const prevState = useRef<EncounterState>("EXPLORATION");
  const knightControl = useRef<ArenaControl>({ ...FREE_CONTROL });
  const poked = useRef({ casts: 0, combatSetUp: false });
  const tmp = useMemo(() => new Vector3(), []);

  // ---- what the story says about the fight, every frame
  const arenaStory = useMemo<ArenaStory>(() => {
    const c = knightControl.current;
    return {
      control: () => {
        const s = controller.state;
        const i = stateIndex(s);
        const fight = s === "BOSS_COMBAT";
        const bossHere = story.boss.visible && i >= stateIndex("BOSS_TRANSFORMATION") && i <= stateIndex("BOSS_DEFEAT");
        c.sim = bossHere || fight;
        c.input = fight && !live.inputLocked;
        c.camera = fight;
        c.hud = fight;
        c.timeScale = story.timeScale;
        c.knight = story.knight.visible ? story.knight.reveal : 0;
        c.boss = !story.boss.visible ? 0 : MathUtils.clamp(story.boss.intro, 0, 1) * (1 - story.boss.dissolve);
        // the Knight is walked and seated by the story outside the fight
        const m = me.current;
        const home = { x: HALL.fightKnight[0], y: 0, z: HALL.fightKnight[2], yaw: 0, moving: false };
        c.knightAt = null;
        c.knightSit = 0;
        if (s === "VOID_COLLAPSE" || (s === "BOSS_DEFEAT" && controller.stateTime > 7.3)) c.knightAt = home;
        else if (s === "CASTLE_RETURN") c.knightAt = { x: 0, y: 0, z: m.knightZ, yaw: 0, moving: m.knightMoving };
        else if (s === "THRONE_INTERACTION_AFTER_VICTORY" || controller.finished) {
          const z = MathUtils.lerp(3.4, 9.1, story.knight.climb);
          const turn = smooth(clamp01(story.knight.sit * 4));
          c.knightAt = { x: 0, y: daisHeight(z), z, yaw: turn * Math.PI, moving: story.knight.climb > 0 && story.knight.climb < 1 };
          c.knightSit = smooth(story.knight.sit);
        }
        return c;
      },
      poll: (arena: CombatArena) => {
        const s = controller.state;
        const boss = arena.boss;
        if (!boss) return;
        const fight = s === "BOSS_COMBAT";
        if (fight && !poked.current.combatSetUp) {
          poked.current.combatSetUp = true;
          boss.think = 90;
        }
        if (!fight && s !== "BOSS_DEFEAT") {
          poked.current.combatSetUp = false;
          // outside the fight she waits (and the Knight cannot be hurt for good) until the story says she casts
          if (boss.state === "idle") boss.think = 1e9;
          arena.knight.hp = arena.knight.hpMax;
          arena.knight.dead = false;
        }
        if (story.boss.casts > poked.current.casts) {
          poked.current.casts = story.boss.casts;
          boss.force("orb");
        }
      },
      onBossDefeated: (end) => {
        cam.current.anchor = { x: end.boss.x, z: end.boss.z - HALL.fightBoss[2] };
        director.bossDefeated();
      },
      onPlayerDefeated: () => director.playerDefeated(),
      onFrame: (f) => {
        if (f.knight.speed > 1.2 && Math.floor(clock.current * 3.2) !== Math.floor((clock.current - 1 / 60) * 3.2)) voidSet.ripple(f.knight.x, f.knight.z, 0.5, clock.current);
        for (const e of f.events) {
          if (e.type === "hit") voidSet.ripple(e.point.x, e.point.z, 1, clock.current);
          else if (e.type === "dash") voidSet.ripple(e.pos.x, e.pos.z, 0.9, clock.current);
        }
      },
    };
  }, [controller, director, live, story, voidSet]);

  // ---- setup: keys, overlay, dev hooks
  useEffect(() => {
    overlay.current = createOverlay();
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      keys.current.add(e.code);
      if (e.code === "KeyE" || e.code === "Enter") director.interact();
      else if (e.code === "Escape") onExitRef.current?.();
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    if (autoBegin) beginHostedAct(rt, me.current, cam.current);
    // (the test hooks exist only in development)
    if (process.env.NODE_ENV !== "production") window.__act1 = {
      state: () => ({
        controller: controller.snapshot(),
        live: JSON.parse(JSON.stringify(live)),
        story: JSON.parse(JSON.stringify({ ...story, cues: [] })),
        sitting: director.sitting,
        catZ: me.current.catZ,
        nearThrone: director.nearThrone,
        camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z, fov: camera.fov },
      }),
      interact: () => director.interact(),
      jump: (s) => {
        director.jump(s);
        poked.current = { casts: story.boss.casts, combatSetUp: false };
        // a jump skips the walk to the throne, so the cat and the Knight start where that walk would have left them
        const k = me.current;
        k.knightZ = HALL.fightKnight[2];
        if (stateIndex(s) > stateIndex("THRONE_INTERACTION")) k.catZ = HALL.fightKnight[2];
      },
      speed: (k) => (speedScale.current = k),
      reset: () => {
        director.reset();
        poked.current = { casts: 0, combatSetUp: false };
      },
      walk: (z) => (me.current.catZ = z),
    };
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      overlay.current?.dispose();
      if (process.env.NODE_ENV !== "production") delete window.__act1;
      director.dispose();
      hall.dispose();
      voidSet.dispose();
      cat.dispose();
      kitten.dispose();
      fx.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, cat, controller, director, fx, hall, kitten, live, story, voidSet]);

  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(false);
  const onExitRef = useRef(onExit);
  useEffect(() => {
    syncRef(onCompleteRef, onComplete);
    syncRef(onExitRef, onExit);
    markHosted(rt, !!autoBegin);
  });
  const env: Env = { rt, camera, hall, voidSet, cat, kitten, fx, overlay, clock, speedScale, keys, me, cam, prevState, tmp, onComplete: onCompleteRef, completed: completedRef };
  useFrame((_, rawDt) => stepAct1(env, rawDt));

  return (
    <>
      <color attach="background" args={["#04050b"]} />
      <primitive object={hall.group} />
      <primitive object={voidSet.group} />
      <primitive object={cat.object} />
      <primitive object={kitten.object} />
      <primitive object={fx.root} />
      <ArenaScene pixel={false} mode="art" boss story={arenaStory} />
      <EffectComposer multisampling={0}>
        <Bloom intensity={0.9} luminanceThreshold={0.9} luminanceSmoothing={0.2} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      </EffectComposer>
    </>
  );
}

/** The act as a full-screen experience: the lab shows it alone, the game lays it over the castle (see shell/game-shell.tsx). */
export function Act1Experience(props: Act1Props) {
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 30, background: "#04050b" }}>
      <Canvas dpr={[1, 2]} camera={{ fov: 40, near: 0.1, far: 400, position: [-9.5, 2.1, -7.8] }} gl={{ antialias: true, powerPreference: "high-performance" }}>
        <Act1Scene {...props} />
      </Canvas>
    </div>
  );
}

export default function Act1Lab() {
  return <Act1Experience />;
}

// kept for the readers of this file: the states in order, as the overlay's debug line shows them
export const ACT1_STATES = ENCOUNTER_STATES;
