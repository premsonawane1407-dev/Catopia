import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { Rig, unionMask, invertMask } from "./rig";
import { humanoidJointNames, humanoidSpec } from "./humanoid";
import { KNIGHT, SOVEREIGN } from "./proportions";
import { CHANNELS, PX, PY, RX, newPose, lerpPose, addPose, poseDistance, newCoverage } from "./pose";
import { Clip, ClipBuilder, ProceduralSource, evaluateTrack, eventsBetween, slotsOf } from "./clip";
import { PoseBlender } from "./blender";

const knightRig = () => new Rig(humanoidSpec(KNIGHT));

describe("the humanoid rig", () => {
  it("lists the same joints for both fighters, parents before children", () => {
    const k = humanoidSpec(KNIGHT).joints.map((j) => j.name);
    expect(k.slice(0, 22)).toEqual(humanoidJointNames(0));
    expect(k).toEqual(humanoidJointNames(KNIGHT.tailSegments));
    expect(humanoidSpec(SOVEREIGN).joints.map((j) => j.name)).toEqual(humanoidJointNames(SOVEREIGN.tailSegments));
    expect(() => new Rig(humanoidSpec(KNIGHT))).not.toThrow();
  });

  it("has proportions: a knight about 1.65 high to the top of the head, the sovereign a head taller", () => {
    const rig = knightRig();
    rig.apply(newPose(rig.count));
    const head = rig.pointInRoot("head", [0, 0.34, 0], new Vector3());
    expect(head.y).toBeGreaterThan(1.6);
    expect(head.y).toBeLessThan(1.72);
    const s = new Rig(humanoidSpec(SOVEREIGN));
    s.apply(newPose(s.count));
    expect(s.pointInRoot("head", [0, 0.34, 0], new Vector3()).y).toBeGreaterThan(head.y + 0.15);
  });

  it("puts the hands near the thighs when hanging and the soles on the ground", () => {
    const rig = knightRig();
    rig.apply(newPose(rig.count));
    const hand = rig.pointInRoot("handL", [0, -0.1, 0], new Vector3());
    expect(hand.y).toBeGreaterThan(0.45);
    expect(hand.y).toBeLessThan(0.7);
    expect(hand.x).toBeGreaterThan(0.15);
    const sole = rig.pointInRoot("footL", [0, -KNIGHT.ankle, 0], new Vector3());
    expect(sole.y).toBeCloseTo(0, 5);
  });

  it("rejects a joint that is not there, and one listed before its parent", () => {
    const rig = knightRig();
    expect(() => rig.id("wing")).toThrow();
    expect(() => new Rig({ name: "bad", joints: [{ name: "a", parent: "b", offset: [0, 0, 0], points: "up", side: "C" }] })).toThrow();
  });

  describe("the signs of authored rotations", () => {
    const moved = (joint: string, channel: number, deg: number, probe: string, local: [number, number, number]) => {
      const rig = knightRig();
      const rest = rig.pointInRoot(probe, local, new Vector3()).clone();
      const pose = newPose(rig.count);
      pose[rig.id(joint) * CHANNELS + channel] = (deg * Math.PI) / 180;
      rig.apply(pose);
      return rig.pointInRoot(probe, local, new Vector3()).sub(rest);
    };
    it("flexing a leg or arm forward moves the hand or foot forward (+Z), for both sides", () => {
      expect(moved("thighL", RX, 30, "footL", [0, 0, 0]).z).toBeGreaterThan(0.1);
      expect(moved("thighR", RX, 30, "footR", [0, 0, 0]).z).toBeGreaterThan(0.1);
      expect(moved("upperArmL", RX, 40, "handL", [0, 0, 0]).z).toBeGreaterThan(0.1);
      expect(moved("upperArmR", RX, 40, "handR", [0, 0, 0]).z).toBeGreaterThan(0.1);
    });
    it("tilting a limb positively spreads it outward, left toward +X and right toward -X", () => {
      expect(moved("upperArmL", 2, 40, "handL", [0, 0, 0]).x).toBeGreaterThan(0.1);
      expect(moved("upperArmR", 2, 40, "handR", [0, 0, 0]).x).toBeLessThan(-0.1);
      expect(moved("thighL", 2, 20, "footL", [0, 0, 0]).x).toBeGreaterThan(0.05);
      expect(moved("thighR", 2, 20, "footR", [0, 0, 0]).x).toBeLessThan(-0.05);
    });
    it("flexing the spine, neck and head bends them forward; tilting leans toward the left", () => {
      expect(moved("spine", RX, 20, "head", [0, 0, 0]).z).toBeGreaterThan(0.05);
      expect(moved("head", RX, 30, "head", [0, 0.3, 0]).z).toBeGreaterThan(0.05);
      expect(moved("spine", 2, 15, "head", [0, 0, 0]).x).toBeGreaterThan(0.05);
    });
    it("turning the chest left (positive) brings the right shoulder forward and the left back", () => {
      expect(moved("chest", 1, 30, "shoulderR", [0, 0, 0]).z).toBeGreaterThan(0.05);
      expect(moved("chest", 1, 30, "shoulderL", [0, 0, 0]).z).toBeLessThan(-0.05);
    });
    it("flexing the tail curls it upward", () => {
      expect(moved("tail1", RX, 30, "tail4", [0, 0, 0]).y).toBeGreaterThan(0.05);
    });
    it("moves the hips and root by their offsets", () => {
      const rig = knightRig();
      const pose = newPose(rig.count);
      pose[rig.id("hips") * CHANNELS + PY] = -0.1;
      pose[rig.id("root") * CHANNELS + PX] = 0.5;
      rig.apply(pose);
      const h = rig.pointInRoot("hips", [0, 0, 0], new Vector3());
      expect(h.x).toBeCloseTo(0.5, 5);
      expect(h.y).toBeCloseTo(KNIGHT.ankle + KNIGHT.shin + KNIGHT.thigh - 0.1, 5);
    });
  });

  it("builds masks over a joint and everything below it", () => {
    const rig = knightRig();
    const m = rig.mask(["shoulderR"], { children: true });
    for (const n of ["shoulderR", "upperArmR", "forearmR", "handR"]) expect(m[rig.id(n)]).toBe(1);
    for (const n of ["shoulderL", "chest", "thighR", "head"]) expect(m[rig.id(n)]).toBe(0);
    const both = unionMask(m, rig.mask(["shoulderL"], { children: true }));
    expect(both[rig.id("handL")]).toBe(1);
    expect(invertMask(m)[rig.id("handR")]).toBe(0);
  });
});

describe("pose maths", () => {
  it("lerps by mask and coverage so a layer only touches what it should", () => {
    const a = newPose(2);
    const b = newPose(2).fill(1);
    const out = newPose(2);
    const mask = new Float32Array([1, 0]);
    const cov = newCoverage(2).fill(1);
    cov[0] = 0;
    lerpPose(out, a, b, 0.5, mask, cov);
    expect(out[0]).toBe(0); // the first channel is not covered, so the layer does not touch it
    expect(out[1]).toBe(0.5); // the second is covered and its joint is in the mask
    expect(out[CHANNELS]).toBe(0); // the second joint is masked out
    cov[0] = 1;
    lerpPose(out, a, b, 0.5, mask, cov);
    expect(out[0]).toBe(0.5);
    expect(out[CHANNELS]).toBe(0);
  });
  it("adds with a weight", () => {
    const out = newPose(1).fill(1);
    addPose(out, newPose(1).fill(2), 0.25);
    expect(out[0]).toBeCloseTo(1.5, 6);
  });
});

describe("clips", () => {
  it("interpolates between keys, honouring each segment's ease, and holds before and after", () => {
    const keys = [
      { t: 0, v: 0, ease: "smooth" as const },
      { t: 1, v: 10, ease: "linear" as const },
      { t: 2, v: 0, ease: "snap" as const },
    ];
    expect(evaluateTrack(keys, -1)).toBe(0);
    expect(evaluateTrack(keys, 0.5)).toBeCloseTo(5, 6);
    expect(evaluateTrack(keys, 1)).toBe(10);
    expect(evaluateTrack(keys, 3)).toBe(0);
    // a snap ease gets most of the way almost at once
    expect(evaluateTrack(keys, 1.2)).toBeLessThan(10 * (1 - 0.6));
  });

  it("builds tracks only for what is keyed, in degrees, and refuses keys out of order or unknown joints", () => {
    const rig = knightRig();
    const clip = new ClipBuilder(rig, "t").key(0, { chest: { y: 0 } }).key(0.5, { chest: { y: 90 }, upperArmR: { x: 45 } }).build();
    const pose = newPose(rig.count);
    clip.sample(pose, 0.5);
    expect(pose[rig.id("chest") * CHANNELS + 1]).toBeCloseTo(Math.PI / 2, 5);
    expect(pose[rig.id("upperArmR") * CHANNELS]).toBeCloseTo(Math.PI / 4, 5);
    expect(clip.coverage[rig.id("chest") * CHANNELS + 1]).toBe(1);
    expect(clip.coverage[rig.id("head") * CHANNELS]).toBe(0);
    expect(() => new ClipBuilder(rig, "bad").key(0.5, { chest: { y: 1 } }).key(0.2, { chest: { y: 2 } })).toThrow();
    expect(() => new ClipBuilder(rig, "bad").key(0, { wing: { y: 1 } })).toThrow();
  });

  it("keeps the beats of a move in order when they are given", () => {
    const rig = knightRig();
    const clip = new ClipBuilder(rig, "t").phase("anticipation", 0).phase("strike", 0.12).phase("impact", 0.2).phase("followThrough", 0.3).phase("recovery", 0.4).key(0, { chest: { y: 0 } }).key(0.5, { chest: { y: 1 } }).build();
    const p = clip.phases!;
    expect(p.anticipation).toBeLessThan(p.strike);
    expect(p.strike).toBeLessThan(p.impact);
    expect(p.impact).toBeLessThan(p.followThrough);
    expect(p.followThrough).toBeLessThan(p.recovery);
  });

  it("loops without a seam: the value just before the end meets the value at the start", () => {
    const rig = knightRig();
    const clip = new ClipBuilder(rig, "loop").key(0, { head: { x: 0 } }).key(0.5, { head: { x: 20 } }).loop(1).build();
    const a = newPose(rig.count);
    const b = newPose(rig.count);
    clip.sample(a, 1 - 1e-4);
    clip.sample(b, 0);
    expect(poseDistance(a, b)).toBeLessThan(0.01);
    clip.sample(a, 1.25);
    clip.sample(b, 0.25);
    expect(poseDistance(a, b)).toBeLessThan(1e-5);
  });

  it("finds the events passed between two times, including across a loop's wrap", () => {
    const rig = knightRig();
    const clip = new ClipBuilder(rig, "steps").key(0, { head: { x: 0 } }).event(0.25, "stepL").event(0.75, "stepR").loop(1).build();
    expect(eventsBetween(clip, 0, 0.3).map((e) => e.name)).toEqual(["stepL"]);
    expect(eventsBetween(clip, 0.3, 0.7)).toEqual([]);
    expect(eventsBetween(clip, 0.7, 1.3).map((e) => e.name)).toEqual(["stepR", "stepL"]);
  });
});

function twoClips(rig: Rig) {
  const idle = new ClipBuilder(rig, "idle").key(0, { chest: { x: 0 }, head: { y: 0 } }).key(0.5, { chest: { x: 6 }, head: { y: 10 } }).loop(1).build();
  const run = new ClipBuilder(rig, "run").key(0, { chest: { x: 15 }, thighL: { x: -30 } }).key(0.2, { chest: { x: 18 }, thighL: { x: 40 } }).loop(0.4).build();
  return { idle, run };
}

describe("the pose blender", () => {
  const dt = 1 / 60;

  it("crossfades from one base to another without a pop, and ends on the new one", () => {
    const rig = knightRig();
    const { idle, run } = twoClips(rig);
    const b = new PoseBlender(rig);
    b.base(idle, { fade: 0 });
    for (let i = 0; i < 30; i++) b.update(dt);
    let last = new Float32Array(b.pose);
    b.base(run, { fade: 0.2 });
    let worst = 0;
    for (let i = 0; i < 20; i++) {
      b.update(dt);
      worst = Math.max(worst, poseDistance(last, b.pose));
      last = new Float32Array(b.pose);
    }
    // 30 degrees of thigh swing over 0.2 s is the whole fade; no single step may move more than a fraction of it.
    expect(worst).toBeLessThan(0.25);
    expect(b.playing("base")).toHaveLength(1);
    const target = newPose(rig.count);
    run.sample(target, b.playing("base")[0].time);
    expect(poseDistance(b.pose, target)).toBeLessThan(1e-4);
  });

  it("an interrupted crossfade carries on from where it was, with no jump", () => {
    const rig = knightRig();
    const { idle, run } = twoClips(rig);
    const hold = new ClipBuilder(rig, "hold").key(0, { chest: { x: -20 }, thighL: { x: 10 } }).loop(1).build();
    const b = new PoseBlender(rig);
    b.base(idle, { fade: 0 });
    b.update(dt);
    b.base(run, { fade: 0.3 });
    for (let i = 0; i < 6; i++) b.update(dt);
    const before = new Float32Array(b.pose);
    b.base(hold, { fade: 0.3 });
    b.update(dt);
    expect(poseDistance(before, b.pose)).toBeLessThan(0.08);
  });

  it("an action starts at zero influence, fades in, and fades out at its end", () => {
    const rig = knightRig();
    const { idle } = twoClips(rig);
    const slash = new ClipBuilder(rig, "slash").key(0, { upperArmR: { x: 0 } }).key(0.4, { upperArmR: { x: 120 } }).build();
    const b = new PoseBlender(rig);
    b.base(idle, { fade: 0 });
    b.update(dt);
    const rest = b.pose[rig.id("upperArmR") * CHANNELS + RX];
    const v = b.action(slash, { fade: 0.1 });
    b.update(dt);
    expect(Math.abs(b.pose[rig.id("upperArmR") * CHANNELS + RX] - rest)).toBeLessThan(0.1);
    for (let i = 0; i < 11; i++) b.update(dt);
    expect(v.weight).toBeGreaterThan(0.9);
    for (let i = 0; i < 40; i++) b.update(dt);
    expect(b.busy("action")).toBe(false);
    expect(Math.abs(b.pose[rig.id("upperArmR") * CHANNELS + RX] - rest)).toBeLessThan(1e-4);
  });

  it("an action with a mask and coverage leaves every other joint and channel alone", () => {
    const rig = knightRig();
    const { idle } = twoClips(rig);
    const mixed = new ClipBuilder(rig, "mixed").key(0, { upperArmR: { x: 90 }, thighL: { x: 40 } }).length(1).build();
    const b = new PoseBlender(rig);
    b.base(idle, { fade: 0 });
    b.update(dt);
    const before = new Float32Array(b.pose);
    b.action(mixed, { fade: 0, mask: rig.mask(["shoulderR"], { children: true }), hold: true });
    b.update(dt);
    expect(b.pose[rig.id("upperArmR") * CHANNELS + RX]).toBeCloseTo(Math.PI / 2, 4);
    expect(b.pose[rig.id("thighL") * CHANNELS + RX]).toBeCloseTo(before[rig.id("thighL") * CHANNELS + RX], 6);
    expect(b.pose[rig.id("upperArmL") * CHANNELS + RX]).toBeCloseTo(before[rig.id("upperArmL") * CHANNELS + RX], 6);
  });

  it("adds an additive layer on top of whatever is below", () => {
    const rig = knightRig();
    const { idle } = twoClips(rig);
    const lean = new ClipBuilder(rig, "lean").key(0, { spine: { z: 10 } }).length(1).build();
    const b = new PoseBlender(rig);
    b.base(idle, { fade: 0 });
    b.update(dt);
    const before = b.pose[rig.id("spine") * CHANNELS + 2];
    b.additive(lean, { fade: 0 });
    b.update(dt);
    expect(b.pose[rig.id("spine") * CHANNELS + 2] - before).toBeCloseTo((10 * Math.PI) / 180, 5);
  });

  it("freezes while time is scaled to zero (hit-stop) and moves slower at half speed", () => {
    const rig = knightRig();
    const { run } = twoClips(rig);
    const b = new PoseBlender(rig);
    b.base(run, { fade: 0 });
    b.update(dt);
    b.timeScale = 0;
    const frozen = new Float32Array(b.update(dt));
    for (let i = 0; i < 10; i++) b.update(dt);
    expect(poseDistance(frozen, b.pose)).toBe(0);
    b.timeScale = 0.5;
    const v = b.playing("base")[0];
    const t0 = v.time;
    for (let i = 0; i < 12; i++) b.update(dt);
    expect(v.time - t0).toBeCloseTo(12 * dt * 0.5, 6);
  });

  it("a driven action follows the time the simulation sets, and reports the events it crosses once", () => {
    const rig = knightRig();
    const { idle } = twoClips(rig);
    const swing = new ClipBuilder(rig, "swing").key(0, { chest: { y: 0 } }).key(0.5, { chest: { y: 60 } }).event(0.3, "impact").build();
    const b = new PoseBlender(rig);
    b.base(idle, { fade: 0 });
    const v = b.action(swing, { fade: 0, driven: true, hold: true });
    const seen: string[] = [];
    for (let f = 0; f <= 40; f++) {
      v.time = f / 60;
      b.update(dt);
      for (const e of b.events) seen.push(e.event.name);
    }
    expect(seen).toEqual(["impact"]);
    expect(b.pose[rig.id("chest") * CHANNELS + 1]).toBeCloseTo((60 * Math.PI) / 180 * (40 / 60 >= 0.5 ? 1 : (40 / 60) / 0.5), 1);
  });

  it("fires a loop's events on every pass, and a one-shot's only once", () => {
    const rig = knightRig();
    const steps = new ClipBuilder(rig, "steps").key(0, { head: { x: 0 } }).event(0.5, "step").loop(1).build();
    const once = new ClipBuilder(rig, "once").key(0, { head: { x: 0 } }).event(0.2, "ping").length(0.4).build();
    const b = new PoseBlender(rig);
    b.base(steps, { fade: 0 });
    b.action(once, { fade: 0 });
    let step = 0;
    let ping = 0;
    for (let i = 0; i < 180; i++) {
      b.update(dt);
      for (const e of b.events) {
        if (e.event.name === "step") step++;
        if (e.event.name === "ping") ping++;
      }
    }
    expect(step).toBe(3);
    expect(ping).toBe(1);
  });

  it("plays a procedural source like any other", () => {
    const rig = knightRig();
    const slots = slotsOf(rig, ["spine"]);
    const wobble = new ProceduralSource("wobble", 1, true, rig.count, slots, (out, t) => {
      out[rig.id("spine") * CHANNELS + RX] = Math.sin(t * Math.PI * 2) * 0.1;
    });
    const b = new PoseBlender(rig);
    b.base(wobble, { fade: 0 });
    for (let i = 0; i < 15; i++) b.update(dt);
    expect(b.pose[rig.id("spine") * CHANNELS + RX]).toBeGreaterThan(0.05);
  });

  it("keeps Clip as the class a built clip is", () => {
    const rig = knightRig();
    expect(new ClipBuilder(rig, "x").key(0, { head: { x: 1 } }).build()).toBeInstanceOf(Clip);
  });
});
