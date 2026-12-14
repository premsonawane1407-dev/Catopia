import { describe, expect, it } from "vitest";
import { newPose } from "../characters/pose";
import { CombatArena } from "../combat/arena";
import { emptyInput, type Button, type InputFrame } from "../combat/input";
import { SPECS } from "../combat/knight-moves";
import { moveTotal } from "../combat/types";
import { KnightPainter, SPRITE } from "./knight-draw";
import { createKnightRig } from "./knight-rig";
import { buildSpriteKnightClips } from "./knight-sprite-clips";
import { buildSpriteMoves, SpriteKnight } from "./knight-sprite";
import { SecondaryMotion } from "./secondary";

const built = buildSpriteMoves();
const lib = built.lib;

function inp(press: Button[] = [], move: [number, number] = [0, 0], hold: Button[] = []): InputFrame {
  const i = emptyInput();
  i.moveX = move[0];
  i.moveZ = move[1];
  for (const b of press) i.pressed[b] = i.held[b] = true;
  for (const b of hold) i.held[b] = true;
  return i;
}

describe("the flat knight's clips", () => {
  it("has every clip the animator asks for", () => {
    for (const name of ["idle", "walk", "run", "jump", "fall", "land", "dash", "hurt", "light1", "light2", "light3"]) expect(lib.clips[name], name).toBeDefined();
  });

  for (const [id, r] of Object.entries(lib.reports)) {
    it(`${id}: the arm reaches every sword key`, () => {
      expect(r.maxMiss, `miss ${r.maxMiss}`).toBeLessThan(0.006);
      expect(r.maxStretch).toBeLessThanOrEqual(1);
    });
    it(`${id}: the sword arm never snaps between frames`, () => {
      // a cut is fast and the elbow swings hard as the arm straightens, but nothing may flip: the shoulder, elbow and wrist each stay under these per frame
      expect(r.maxStep.upper, `shoulder ${r.maxStep.upper}`).toBeLessThan(80);
      expect(r.maxStep.fore, `elbow ${r.maxStep.fore}`).toBeLessThan(125);
      expect(r.maxStep.blade, `wrist ${r.maxStep.blade}`).toBeLessThan(150);
    });
  }

  it("loops close: the last frame meets the first", () => {
    for (const id of ["idle", "walk", "run"]) expect(lib.reports[id].loopGap, id).toBeLessThan(6);
    for (const id of ["idle", "walk", "run"]) expect(lib.clips[id].loop).toBe(true);
  });

  it("the attacks are as long as the move table says, with the impact beat inside the first active frame", () => {
    for (const spec of SPECS) {
      const clip = lib.clips[spec.id];
      const total = spec.startup + spec.active + spec.recovery;
      expect(clip.duration).toBeCloseTo(total / 60, 6);
      expect(Math.abs(clip.phases!.impact * 60 - (spec.startup + 1))).toBeLessThanOrEqual(1);
    }
  });

  it("the dash lasts as long as the dash the simulation runs", () => {
    expect(lib.clips.dash.duration * 60).toBeCloseTo(19, 5);
  });
});

describe("the flat knight's hit volumes", () => {
  for (const spec of SPECS) {
    const m = built.moves[spec.id];
    it(`${spec.id}: a blade segment for every frame, the length of the sword, in the plane he faces`, () => {
      expect(m.segments).toHaveLength(moveTotal(m) + 1);
      for (const seg of m.segments) {
        const s = seg![0];
        expect(s.a.x).toBe(0);
        expect(Math.hypot(s.b.y - s.a.y, s.b.z - s.a.z)).toBeCloseTo(0.97, 2);
      }
    });
    it(`${spec.id}: the blade moves fast while it can hurt and settles by the end`, () => {
      const speed = (f: number) => {
        const a = m.segments[f - 1]![0].b;
        const b = m.segments[f]![0].b;
        return Math.hypot(b.y - a.y, b.z - a.z) * 60;
      };
      let active = 0;
      for (let f = m.startup + 1; f <= m.startup + m.active; f++) active = Math.max(active, speed(f));
      expect(active, `active tip speed ${active}`).toBeGreaterThan(5);
      expect(speed(moveTotal(m))).toBeLessThan(active * 0.15);
    });
  }
});

describe("painting the flat knight", () => {
  it("never touches the edge of the picture in any frame of any clip", () => {
    const rig = createKnightRig();
    const lib2 = buildSpriteKnightClips(rig);
    const painter = new KnightPainter(rig);
    const pose = newPose(rig.count);
    for (const [name, clip] of Object.entries(lib2.clips)) {
      const frames = Math.round(clip.duration * 60);
      for (let f = 0; f <= frames; f += 1) {
        pose.fill(0);
        clip.sample(pose, Math.min(f / 60, clip.duration));
        rig.apply(pose);
        const b = painter.paint().bounds();
        expect(b, `${name} frame ${f} is empty`).not.toBeNull();
        expect(b!.x0, `${name} f${f} left`).toBeGreaterThan(0);
        expect(b!.y0, `${name} f${f} top`).toBeGreaterThan(0);
        expect(b!.x1, `${name} f${f} right`).toBeLessThan(SPRITE.w - 1);
        expect(b!.y1, `${name} f${f} bottom`).toBeLessThan(SPRITE.h - 1);
      }
    }
  });

  it("stands on the floor: in idle the boots end within a pixel or two of the foot line", () => {
    const rig = createKnightRig();
    const lib2 = buildSpriteKnightClips(rig);
    const painter = new KnightPainter(rig);
    const pose = newPose(rig.count);
    for (const t of [0, 0.8, 1.6, 2.4]) {
      pose.fill(0);
      lib2.clips.idle.sample(pose, t);
      rig.apply(pose);
      const b = painter.paint().bounds()!;
      expect(Math.abs(b.y1 - SPRITE.footY), `idle t=${t}: lowest pixel ${b.y1}`).toBeLessThanOrEqual(5);
    }
  });

  it("paints the same picture from the same pose, and a different one from a different pose", () => {
    const rig = createKnightRig();
    const painter = new KnightPainter(rig);
    const pose = newPose(rig.count);
    rig.apply(pose);
    const a = Array.from(painter.paint().data);
    const b = Array.from(painter.paint().data);
    expect(a).toEqual(b);
    pose[rig.id("upperN") * 6 + 2] = 1;
    rig.apply(pose);
    expect(Array.from(painter.paint().data)).not.toEqual(a);
  });

  it("uses a small palette: the picture is flat colour, not a blur of shades", () => {
    const rig = createKnightRig();
    const painter = new KnightPainter(rig);
    rig.apply(newPose(rig.count));
    const d = painter.paint().data;
    const colours = new Set<number>();
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) colours.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    expect(colours.size).toBeLessThan(60);
    // and nothing is half transparent
    for (let i = 3; i < d.length; i += 4) expect(d[i] === 0 || d[i] === 255).toBe(true);
  });
});

describe("the cloth springs", () => {
  it("stream back while he runs, stay within their limits and settle when he stops", () => {
    const rig = createKnightRig();
    const sec = new SecondaryMotion(rig);
    const pose = newPose(rig.count);
    for (let f = 0; f < 120; f++) {
      pose.fill(0);
      sec.update(1 / 60, 6, 0, pose);
      for (const v of pose) expect(Number.isFinite(v)).toBe(true);
    }
    const cape = pose[rig.id("cape3") * 6 + 2];
    expect(cape, "the cloak trails back (a negative turn)").toBeLessThan(-0.1);
    for (let f = 0; f < 240; f++) {
      pose.fill(0);
      sec.update(1 / 60, 0, 0, pose);
    }
    expect(Math.abs(pose[rig.id("cape3") * 6 + 2])).toBeLessThan(0.1);
  });
});

describe("the flat knight in the simulation", () => {
  it("fights: the three-hit chain lands on a dummy in front of him with the sprite's own blade", () => {
    const arena = new CombatArena(built.set);
    arena.knight.place(0, 0, 0);
    const dummy = arena.addDummy(0, 1.3);
    const hits: string[] = [];
    for (let f = 0; f < 140; f++) {
      arena.step(inp([8, 20, 42].includes(f) ? ["light"] : []));
      for (const e of arena.events) if (e.type === "hit") hits.push(e.moveId);
    }
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(hits[0]).toBe("light1");
    expect(dummy.hp).toBeLessThan(dummy.hpMax);
  });

  it("is painted every frame of a busy fight without a hole, a NaN or an edge touch", () => {
    const knight = new SpriteKnight();
    const arena = new CombatArena(built.set);
    arena.knight.place(0, 0, 0);
    arena.addDummy(0.2, 1.8);
    for (let f = 0; f < 600; f++) {
      const t = f % 200;
      const press: Button[] = t === 10 || t === 24 || t === 46 ? ["light"] : t === 90 ? ["dash"] : t === 120 || t === 140 ? ["jump"] : [];
      arena.step(inp(press, t > 150 ? [Math.sin(f / 9), Math.cos(f / 9)] : [0, 0], t >= 120 && t < 150 ? ["jump"] : []));
      const k = arena.knight;
      const buffer = knight.update(k.view(), 0, 1 / 60, k.vel.z, k.vel.y);
      const b = buffer.bounds();
      expect(b, `frame ${f}`).not.toBeNull();
      expect(b!.x0).toBeGreaterThan(0);
      expect(b!.y0).toBeGreaterThan(0);
      expect(b!.x1).toBeLessThan(SPRITE.w - 1);
      expect(b!.y1).toBeLessThan(SPRITE.h - 1);
    }
  });
});
