"use client";
/* eslint-disable react-hooks/immutability -- three.js objects are mutated by design (refs, useFrame); this is a developer lab */

// The combat arena lab (dev only). The simulation runs at a fixed 60 Hz exactly as the tests run it; this only reads the keyboard into inputs, poses the Knight
// from the simulation's state through the animator, draws a training dummy, a chase camera and a small readout, and exposes `window.__arena` so a script can
// press buttons and read the state back.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef } from "react";
import { BufferAttribute, BufferGeometry, Color, Group, Line, LineBasicMaterial, MathUtils, PCFShadowMap, type Mesh, type MeshStandardMaterial } from "three";
import { createActor3D, createActorArt, createActorSprite } from "./actors";
import { bossMoves, createBossActor, createBossActorArt } from "./boss-actor";
import { Fx, type FxKind } from "./fx";
import { HazardsView } from "./hazards-view";
import { CombatArena } from "@/features/game/encounter/combat/arena";
import { BUTTONS, emptyInput, type Button, type InputFrame } from "@/features/game/encounter/combat/input";
import { PHASE_AT, SovereignSim } from "@/features/game/encounter/combat/sovereign-sim";
import { FRAME } from "@/features/game/encounter/combat/tuning";
import { moveTotal, type SimEvent } from "@/features/game/encounter/combat/types";
import { localToWorld, v3 } from "@/features/game/encounter/combat/vec";

// ---------------------------------------------------------------------------------------------------------------------------------- input

const KEY_STICK: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const KEY_BUTTON: Record<string, Button> = { KeyJ: "light", KeyZ: "light", KeyK: "heavy", KeyX: "heavy", Space: "jump", ShiftLeft: "dash", ShiftRight: "dash", KeyL: "dash", KeyI: "throw", KeyO: "magic" };

const input = {
  keys: new Set<string>(),
  /** Presses since the last simulation step (consumed by it), releases likewise. */
  pressed: new Set<Button>(),
  released: new Set<Button>(),
  /** A stick a script has set, used while no stick key is down. */
  script: { x: 0, z: 0 },
  /** Buttons a script holds. */
  scriptHeld: new Set<Button>(),
};

const stats = { gatherFrame: -1, flash: 0, timeScale: 1, simSteps: 0, camYaw: 0, debug: false, lastEvents: [] as SimEvent[], combo: 0, comboAge: 999, totalHits: 0, lastHit: "" };

/** The input for one simulation step: the stick is turned by the camera so up on the stick is away from the viewer. */
function readInput(camYaw: number): InputFrame {
  const f = emptyInput();
  let sx = 0;
  let sz = 0;
  for (const k of input.keys) {
    const s = KEY_STICK[k];
    if (s) {
      sx += s[0];
      sz += s[1];
    }
  }
  if (sx === 0 && sz === 0) {
    sx = input.script.x;
    sz = input.script.z;
  }
  const len = Math.hypot(sx, sz);
  if (len > 1) {
    sx /= len;
    sz /= len;
  }
  // forward on screen is (sin, cos) of the camera's yaw, and the viewer's right is (-cos, sin)
  f.moveX = Math.sin(camYaw) * sz - Math.cos(camYaw) * sx;
  f.moveZ = Math.cos(camYaw) * sz + Math.sin(camYaw) * sx;
  for (const b of BUTTONS) {
    f.pressed[b] = input.pressed.has(b);
    f.released[b] = input.released.has(b);
    f.held[b] = input.scriptHeld.has(b);
  }
  for (const k of input.keys) {
    const b = KEY_BUTTON[k];
    if (b) f.held[b] = true;
  }
  input.pressed.clear();
  input.released.clear();
  return f;
}

// ---------------------------------------------------------------------------------------------------------------------------------- the dummy

function DummyView({ index, arena }: { index: number; arena: CombatArena }) {
  const group = useRef<Group>(null);
  const body = useRef<Group>(null);
  const flash = useRef<MeshStandardMaterial>(null);
  const hitbox = useRef<Mesh>(null);
  useFrame(() => {
    const d = arena.dummies[index];
    if (!d || !group.current || !body.current) return;
    group.current.position.set(d.pos.x, d.pos.y, d.pos.z);
    group.current.rotation.y = d.yaw;
    // rock away from the blow, springing back; a launched dummy tips over backwards as it rises
    const t = d.sinceHit;
    const k = d.reaction === "launched" ? 0.9 : d.reaction === "heavy" ? 0.55 : 0.28;
    const lean = t < 90 ? k * Math.exp(-t / 14) * Math.cos(t / 3.2) : 0;
    body.current.rotation.x = -lean - (d.grounded ? 0 : MathUtils.clamp(d.vel.y * 0.08, -0.9, 0.9));
    if (flash.current) flash.current.emissiveIntensity = t < 6 ? 1.6 * (1 - t / 6) : 0;
    if (hitbox.current) {
      hitbox.current.visible = stats.debug;
      hitbox.current.position.y = d.height / 2;
    }
  });
  return (
    <group ref={group}>
      <group ref={body}>
        <mesh position={[0, 0.85, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.09, 1.7, 10]} />
          <meshStandardMaterial ref={flash} color="#6b4a2e" roughness={0.9} emissive={new Color("#ff7a4a")} emissiveIntensity={0} />
        </mesh>
        <mesh position={[0, 1.32, 0]} rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.9, 8]} />
          <meshStandardMaterial color="#5a3d26" roughness={0.9} />
        </mesh>
        <mesh position={[0, 1.58, 0]} castShadow>
          <sphereGeometry args={[0.2, 14, 10]} />
          <meshStandardMaterial color="#b9a272" roughness={1} />
        </mesh>
        <mesh position={[0, 1.0, 0.12]} castShadow>
          <boxGeometry args={[0.46, 0.5, 0.16]} />
          <meshStandardMaterial color="#8a6a44" roughness={1} />
        </mesh>
      </group>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.42, 0.46, 0.06, 20]} />
        <meshStandardMaterial color="#2a2a36" roughness={0.8} />
      </mesh>
      <mesh ref={hitbox} visible={false}>
        <capsuleGeometry args={[0.42, 0.86, 4, 12]} />
        <meshBasicMaterial color="#ff4a6a" wireframe />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------- the scene

/**
 * What the story needs from the fight when it plays the fight as one of its states: to be told when the Sovereign has fallen (after a beat to see it) and when the Knight
 * has (after a beat; the phase then starts again). With a story the scene draws only the fighters, the hazards and the effects: the story supplies the world (the void), the
 * lights and the post effects, and the fight's own camera starts exactly where the story's last shot ended.
 */
export interface ArenaEnd {
  boss: { x: number; z: number; yaw: number };
  knight: { x: number; z: number; yaw: number };
}

/** What the story decides about the fight each frame. */
export interface ArenaControl {
  /** Run the combat simulation. */
  sim: boolean;
  /** The keyboard reaches the Knight. */
  input: boolean;
  /** The arena's own camera runs (otherwise the story's does). */
  camera: boolean;
  /** The fight's bars and readouts are shown. */
  hud: boolean;
  /** 1 normal; the moment the Sovereign falls is slowed. */
  timeScale: number;
  /** How much of each fighter is shown, 0 (none) to 1 (all), a pixel at a time. */
  knight: number;
  boss: number;
  /** Where the Knight is drawn instead of where the simulation has him (the story walks him), and how seated he is. */
  knightAt: { x: number; y: number; z: number; yaw: number; moving: boolean } | null;
  knightSit: number;
}

export const FREE_CONTROL: ArenaControl = { sim: true, input: true, camera: true, hud: true, timeScale: 1, knight: 1, boss: 1, knightAt: null, knightSit: 0 };

export interface ArenaStory {
  control: () => ArenaControl;
  /** Called every frame before the simulation steps, so the story can set up the fight (silence the Sovereign, make her cast, keep the Knight alive). */
  poll?: (arena: CombatArena) => void;
  onBossDefeated: (end: ArenaEnd) => void;
  onPlayerDefeated: () => void;
  /** Every rendered frame: where the fighters are and what the simulation reported (for the water's ripples and the like). */
  onFrame?: (f: { knight: { x: number; z: number; speed: number }; boss: { x: number; z: number } | null; events: readonly SimEvent[] }) => void;
}

export function ArenaScene({ pixel, mode, boss, story }: { pixel: boolean; mode: "art" | "sprite" | "3d"; boss: boolean; story?: ArenaStory }) {
  const actor = useMemo(() => (mode === "3d" ? createActor3D() : mode === "sprite" ? createActorSprite() : createActorArt()), [mode]);
  const moves = actor.moves;
  const arena = useMemo(() => {
    const a = new CombatArena(moves.set);
    a.knight.place(0, -2.5, 0);
    if (boss) {
      const s = new SovereignSim(bossMoves(mode === "art"), 1);
      s.reset(0, 4);
      a.setBoss(s);
    } else a.addDummy(0, 0.2);
    return a;
  }, [moves, boss, mode]);
  const bossActor = useMemo(() => (boss ? (mode === "art" ? createBossActorArt() : createBossActor()) : null), [boss, mode]);
  const hazardsView = useMemo(() => new HazardsView(), []);
  const effects = useMemo(() => new Fx(), []);
  const prevBoss = useRef({ x: 0, z: 4, yaw: Math.PI });
  /** Puts everything back at the start of the fight. */
  const resetAll = (keepPhase = false) => {
    const phase = arena.boss?.phase ?? 1;
    arena.knight.place(0, -2.5, 0);
    arena.knight.hp = arena.knight.hpMax;
    arena.knight.energy = arena.knight.energyMax;
    arena.hazards.length = 0;
    arena.boss?.reset(0, 4);
    if (keepPhase && arena.boss && phase > 1) {
      // a lost fight starts again from the beginning of the phase she was in, not from the beginning of the fight
      arena.boss.phase = phase;
      arena.boss.hp = PHASE_AT[phase - 2];
      arena.boss.poise = arena.boss.config.poise;
    }
    for (const d of arena.dummies) d.hp = d.hpMax;
    actor.reset();
    bossActor?.reset();
  };
  const holder = useRef<Group>(null);
  const bladeGeometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(6), 3));
    return g;
  }, []);
  const bladeObject = useMemo(() => {
    const line = new Line(bladeGeometry, new LineBasicMaterial({ color: "#ffe14a", toneMapped: false, depthTest: false }));
    line.visible = false;
    line.frustumCulled = false;
    return line;
  }, [bladeGeometry]);
  const hud = useRef<HTMLDivElement | null>(null);
  const bossHud = useRef<HTMLDivElement | null>(null);
  const bannerEl = useRef<HTMLDivElement | null>(null);
  const flashEl = useRef<HTMLDivElement | null>(null);
  const helpEl = useRef<HTMLDivElement | null>(null);
  const camera = useThree((s) => s.camera);
  const acc = useRef(0);
  const prev = useRef({ pos: v3(0, 0, -2.5), yaw: 0 });
  const cam = useRef(story ? { x: -10.5, y: 2.6, z: -2.5, trauma: 0 } : { x: 0, y: 3, z: -8, trauma: 0 });
  const ending = useRef({ boss: 0, knight: 0, sentBoss: false });
  const frameNo = useRef(0);

  useEffect(() => {
    stats.camYaw = mode === "3d" ? 0 : Math.PI / 2;
    // a HUD element made outside React so updating it every few frames costs nothing
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;z-index:60;left:12px;top:10px;font:12px/1.5 ui-monospace,monospace;color:#d8dcff;pointer-events:none;white-space:pre;text-shadow:0 1px 2px #000";
    el.innerHTML = `<div style="width:220px;height:10px;background:#2a1018;border:1px solid #6a2a3a"><div id="hp" style="height:100%;background:#d4405a;width:100%"></div></div><div style="width:220px;height:6px;margin-top:3px;background:#101830;border:1px solid #2a3a6a"><div id="en" style="height:100%;background:#4aa8ff;width:100%"></div></div><div id="txt"></div>`;
    document.body.appendChild(el);
    hud.current = el;
    const help = document.createElement("div");
    help.style.cssText = "position:fixed;z-index:60;right:12px;top:10px;font:12px/1.5 ui-monospace,monospace;color:#9aa2d8;pointer-events:none;text-align:right;white-space:pre;text-shadow:0 1px 2px #000";
    help.textContent = "WASD / arrows  move\nJ  light attack (chain)\nSpace  jump (twice for double)\nShift / L  dash\nQ E  turn camera\nH  show hit volumes\nR  reset";
    document.body.appendChild(help);
    helpEl.current = help;
    const bossEl = document.createElement("div");
    bossEl.style.cssText = "position:fixed;z-index:60;left:50%;top:14px;transform:translateX(-50%);width:520px;font:12px/1.4 ui-monospace,monospace;color:#f0b8d8;pointer-events:none;text-align:center;text-shadow:0 1px 2px #000;display:none";
    bossEl.innerHTML = `<div style="letter-spacing:3px">THE FALLEN SOVEREIGN</div><div style="position:relative;height:12px;margin-top:3px;background:#1a0a18;border:1px solid #7a2a58"><div id="bhp" style="height:100%;width:100%;background:linear-gradient(#e0407a,#8a1850)"></div><div style="position:absolute;left:66.7%;top:-2px;bottom:-2px;width:2px;background:#f0d0e8"></div><div style="position:absolute;left:33.3%;top:-2px;bottom:-2px;width:2px;background:#f0d0e8"></div></div><div id="bphase" style="margin-top:2px"></div>`;
    document.body.appendChild(bossEl);
    bossHud.current = bossEl;
    const banner = document.createElement("div");
    banner.style.cssText = "position:fixed;z-index:60;left:0;right:0;top:38%;text-align:center;font:600 28px ui-monospace,monospace;letter-spacing:6px;color:#ffe0f0;pointer-events:none;text-shadow:0 2px 8px #000;display:none";
    document.body.appendChild(banner);
    bannerEl.current = banner;
    const flash = document.createElement("div");
    flash.style.cssText = "position:fixed;z-index:60;inset:0;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 55%, #ffd6f0 0%, #f0327e 45%, rgba(40,4,30,0) 80%)";
    document.body.appendChild(flash);
    flashEl.current = flash;

    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "KeyH") stats.debug = !stats.debug;
      else if (e.code === "KeyR" && !story) resetAll();
      const b = KEY_BUTTON[e.code];
      if (b) {
        input.pressed.add(b);
        e.preventDefault();
      }
      input.keys.add(e.code);
    };
    const up = (e: KeyboardEvent) => {
      const b = KEY_BUTTON[e.code];
      if (b) input.released.add(b);
      input.keys.delete(e.code);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    // (the test hooks exist only in development)
    if (process.env.NODE_ENV !== "production") window.__arena = {
      press: (b) => input.pressed.add(b),
      hold: (b, on) => (on ? input.scriptHeld.add(b) : input.scriptHeld.delete(b)),
      stick: (x, z) => ((input.script.x = x), (input.script.z = z)),
      camera: (yaw) => (stats.camYaw = yaw),
      speed: (k) => (stats.timeScale = k),
      reset: resetAll,
      damageBoss: (n, kind = "heavy") => void arena.boss?.receive({ attackerId: "test", moveId: "test", damage: n, kind, dirX: 0, dirZ: 1, push: 0, lift: 0, stun: 0, hitstop: 0, point: { x: 0, y: 1, z: 0 }, shake: 0, gain: 0 }),
      forceBoss: (id) => arena.boss?.force(id),
      bossPhase: (n) => {
        if (arena.boss) arena.boss.phase = n;
      },
      damageKnight: (n) => void ((arena.knight.invuln = 0), arena.knight.receive({ attackerId: "test", moveId: "test", damage: n, kind: "heavy", dirX: 0, dirZ: -1, push: 0, lift: 0, stun: 20, hitstop: 0, point: { x: 0, y: 1, z: 0 }, shake: 0, gain: 0 })),
      quietBoss: (on) => {
        if (arena.boss) arena.boss.think = on ? 1e9 : 30;
      },
      addDummy: (x, z) => void arena.addDummy(x, z),
      state: () => ({
        frame: arena.frame,
        knight: { pos: { ...arena.knight.pos }, yaw: arena.knight.yaw, hp: arena.knight.hp, invuln: arena.knight.invuln, dead: arena.knight.dead, energy: arena.knight.energy, action: arena.knight.action, grounded: arena.knight.grounded, move: arena.knight.move ? { id: arena.knight.move.def.id, frame: arena.knight.move.frame, total: moveTotal(arena.knight.move.def) } : null, hitstop: arena.knight.hitstop, jumpsUsed: arena.knight.jumpsUsed },
        boss: arena.boss ? { pos: { ...arena.boss.pos }, hp: arena.boss.hp, state: arena.boss.state, phase: arena.boss.phase, move: arena.boss.move ? { id: arena.boss.move.def.id, frame: arena.boss.move.frame } : null, alpha: arena.boss.alpha, attack: arena.boss.attackId, poise: arena.boss.poise } : null,
        hazards: arena.hazards.map((h) => ({ kind: h.kind, x: h.x, z: h.z, age: h.age })),
        dummies: arena.dummies.map((d) => ({ pos: { ...d.pos }, hp: d.hp, reaction: d.reaction, combo: d.combo })),
        anim: actor.current(),
        combo: stats.combo,
        totalHits: stats.totalHits,
        lastHit: stats.lastHit,
      }),
    };
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      el.remove();
      help.remove();
      bossEl.remove();
      banner.remove();
      flash.remove();
      if (process.env.NODE_ENV !== "production") delete window.__arena;
      actor.dispose();
      bossActor?.dispose();
      hazardsView.dispose();
      effects.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arena, actor, mode, bossActor, hazardsView, effects]);

  useFrame((_, rawDt) => {
    const ctl = story?.control() ?? FREE_CONTROL;
    // a test hook can slow the whole fight (so single frames of a move can be looked at), and the story slows the moment the Sovereign falls
    const dt = Math.min(rawDt, 0.1) * stats.timeScale * ctl.timeScale;
    frameNo.current++;
    story?.poll?.(arena);
    // camera turn
    if (ctl.input && !story && input.keys.has("KeyQ")) stats.camYaw += dt * 1.6;
    if (ctl.input && !story && input.keys.has("KeyE")) stats.camYaw -= dt * 1.6;

    // fixed-step simulation
    acc.current += dt;
    let steps = 0;
    if (!ctl.sim) acc.current = 0;
    while (ctl.sim && acc.current >= FRAME && steps < 6) {
      prev.current.pos.x = arena.knight.pos.x;
      prev.current.pos.y = arena.knight.pos.y;
      prev.current.pos.z = arena.knight.pos.z;
      prev.current.yaw = arena.knight.yaw;
      if (arena.boss) {
        prevBoss.current.x = arena.boss.pos.x;
        prevBoss.current.z = arena.boss.pos.z;
        prevBoss.current.yaw = arena.boss.yaw;
      }
      arena.step(ctl.input ? readInput(stats.camYaw) : emptyInput());
      stats.simSteps++;
      stats.comboAge++;
      for (const e of arena.events) {
        // effects answer to what the simulation reports
        if (e.type === "hit") {
          const kind: FxKind = e.attackerId === "knight" ? (e.kind === "heavy" || e.kind === "finisher" ? "heavy" : "light") : e.kind === "magic" ? "magic" : "hurt";
          effects.burst(e.point.x, e.point.y, e.point.z, kind, e.dirX, e.dirZ);
        } else if (e.type === "moveEvent" && e.name === "impact") {
          effects.burst(e.pos.x + Math.sin(arena.boss?.yaw ?? 0) * 1.6, 0.3, e.pos.z + Math.cos(arena.boss?.yaw ?? 0) * 1.6, "magic");
          cam.current.trauma = Math.max(cam.current.trauma, 0.5);
        } else if (e.type === "land" && e.hard) effects.ring(e.pos.x, e.pos.z, "light", 2);
        else if (e.type === "dash") {
          effects.puff(e.pos.x, e.pos.z, "light");
          effects.ring(e.pos.x, e.pos.z, "light", 0.9);
        } else if (e.type === "jump" || e.type === "doubleJump") effects.ring(e.pos.x, e.pos.z, "light", e.type === "doubleJump" ? 1.4 : 0.8);
        else if (e.type === "phase" && arena.boss) {
          // a roar between phases: the whole screen flares, the camera slams, a great ring runs out from her
          stats.flash = 1;
          cam.current.trauma = 1;
          effects.ring(arena.boss.pos.x, arena.boss.pos.z, "magic", 7);
          effects.burst(arena.boss.pos.x, 1.4, arena.boss.pos.z, "magic");
        } else if (e.type === "stagger" && arena.boss) effects.burst(arena.boss.pos.x, 1.7, arena.boss.pos.z, "heavy");
        else if (e.type === "spawn" && e.kind === "nova") effects.ring(e.pos.x, e.pos.z, "magic", 3);
        if (e.type === "hit" && e.attackerId === "knight") {
          stats.combo = stats.comboAge < 70 ? stats.combo + 1 : 1;
          stats.comboAge = 0;
          stats.totalHits++;
          stats.lastHit = `${e.moveId} ${e.kind} ${e.damage}`;
          cam.current.trauma = Math.max(cam.current.trauma, e.strength);
        } else if (e.type === "hit") cam.current.trauma = Math.max(cam.current.trauma, e.strength);
      }
      acc.current -= FRAME;
      steps++;
    }
    if (steps === 6) acc.current = 0;
    const k = arena.knight;
    const alpha = k.hitstop > 0 ? 0 : acc.current / FRAME;

    // place and pose the Knight (positions are interpolated between the last two steps so it is smooth at any refresh rate)
    let dy = k.yaw - prev.current.yaw;
    dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
    const iyaw = prev.current.yaw + dy * alpha;
    const at = ctl.knightAt;
    if (at) {
      // the story has him: it walks him and sits him, and he plays the walk or the idle to match
      actor.place(at.x, at.y, at.z, at.yaw, stats.camYaw);
      actor.update({ ...k.view(), action: "ground", grounded: true, moveId: null, hitstop: 0, vy: 0, speed: at.moving ? 2.3 : 0 }, 0, dt, { x: Math.sin(at.yaw) * (at.moving ? 2.3 : 0), y: 0, z: Math.cos(at.yaw) * (at.moving ? 2.3 : 0) }, at.yaw);
    } else {
      actor.place(MathUtils.lerp(prev.current.pos.x, k.pos.x, alpha), MathUtils.lerp(prev.current.pos.y, k.pos.y, alpha), MathUtils.lerp(prev.current.pos.z, k.pos.z, alpha), iyaw, stats.camYaw);
      actor.update(k.view(), alpha, dt, k.vel, iyaw);
    }
    actor.setVisible?.(ctl.knight);
    actor.setSit?.(ctl.knightSit);
    const g = actor.object;
    // the Sovereign, placed between her last two steps like the Knight
    if (arena.boss && bossActor) {
      const bs = arena.boss;
      let by = bs.yaw - prevBoss.current.yaw;
      by -= Math.round(by / (Math.PI * 2)) * Math.PI * 2;
      const balpha = bs.hitstop > 0 ? 0 : acc.current / FRAME;
      bossActor.place(MathUtils.lerp(prevBoss.current.x, bs.pos.x, balpha), bs.pos.y, MathUtils.lerp(prevBoss.current.z, bs.pos.z, balpha), prevBoss.current.yaw + by * balpha, stats.camYaw);
      bossActor.update(bs, balpha, dt);
      bossActor.setVisible?.(ctl.boss);
    }
    hazardsView.update(arena.hazards, effects);
    {
      const bs = arena.boss;
      const run = bs?.state === "attack" ? bs.move : null;
      // the floor wedge while one of her strikes is being telegraphed
      if (bs && run && run.def.hit.damage > 0 && run.def.segments.some((s) => s) && run.frame <= run.def.startup) hazardsView.telegraph(bs.pos.x, bs.pos.z, bs.yaw, 2.5, run.frame / run.def.startup, run.frame);
      else hazardsView.telegraph(0, 0, 0, 0, null);
      // motes drawn in toward her as she gathers an orb, a slam or a nova
      // (once per two simulation frames, so the number of motes follows the fight's time, not the screen's)
      if (bs && run && (run.def.id === "orb" || run.def.id === "nova") && run.frame < run.def.startup && run.frame % 2 === 0 && run.frame !== stats.gatherFrame) {
        stats.gatherFrame = run.frame;
        effects.gather(bs.pos.x + Math.sin(bs.yaw) * 0.3, run.def.id === "nova" ? 0.9 : 1.6, bs.pos.z + Math.cos(bs.yaw) * 0.3, run.def.id === "nova" ? "magic" : "hurt", 1.2);
        effects.gather(bs.pos.x, run.def.id === "nova" ? 0.9 : 1.6, bs.pos.z, run.def.id === "nova" ? "magic" : "hurt", 1.6);
      }
      // the screen flash fades
      stats.flash = Math.max(0, stats.flash - dt * 3);
      if (flashEl.current) flashEl.current.style.opacity = String(stats.flash * 0.6);
    }
    effects.update(dt);

    // the camera: behind him, easing after him, looking a little toward the nearest dummy
    const c = cam.current;
    const fx = Math.sin(stats.camYaw);
    const fz = Math.cos(stats.camYaw);
    let lookX = g.position.x;
    let lookZ = g.position.z;
    let nearest = Infinity;
    for (const d of arena.enemies()) {
      const dd = Math.hypot(d.pos.x - g.position.x, d.pos.z - g.position.z);
      if (dd < nearest && dd < 14) {
        nearest = dd;
        lookX = g.position.x + (d.pos.x - g.position.x) * (boss ? 0.5 : 0.45);
        lookZ = g.position.z + (d.pos.z - g.position.z) * (boss ? 0.5 : 0.45);
      }
    }
    // behind him and off to his right, so the dummy and the cuts are both in view
    const rx = -fz;
    const rz = fx;
    const back = mode === "3d" ? 4.6 : boss ? 10.5 : mode === "art" ? 5.6 : 7.4;
    const side = mode === "3d" ? 2.6 : 0;
    const wantX = g.position.x - fx * back + rx * side;
    const wantY = g.position.y * 0.5 + (mode === "3d" ? 2.4 : boss ? 2.6 : mode === "art" ? 1.5 : 1.9);
    const wantZ = g.position.z - fz * back + rz * side;
    const ease = 1 - Math.exp(-6 * dt);
    c.x += (wantX - c.x) * ease;
    c.y += (wantY - c.y) * ease;
    c.z += (wantZ - c.z) * ease;
    c.trauma = Math.max(0, c.trauma - dt * 1.8);
    const shake = c.trauma * c.trauma * 0.22;
    if (ctl.camera) {
      camera.position.set(c.x + Math.sin(frameNo.current * 1.7) * shake, c.y + Math.cos(frameNo.current * 2.3) * shake, c.z + Math.sin(frameNo.current * 2.9) * shake);
      camera.lookAt(lookX, 1.1 + g.position.y * 0.5, lookZ);
    }

    // the blade's hit segment, when asked for (read through the same transform the hit test uses)
    const line = bladeObject;
    {
      line.visible = stats.debug && !!k.move;
      const run = k.move;
      const seg = run ? run.def.segments[Math.min(run.frame, run.def.segments.length - 1)]?.[0] : null;
      if (seg) {
        const a = localToWorld(k.pos, k.yaw, seg.a, v3());
        const b = localToWorld(k.pos, k.yaw, seg.b, v3());
        const attr = bladeGeometry.getAttribute("position") as BufferAttribute;
        attr.setXYZ(0, a.x, a.y, a.z);
        attr.setXYZ(1, b.x, b.y, b.z);
        attr.needsUpdate = true;
        bladeGeometry.computeBoundingSphere();
      }
    }

    story?.onFrame?.({ knight: { x: arena.knight.pos.x, z: arena.knight.pos.z, speed: Math.hypot(arena.knight.vel.x, arena.knight.vel.z) }, boss: arena.boss ? { x: arena.boss.pos.x, z: arena.boss.pos.z } : null, events: arena.events });
    // told to the story: the Sovereign has fallen (after a moment to see it), or the Knight has (the phase then starts again)
    if (story) {
      const e = ending.current;
      if (arena.boss?.dead) {
        e.boss += dt;
        if (e.boss > 1.8 && !e.sentBoss) {
          e.sentBoss = true;
          story.onBossDefeated({ boss: { x: arena.boss.pos.x, z: arena.boss.pos.z, yaw: arena.boss.yaw }, knight: { x: arena.knight.pos.x, z: arena.knight.pos.z, yaw: arena.knight.yaw } });
        }
      }
      if (arena.knight.dead) {
        e.knight += dt;
        if (e.knight > 2.6) {
          e.knight = 0;
          story.onPlayerDefeated();
          resetAll(true);
        }
      }
    }

    // the readout, a few times a second
    if (hud.current && frameNo.current % 4 === 0) {
      const el = hud.current;
      el.style.display = ctl.hud ? "block" : "none";
      if (helpEl.current) helpEl.current.style.display = ctl.hud && !story ? "block" : "none";
      (el.querySelector("#hp") as HTMLElement).style.width = `${(k.hp / k.hpMax) * 100}%`;
      (el.querySelector("#en") as HTMLElement).style.width = `${(k.energy / k.energyMax) * 100}%`;
      const run = k.move;
      const d0 = arena.dummies[0];
      const bs = arena.boss;
      if (bossHud.current && bs) {
        bossHud.current.style.display = ctl.hud ? "block" : "none";
        (bossHud.current.querySelector("#bhp") as HTMLElement).style.width = `${(bs.hp / bs.hpMax) * 100}%`;
        (bossHud.current.querySelector("#bphase") as HTMLElement).textContent = `phase ${bs.phase}   ${bs.state}${bs.move ? " · " + bs.move.def.id : ""}${bs.view().telegraph ? "  !" : ""}`;
      }
      if (bannerEl.current) {
        // (with a story, the story has its own banners; the arena's only speak while the fight is on)
        const text = story && !ctl.hud ? "" : bs?.dead ? "THE FALLEN SOVEREIGN IS DEFEATED" : k.dead ? (story ? "DEFEATED" : "DEFEATED  ·  press R") : "";
        bannerEl.current.textContent = text;
        bannerEl.current.style.display = text ? "block" : "none";
      }
      (el.querySelector("#txt") as HTMLElement).textContent =
        `${k.action}${run ? ` · ${run.def.id} ${run.frame}/${moveTotal(run.def)}` : ""}  jumps ${k.jumpsUsed}\n` +
        `combo ${stats.comboAge < 70 ? stats.combo : 0}   hits ${stats.totalHits}   ${stats.lastHit}\n` +
        `${bs ? `sovereign ${Math.ceil(bs.hp)}/${bs.hpMax}` : `dummy ${d0 ? `${d0.hp}/${d0.hpMax}` : "-"}`}  anim ${actor.current().base}${actor.current().action ? "+" + actor.current().action : ""}`;
    }
  });

  return (
    <>
      {!story && (
        <>
      <color attach="background" args={["#07070f"]} />
      <fog attach="fog" args={["#07070f", 14, 34]} />
      <ambientLight color="#8088a8" intensity={0.45} />
      <hemisphereLight args={["#a0a8d0", "#14101c", 0.35]} />
      <directionalLight color="#f2f0ff" intensity={3} position={[5, 9, 4]} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={14} shadow-camera-bottom={-14} shadow-bias={-0.0004} />
      <directionalLight color="#ff3a66" intensity={0.8} position={[-6, 4, -6]} />
      <directionalLight color="#6fd8ff" intensity={0.8} position={[7, 3, -2]} />
        </>
      )}
      <group ref={holder}>
        <primitive object={actor.object} />
        {bossActor && <primitive object={bossActor.object} />}
        <primitive object={hazardsView.root} />
        <primitive object={effects.root} />
        {arena.dummies.map((d, i) => (
          <DummyView key={d.id} index={i} arena={arena} />
        ))}
      </group>
      {!story && (
        <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[24, 96]} />
        <meshStandardMaterial color="#0b0b14" roughness={0.9} metalness={0.05} />
      </mesh>
      <gridHelper args={[48, 48, "#2c3a80", "#171a33"]} position={[0, 0.003, 0]} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
        <ringGeometry args={[23.9, 24, 128]} />
        <meshBasicMaterial color="#3a4a9a" toneMapped={false} />
      </mesh>
        </>
      )}
      <primitive object={bladeObject} />
      {!story && (
        <EffectComposer multisampling={pixel ? 0 : 4}>
          <Bloom intensity={0.9} luminanceThreshold={0.9} luminanceSmoothing={0.2} mipmapBlur />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      )}
    </>
  );
}

export default function ArenaLab() {
  // ?px=0.4 renders at 40% of the window and scales up with hard edges: the pixel-art look (0 or absent is full resolution)
  const px = useMemo(() => Math.min(1, Math.max(0, Number(new URLSearchParams(window.location.search).get("px") ?? 0) || 0)), []);
  // the painted Knight is the default; ?mode=sprite is the procedural pixel Knight, ?mode=3d the 3D one
  const mode = useMemo(() => {
    const m = new URLSearchParams(window.location.search).get("mode");
    return (m === "3d" ? "3d" : m === "sprite" ? "sprite" : "art") as "art" | "sprite" | "3d";
  }, []);
  // the Sovereign is the default opponent for the sprite Knight; ?boss=0 puts the training dummy there instead
  const boss = useMemo(() => mode !== "3d" && new URLSearchParams(window.location.search).get("boss") !== "0", [mode]);
  return (
    <div style={{ position: "fixed", inset: 0, background: "#07070f" }}>
      {px > 0 && <style>{"canvas { image-rendering: pixelated; }"}</style>}
      <Canvas shadows={{ type: PCFShadowMap }} dpr={px > 0 ? px : [1, 2]} camera={{ fov: 42, near: 0.1, far: 80, position: [0, 3, -8] }} gl={{ antialias: px === 0, powerPreference: "high-performance" }}>
        <ArenaScene pixel={px > 0} mode={mode} boss={boss} />
      </Canvas>
    </div>
  );
}

interface ArenaApi {
  press: (b: Button) => void;
  hold: (b: Button, on: boolean) => void;
  stick: (x: number, z: number) => void;
  camera: (yaw: number) => void;
  speed: (k: number) => void;
  reset: () => void;
  damageBoss: (n: number, kind?: "light" | "heavy") => void;
  quietBoss: (on: boolean) => void;
  damageKnight: (n: number) => void;
  forceBoss: (id: string) => void;
  bossPhase: (n: number) => void;
  addDummy: (x: number, z: number) => void;
  state: () => unknown;
}

declare global {
  interface Window {
    __arena?: ArenaApi;
  }
}
