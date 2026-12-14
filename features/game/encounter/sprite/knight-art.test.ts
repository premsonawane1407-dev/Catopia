import { existsSync } from "node:fs";
import path from "node:path";
import { Box3, Vector3, type Mesh } from "three";
import { describe, expect, it } from "vitest";
import { newPose } from "../characters/pose";
import { artUnits } from "./art";
import { ArtView } from "./art-view";
import { buildKnightArtMoves, KNIGHT_ART } from "./knight-art";

const built = buildKnightArtMoves();
const lib = built.lib;

describe("the painted knight's art", () => {
  it("has an atlas on disk and every part and chain refers to joints that exist", () => {
    expect(existsSync(path.resolve(__dirname, "../../../../public/game/encounter/art", KNIGHT_ART.atlas.file))).toBe(true);
    const joints = new Set(KNIGHT_ART.joints.map((j) => j.name));
    for (const p of KNIGHT_ART.parts) expect(joints.has(p.joint), `${p.name} -> ${p.joint}`).toBe(true);
    for (const c of KNIGHT_ART.chains) for (const j of c.joints) expect(joints.has(j)).toBe(true);
    for (const j of KNIGHT_ART.joints) if (j.parent) expect(joints.has(j.parent), j.name).toBe(true);
    // the parts lie inside the atlas
    for (const p of KNIGHT_ART.parts) {
      expect(p.atlas[0] + p.size[0]).toBeLessThanOrEqual(KNIGHT_ART.atlas.size[0]);
      expect(p.atlas[1] + p.size[1]).toBeLessThanOrEqual(KNIGHT_ART.atlas.size[1]);
    }
  });

  it("with the skeleton at rest and the sword turned to the painting's angle, every part is exactly where the painting has it", () => {
    const view = new ArtView(KNIGHT_ART, null);
    const pose = newPose(view.rig.count);
    pose[view.rig.id("sword") * 6 + 2] = (KNIGHT_ART.sword!.restAngle * Math.PI) / 180;
    view.rig.apply(pose);
    view.update();
    const box = new Box3();
    const center = new Vector3();
    for (const part of KNIGHT_ART.parts) {
      const mesh = view.parts.get(part.name) as Mesh;
      if (KNIGHT_ART.chains.some((c) => c.part === part.name)) continue;
      mesh.updateWorldMatrix(true, false);
      box.setFromObject(mesh);
      box.getCenter(center);
      const want = artUnits(KNIGHT_ART, part.at[0] + part.size[0] / 2, part.at[1] + part.size[1] / 2);
      // a turned part's box is its rotated rectangle's bounds, so compare centres, which a turn about the joint (the grip) leaves where the painting has them
      expect(center.x, `${part.name} x`).toBeCloseTo(want[0], 2);
      expect(center.y, `${part.name} y`).toBeCloseTo(want[1], 2);
    }
  });

  it("the cloak strip is the painted cloak's rectangle when the chain hangs straight", () => {
    const view = new ArtView(KNIGHT_ART, null);
    view.rig.apply(newPose(view.rig.count));
    view.update();
    const cape = KNIGHT_ART.parts.find((p) => p.name === "cape")!;
    const mesh = view.parts.get("cape") as Mesh;
    const box = new Box3().setFromObject(mesh);
    const top = artUnits(KNIGHT_ART, cape.at[0], cape.at[1]);
    const bottom = artUnits(KNIGHT_ART, cape.at[0] + cape.size[0], cape.at[1] + cape.size[1]);
    expect(box.min.x).toBeCloseTo(top[0], 1);
    expect(box.max.x).toBeCloseTo(bottom[0], 1);
    expect(box.max.y).toBeCloseTo(top[1], 1);
    expect(box.min.y).toBeCloseTo(bottom[1], 1);
  });
});

describe("the painted knight's clips", () => {
  it("has every clip the animator asks for", () => {
    for (const name of ["idle", "walk", "run", "jump", "fall", "land", "dash", "hurt", "light1", "light2", "light3"]) expect(lib.clips[name], name).toBeDefined();
  });

  for (const [id, r] of Object.entries(lib.reports)) {
    it(`${id}: the arm reaches every sword key and nothing snaps`, () => {
      expect(r.maxMiss, `miss ${r.maxMiss}`).toBeLessThan(0.006);
      expect(r.maxStretch, `stretch ${r.maxStretch}`).toBeLessThanOrEqual(1);
      expect(r.maxStep.upper, `shoulder ${r.maxStep.upper}`).toBeLessThan(80);
      expect(r.maxStep.fore, `elbow ${r.maxStep.fore}`).toBeLessThan(125);
      expect(r.maxStep.blade, `wrist ${r.maxStep.blade}`).toBeLessThan(165);
    });
  }

  it("his idle is the painting: the sword is where and how the painting has it", () => {
    const view = new ArtView(KNIGHT_ART, null);
    const pose = newPose(view.rig.count);
    lib.clips.idle.sample(pose, 0);
    view.rig.apply(pose);
    const grip = new Vector3();
    view.rig.node("sword").getWorldPosition(grip);
    const want = artUnits(KNIGHT_ART, KNIGHT_ART.sword!.grip[0], KNIGHT_ART.sword!.grip[1]);
    expect(Math.hypot(grip.x - want[0], grip.y - want[1]), "the grip, in units").toBeLessThan(0.04);
    const e = view.rig.node("sword").matrixWorld.elements;
    const angle = (Math.atan2(e[1], e[0]) * 180) / Math.PI;
    expect(Math.abs(angle - KNIGHT_ART.sword!.restAngle), `blade angle ${angle}`).toBeLessThan(4);
  });

  it("his boots stand on the floor in idle", () => {
    const view = new ArtView(KNIGHT_ART, null);
    const pose = newPose(view.rig.count);
    for (const t of [0, 1, 2, 3]) {
      lib.clips.idle.sample(pose, t);
      view.rig.apply(pose);
      const box = new Box3();
      for (const n of ["footN", "footF"]) box.expandByObject(view.parts.get(n)!);
      expect(box.min.y, `idle t=${t}`).toBeGreaterThan(-0.05);
      expect(box.min.y).toBeLessThan(0.05);
    }
  });

  it("his moves have the blade of the painted sword, about 0.9 long, for every frame", () => {
    for (const id of ["light1", "light2", "light3"]) {
      const m = built.moves[id];
      for (const seg of m.segments) {
        const s = seg![0];
        expect(Math.hypot(s.b.y - s.a.y, s.b.z - s.a.z), id).toBeGreaterThan(0.8);
        expect(Math.hypot(s.b.y - s.a.y, s.b.z - s.a.z), id).toBeLessThan(1.05);
      }
    }
  });
});
