import { Quaternion } from "three";
import { describe, expect, it } from "vitest";
import { buildKnightClips } from "../characters/knight-clips";
import { PoseBlender } from "../characters/blender";
import { humanoidSpec } from "../characters/humanoid";
import { KNIGHT } from "../characters/proportions";
import { Rig } from "../characters/rig";
import { CombatArena } from "./arena";
import { emptyInput, type Button, type InputFrame } from "./input";
import { KnightAnimator } from "./knight-animator";
import { buildKnightMoves } from "./knight-moves";
import { buildKnightStates } from "./knight-states";

const moves = buildKnightMoves();
const states = buildKnightStates();

function inp(press: Button[] = [], move: [number, number] = [0, 0], hold: Button[] = []): InputFrame {
  const i = emptyInput();
  i.moveX = move[0];
  i.moveZ = move[1];
  for (const b of press) i.pressed[b] = i.held[b] = true;
  for (const b of hold) i.held[b] = true;
  return i;
}

function rig() {
  const r = new Rig(humanoidSpec(KNIGHT));
  const blender = new PoseBlender(r);
  const sources = { ...buildKnightClips(r), ...moves.clips, ...states.clips };
  const animator = new KnightAnimator(blender, sources, states.holds);
  return { r, blender, animator };
}

/** Plays a scripted fight, posing the Knight each frame, and measures the biggest turn any joint makes in one frame. */
function run(script: (f: number) => InputFrame, frames: number, dummyAt?: [number, number]) {
  const { r, blender, animator } = rig();
  const arena = new CombatArena(moves.set);
  arena.knight.place(0, 0, 0);
  if (dummyAt) arena.addDummy(dummyAt[0], dummyAt[1]);
  const last = r.names.map(() => new Quaternion());
  const worst: { joint: string; frame: number; deg: number }[] = [];
  const seen = new Set<string>();
  let biggest = { joint: "", frame: 0, deg: 0 };
  for (let f = 0; f < frames; f++) {
    arena.step(script(f));
    animator.update(arena.knight.view(), 0);
    blender.update(1 / 60);
    r.apply(blender.pose);
    for (const v of Object.values(animator.current)) if (v) seen.add(v);
    if (f > 1) {
      r.names.forEach((name, j) => {
        const turn = (last[j].angleTo(r.nodes[j].quaternion) * 180) / Math.PI;
        if (turn > biggest.deg) biggest = { joint: name, frame: f, deg: turn };
        if (turn > 70) worst.push({ joint: name, frame: f, deg: turn });
      });
    }
    r.names.forEach((_, j) => last[j].copy(r.nodes[j].quaternion));
    expect(blender.pose.every(Number.isFinite), `a NaN in the pose at frame ${f}`).toBe(true);
  }
  return { biggest, worst, seen, arena, animator };
}

describe("the knight's animator", () => {
  it("shows idle, then run, then idle again as he starts and stops", () => {
    const { seen } = run((f) => inp([], f > 20 && f < 120 ? [0, 1] : [0, 0]), 200);
    expect(seen.has("idle")).toBe(true);
    expect(seen.has("run")).toBe(true);
  });

  it("plays the move's own clip, time-locked to the move's frames", () => {
    const { r, blender, animator } = rig();
    const arena = new CombatArena(moves.set);
    arena.knight.place(0, 0, 0);
    arena.addDummy(0, 1.4);
    // light1: its sword's hit segment is baked from the clip, so the drawn blade at a frame must equal the segment the hit test uses at that frame
    let checked = 0;
    for (let f = 0; f < 30; f++) {
      arena.step(inp(f === 0 ? ["light"] : []));
      animator.update(arena.knight.view(), 0);
      blender.update(1 / 60);
      r.apply(blender.pose);
      const k = arena.knight;
      if (k.move && k.move.frame > 8 && k.move.frame <= 12 && k.hitstop === 0 && animator.current.action === "move:light1") {
        // sample the move clip directly at the frame and compare the pose (the action layer has long since reached full weight)
        const direct = new Float32Array(blender.pose.length);
        moves.clips.light1.sample(direct, k.move.frame / 60);
        let diff = 0;
        // only the channels the clip keys are the clip's to say; the rest (an ear, a finger) stays with the layer beneath
        for (let i = 0; i < direct.length; i++) if (moves.clips.light1.coverage[i]) diff = Math.max(diff, Math.abs(direct[i] - blender.pose[i]));
        expect(diff, `frame ${k.move.frame}`).toBeLessThan(0.02);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("freezes the pose during hit-stop", () => {
    const { r, blender, animator } = rig();
    const arena = new CombatArena(moves.set);
    arena.knight.place(0, 0, 0);
    arena.addDummy(0, 1.4);
    let frozenFrames = 0;
    let before: number[] | null = null;
    for (let f = 0; f < 40; f++) {
      arena.step(inp(f === 0 ? ["light"] : []));
      animator.update(arena.knight.view(), 0);
      blender.update(1 / 60);
      r.apply(blender.pose);
      if (arena.knight.hitstop > 0) {
        const now = Array.from(blender.pose);
        if (before) {
          frozenFrames++;
          for (let i = 0; i < now.length; i++) expect(now[i]).toBeCloseTo(before[i], 5);
        }
        before = now;
      } else before = null;
    }
    expect(frozenFrames).toBeGreaterThan(0);
  });

  it("goes through a long, busy fight without a pop, a NaN or a missing clip", () => {
    const script = (f: number) => {
      const t = f % 240;
      if (t === 10 || t === 24 || t === 46) return inp(["light"]);
      if (t === 80) return inp(["dash"], [1, 0]);
      if (t === 110) return inp(["jump"], [0, 1], ["jump"]);
      if (t === 128) return inp(["jump"], [0, 1], ["jump"]);
      if (t > 150 && t < 200) return inp([], [Math.sin(f / 9), Math.cos(f / 9)]);
      return inp();
    };
    const { biggest, seen } = run(script, 960, [0.5, 1.7]);
    for (const clip of ["idle", "run", "jump", "fall", "move:light1", "move:light2", "move:light3", "dash", "land"]) {
      expect(seen.has(clip) || seen.has(clip.replace("move:", "")), `never showed ${clip}`).toBe(true);
    }
    // No joint turns more than 75 degrees in one frame at any point, transitions included (the cuts themselves are the fastest thing he does)
    expect(biggest.deg, `${biggest.joint} turned ${biggest.deg.toFixed(0)} degrees at frame ${biggest.frame}`).toBeLessThan(75);
  });

  it("is hurt by a hit and recovers into the stance", () => {
    const { r, blender, animator } = rig();
    const arena = new CombatArena(moves.set);
    arena.knight.place(0, 0, 0);
    arena.step(inp());
    arena.knight.receive({ attackerId: "x", moveId: "m", damage: 10, kind: "light", dirX: 0, dirZ: -1, push: 3, lift: 0, stun: 20, hitstop: 3, point: { x: 0, y: 1, z: 0 }, shake: 0, gain: 0 });
    const actions = new Set<string>();
    for (let f = 0; f < 100; f++) {
      arena.step(inp());
      animator.update(arena.knight.view(), 0);
      blender.update(1 / 60);
      r.apply(blender.pose);
      actions.add(animator.current.action);
    }
    expect(actions.has("hurt")).toBe(true);
    expect(animator.current.action).toBe("");
    expect(animator.current.base).toBe("idle");
  });
});
