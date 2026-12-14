import { existsSync } from "node:fs";
import path from "node:path";
import { Box3, Vector3, type Mesh } from "three";
import { describe, expect, it } from "vitest";
import { newPose } from "../characters/pose";
import { BOSS_MOVES } from "../combat/sovereign-data";
import { artUnits } from "./art";
import { ArtView } from "./art-view";
import { buildSovereignArtMoves, energyBladePicture, SOVEREIGN_ART } from "./sovereign-art";

const built = buildSovereignArtMoves();
const lib = built.lib;

describe("the painted sovereign's art", () => {
  it("has an atlas on disk and every part, chain and joint refers to something that exists", () => {
    expect(existsSync(path.resolve(__dirname, "../../../../public/game/encounter/art", SOVEREIGN_ART.atlas.file))).toBe(true);
    const joints = new Set(SOVEREIGN_ART.joints.map((j) => j.name));
    for (const p of SOVEREIGN_ART.parts) expect(joints.has(p.joint), `${p.name} -> ${p.joint}`).toBe(true);
    for (const c of SOVEREIGN_ART.chains) for (const j of c.joints) expect(joints.has(j)).toBe(true);
    for (const j of SOVEREIGN_ART.joints) if (j.parent) expect(joints.has(j.parent), j.name).toBe(true);
    for (const p of SOVEREIGN_ART.parts) {
      expect(p.atlas[0] + p.size[0]).toBeLessThanOrEqual(SOVEREIGN_ART.atlas.size[0]);
      expect(p.atlas[1] + p.size[1]).toBeLessThanOrEqual(SOVEREIGN_ART.atlas.size[1]);
    }
  });

  it("with the skeleton at rest, every rigid part is exactly where the painting has it, and the cloaks are the painted rectangles", () => {
    const view = new ArtView(SOVEREIGN_ART, null);
    view.rig.apply(newPose(view.rig.count));
    view.update();
    const box = new Box3();
    const center = new Vector3();
    for (const part of SOVEREIGN_ART.parts) {
      const mesh = view.parts.get(part.name) as Mesh;
      box.setFromObject(mesh);
      if (SOVEREIGN_ART.chains.some((c) => c.part === part.name)) {
        const lo = artUnits(SOVEREIGN_ART, part.at[0], part.at[1] + part.size[1]);
        const hi = artUnits(SOVEREIGN_ART, part.at[0] + part.size[0], part.at[1]);
        expect(box.min.x, `${part.name} left`).toBeCloseTo(lo[0], 1);
        expect(box.max.x, `${part.name} right`).toBeCloseTo(hi[0], 1);
        expect(box.min.y, `${part.name} bottom`).toBeCloseTo(lo[1], 1);
        expect(box.max.y, `${part.name} top`).toBeCloseTo(hi[1], 1);
        continue;
      }
      box.getCenter(center);
      const want = artUnits(SOVEREIGN_ART, part.at[0] + part.size[0] / 2, part.at[1] + part.size[1] / 2);
      expect(center.x, `${part.name} x`).toBeCloseTo(want[0], 2);
      expect(center.y, `${part.name} y`).toBeCloseTo(want[1], 2);
    }
  });
});

describe("the painted sovereign's clips", () => {
  it("has a clip for everything she does", () => {
    for (const name of ["idle", "walk", "sweep1", "sweep2", "slam", "orb", "blinkOut", "blinkStrike", "nova", "stagger", "phase", "death"]) expect(lib.clips[name], name).toBeDefined();
  });

  for (const [id, r] of Object.entries(lib.reports)) {
    it(`${id}: the arm reaches every key and nothing snaps`, () => {
      // a spline through keys near full arm extension can overshoot for a frame or two; the solver clamps the hand to what the arm can reach, so the cost is a hand a few
      // centimetres short of its target on those frames, never a break
      expect(r.maxMiss, `miss ${r.maxMiss}`).toBeLessThan(0.07);
      expect(r.maxStretch, `stretch ${r.maxStretch}`).toBeLessThanOrEqual(1.12);
      expect(r.maxStep.upper, `shoulder ${r.maxStep.upper}`).toBeLessThan(120);
      expect(r.maxStep.fore, `elbow ${r.maxStep.fore}`).toBeLessThan(120);
      expect(r.maxStep.blade, `wrist ${r.maxStep.blade}`).toBeLessThan(180);
    });
  }

  it("her idle is the painting: the clawed hand is where the painting has it", () => {
    const view = new ArtView(SOVEREIGN_ART, null);
    const pose = newPose(view.rig.count);
    lib.clips.idle.sample(pose, 0);
    view.rig.apply(pose);
    const hand = new Vector3();
    view.rig.node("handN").getWorldPosition(hand);
    const j = SOVEREIGN_ART.joints.find((q) => q.name === "handN")!;
    const want = artUnits(SOVEREIGN_ART, j.at[0], j.at[1]);
    expect(Math.hypot(hand.x - want[0], hand.y - want[1])).toBeLessThan(0.05);
  });

  it("she stays on the floor through every clip (a crouch does not sink the painted body into it)", () => {
    const view = new ArtView(SOVEREIGN_ART, null);
    const pose = newPose(view.rig.count);
    for (const [name, clip] of Object.entries(lib.clips)) {
      for (let f = 0; f <= Math.round(clip.duration * 60); f += 3) {
        pose.fill(0);
        clip.sample(pose, Math.min(f / 60, clip.duration));
        view.rig.apply(pose);
        const body = new Box3().setFromObject(view.parts.get("body")!);
        expect(body.min.y, `${name} f${f}`).toBeGreaterThan(-0.2);
      }
    }
  });

  it("her moves have the weapon's reach, about 1.6 long, and the slam brings the weapon to the floor", () => {
    for (const id of ["sweep1", "sweep2", "slam", "blinkStrike"]) {
      for (const seg of built.moves[id].segments) {
        const s = seg![0];
        expect(Math.hypot(s.b.y - s.a.y, s.b.z - s.a.z), id).toBeCloseTo(SOVEREIGN_ART.weapon!.tip - SOVEREIGN_ART.weapon!.start, 2);
      }
    }
    const m = BOSS_MOVES.find((x) => x.id === "slam")!;
    const tip = built.moves.slam.segments[m.startup + 2]![0].b.y;
    expect(tip, "weapon tip at the slam's impact").toBeLessThan(0.6);
  });
});

describe("the energy blade", () => {
  it("is a pointed pixel picture, flat colour, narrow at the tip and wide at the base", () => {
    const pic = energyBladePicture();
    const column = (x: number) => {
      let n = 0;
      for (let y = 0; y < pic.h; y++) if (pic.solid(x, y)) n++;
      return n;
    };
    expect(column(14)).toBeGreaterThan(column(pic.w - 12));
    expect(column(pic.w - 3)).toBeLessThanOrEqual(4);
    for (let i = 3; i < pic.data.length; i += 4) expect(pic.data[i] === 0 || pic.data[i] === 255).toBe(true);
  });
});
