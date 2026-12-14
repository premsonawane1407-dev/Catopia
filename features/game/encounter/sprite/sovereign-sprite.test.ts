import { describe, expect, it } from "vitest";
import { newPose } from "../characters/pose";
import { CombatArena } from "../combat/arena";
import { emptyInput, type InputFrame } from "../combat/input";
import { BOSS_STATES } from "../combat/sovereign-data";
import { SovereignSim } from "../combat/sovereign-sim";
import { buildSpriteMoves } from "./knight-sprite";
import { SOVEREIGN_SPRITE, SovereignPainter } from "./sovereign-draw";
import { buildSovereignClips } from "./sovereign-clips";
import { createSovereignRig, STAFF } from "./sovereign-rig";
import { buildSovereignMoves, SovereignSprite } from "./sovereign-sprite";

const built = buildSovereignMoves();
const lib = built.lib;
const idle = (): InputFrame => emptyInput();

describe("the sovereign's clips", () => {
  it("has a clip for everything she does", () => {
    for (const name of ["idle", "walk", "sweep1", "sweep2", "slam", "orb", "blinkOut", "blinkStrike", "nova", "stagger", "phase", "death"]) expect(lib.clips[name], name).toBeDefined();
    expect(lib.clips.stagger.duration * 60).toBeCloseTo(BOSS_STATES.stagger, 5);
    expect(lib.clips.phase.duration * 60).toBeCloseTo(BOSS_STATES.phase, 5);
    expect(lib.clips.death.duration * 60).toBeCloseTo(BOSS_STATES.death, 5);
  });

  for (const [id, r] of Object.entries(lib.reports)) {
    it(`${id}: the arm reaches every staff key and nothing snaps`, () => {
      expect(r.maxMiss, `miss ${r.maxMiss}`).toBeLessThan(0.006);
      expect(r.maxStretch).toBeLessThanOrEqual(1);
      // her heavy strikes are fast and the staff is long, so the limits are wider than the Knight's, but nothing may flip
      expect(r.maxStep.upper, `shoulder ${r.maxStep.upper}`).toBeLessThan(115);
      expect(r.maxStep.fore, `elbow ${r.maxStep.fore}`).toBeLessThan(110);
      expect(r.maxStep.blade, `wrist ${r.maxStep.blade}`).toBeLessThan(180);
    });
  }

  it("the loops close", () => {
    for (const id of ["idle", "walk"]) {
      expect(lib.clips[id].loop).toBe(true);
      expect(lib.reports[id].loopGap, id).toBeLessThan(6);
    }
  });

  it("the staff's hit volume is the staff: from where it can hurt to its tip", () => {
    for (const id of ["sweep1", "sweep2", "slam", "blinkStrike"]) {
      for (const seg of built.moves[id].segments) {
        const s = seg![0];
        expect(Math.hypot(s.b.y - s.a.y, s.b.z - s.a.z)).toBeCloseTo(STAFF.tip - STAFF.hitStart, 2);
      }
    }
  });

  it("her slam drives the staff into the floor", () => {
    const m = built.moves.slam;
    // in the first two active frames the tip is at the floor, not in the air above it and not deep in it
    for (const f of [m.startup + 1, m.startup + 2]) {
      const y = m.segments[f]![0].b.y;
      expect(y, `the tip at frame ${f}`).toBeLessThan(0.45);
      expect(y, `the tip at frame ${f}`).toBeGreaterThan(-0.2);
    }
  });

  it("no clip drives the staff through the floor", () => {
    for (const [id, blades] of Object.entries(lib.blades)) for (const [f, s] of blades.entries()) expect(s.b[1], `${id} f${f}`).toBeGreaterThan(-0.2);
  });
});

describe("painting the sovereign", () => {
  it("never touches the edge of the picture in any frame of any clip", () => {
    const rig = createSovereignRig();
    const lib2 = buildSovereignClips(rig);
    const painter = new SovereignPainter(rig);
    const pose = newPose(rig.count);
    for (const [name, clip] of Object.entries(lib2.clips)) {
      const frames = Math.round(clip.duration * 60);
      for (let f = 0; f <= frames; f += 2) {
        pose.fill(0);
        clip.sample(pose, Math.min(f / 60, clip.duration));
        rig.apply(pose);
        const b = painter.paint().bounds();
        expect(b, `${name} f${f}`).not.toBeNull();
        expect(b!.x0, `${name} f${f} left`).toBeGreaterThan(0);
        expect(b!.y0, `${name} f${f} top`).toBeGreaterThan(0);
        expect(b!.x1, `${name} f${f} right`).toBeLessThan(SOVEREIGN_SPRITE.w - 1);
        expect(b!.y1, `${name} f${f} bottom`).toBeLessThan(SOVEREIGN_SPRITE.h - 1);
      }
    }
  });

  it("stands on the floor, and is taller than the Knight", () => {
    const rig = createSovereignRig();
    const lib2 = buildSovereignClips(rig);
    const painter = new SovereignPainter(rig);
    const pose = newPose(rig.count);
    lib2.clips.idle.sample(pose, 0);
    rig.apply(pose);
    const b = painter.paint({ staff: false, orb: 0 }).bounds()!;
    expect(Math.abs(b.y1 - SOVEREIGN_SPRITE.footY)).toBeLessThanOrEqual(6);
    // without the staff she stands about 2.2 units (the Knight, ears and all, is about 1.85)
    expect((SOVEREIGN_SPRITE.footY - b.y0) / 60).toBeGreaterThan(2.0);
  });

  it("is flat colour with no half-transparent pixels and a small palette", () => {
    const rig = createSovereignRig();
    const painter = new SovereignPainter(rig);
    rig.apply(newPose(rig.count));
    const d = painter.paint().data;
    const colours = new Set<number>();
    for (let i = 0; i < d.length; i += 4) {
      expect(d[i + 3] === 0 || d[i + 3] === 255).toBe(true);
      if (d[i + 3] > 0) colours.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    }
    expect(colours.size).toBeLessThan(90);
  });
});

describe("the sovereign in a fight", () => {
  it("is painted every frame of a long fight, in every state, without a hole, a NaN or an edge touch", () => {
    const arena = new CombatArena(buildSpriteMoves().set);
    const boss = new SovereignSim(built.moves, 3);
    arena.setBoss(boss);
    arena.knight.place(0, 0, 0);
    boss.reset(0, 4);
    const sprite = new SovereignSprite();
    const states = new Set<string>();
    const actions = new Set<string>();
    for (let f = 0; f < 5400; f++) {
      arena.knight.hp = arena.knight.hpMax;
      // a few blows in her direction now and then so she staggers and changes phase
      if (f === 1200) boss.receive({ attackerId: "k", moveId: "t", damage: 150, kind: "heavy", dirX: 0, dirZ: 1, push: 2, lift: 0, stun: 10, hitstop: 3, point: { x: 0, y: 1, z: 0 }, shake: 0, gain: 0 });
      if (f === 2600) boss.receive({ attackerId: "k", moveId: "t", damage: 170, kind: "heavy", dirX: 0, dirZ: 1, push: 2, lift: 0, stun: 10, hitstop: 3, point: { x: 0, y: 1, z: 0 }, shake: 0, gain: 0 });
      // and from here a steady beating, which takes her through the last phase to the end (a hit during the roar between phases does nothing)
      if (f >= 4000 && f % 5 === 0 && boss.state !== "phase") boss.receive({ attackerId: "k", moveId: "t", damage: 40, kind: "heavy", dirX: 0, dirZ: 1, push: 2, lift: 0, stun: 10, hitstop: 3, point: { x: 0, y: 1, z: 0 }, shake: 0, gain: 0 });
      arena.knight.pos.x = 4 * Math.sin(f / 280);
      arena.knight.pos.z = 2 + 2 * Math.cos(f / 360);
      arena.step(idle());
      const view = boss.view();
      states.add(view.state);
      const buffer = sprite.update(view, 0, 1 / 60, view.speed);
      if (sprite.current.action) actions.add(sprite.current.action);
      const b = buffer.bounds();
      expect(b, `frame ${f}`).not.toBeNull();
      expect(b!.x0).toBeGreaterThan(0);
      expect(b!.y0).toBeGreaterThan(0);
      expect(b!.x1).toBeLessThan(SOVEREIGN_SPRITE.w - 1);
      expect(b!.y1).toBeLessThan(SOVEREIGN_SPRITE.h - 1);
    }
    for (const s of ["idle", "attack", "phase", "dead"]) expect(states.has(s), `never in ${s}`).toBe(true);
    for (const a of ["move:sweep1", "move:slam", "move:orb", "phase", "death"]) expect(actions.has(a), `never showed ${a}`).toBe(true);
  });
});
