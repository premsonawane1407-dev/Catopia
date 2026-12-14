import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { ArmIK } from "./arm-ik";
import { humanoidSpec } from "./humanoid";
import { newPose } from "./pose";
import { KNIGHT } from "./proportions";
import { Rig } from "./rig";
import { SwordPath, bladeOf, newTarget, swordRotation, type SwordKey } from "./sword-path";

const rig = () => new Rig(humanoidSpec(KNIGHT));

function solveFor(grip: [number, number, number], yaw: number, pitch: number, roll: number) {
  const r = rig();
  const ik = new ArmIK(r, "R");
  const pose = newPose(r.count);
  const target = { grip: new Vector3(...grip), rot: swordRotation(yaw, pitch, roll) };
  const s = ik.solve(pose, target);
  r.apply(pose);
  const gripOut = new Vector3();
  const rotOut = new Quaternion();
  ik.swordFrame(gripOut, rotOut);
  return { s, gripOut, rotOut, target, ik };
}

describe("sword orientation", () => {
  it("points the blade where yaw and pitch say", () => {
    const fwd = bladeOf(swordRotation(0, 0, 0));
    expect(fwd.z).toBeCloseTo(1, 5);
    const up = bladeOf(swordRotation(0, 90, 0));
    expect(up.y).toBeCloseTo(1, 5);
    const left = bladeOf(swordRotation(90, 0, 0));
    expect(left.x).toBeCloseTo(1, 5);
    const down = bladeOf(swordRotation(20, -90, 0));
    expect(down.y).toBeCloseTo(-1, 5);
  });

  it("rolls the flat about the blade: at 0 it faces his left, at 90 it faces up", () => {
    const flat = (roll: number) => new Vector3(0, 0, 1).applyQuaternion(swordRotation(0, 0, roll));
    expect(flat(0).x).toBeCloseTo(1, 5);
    expect(flat(90).y).toBeCloseTo(1, 5);
  });
});

describe("the arm solve", () => {
  const cases: { name: string; grip: [number, number, number]; yaw: number; pitch: number; roll: number }[] = [
    { name: "guard, blade forward and up", grip: [-0.3, 1.0, 0.3], yaw: 10, pitch: 30, roll: 0 },
    { name: "raised over the right shoulder", grip: [-0.35, 1.5, -0.05], yaw: -20, pitch: 65, roll: 20 },
    { name: "across the body, low left", grip: [-0.02, 0.95, 0.36], yaw: 40, pitch: -15, roll: 80 },
    { name: "thrust, arm nearly straight ahead", grip: [-0.15, 1.15, 0.42], yaw: 0, pitch: 0, roll: 0 },
    { name: "wide sweep to the right", grip: [-0.55, 1.1, 0.2], yaw: -70, pitch: 5, roll: 90 },
    { name: "held point-down at his side", grip: [-0.3, 0.8, 0.12], yaw: 5, pitch: -80, roll: 0 },
  ];
  for (const c of cases) {
    it(`puts the grip and blade on target: ${c.name}`, () => {
      const { s, gripOut, rotOut, target } = solveFor(c.grip, c.yaw, c.pitch, c.roll);
      expect(s.miss).toBeLessThan(1e-4);
      expect(gripOut.distanceTo(target.grip)).toBeLessThan(2e-3);
      expect(rotOut.angleTo(target.rot) / (Math.PI / 180)).toBeLessThan(0.3);
      expect(s.elbow).toBeGreaterThanOrEqual(0);
    });
  }

  it("keeps the wrist inside what a hand can do for ordinary sword poses", () => {
    for (const c of cases) {
      const { s } = solveFor(c.grip, c.yaw, c.pitch, c.roll);
      expect(Math.abs(s.wrist[0]), c.name).toBeLessThan(110);
      expect(Math.abs(s.wrist[2]), c.name).toBeLessThan(75);
    }
  });

  it("reaches as far as it can when the target is too far, with the grip short of it and the elbow straight", () => {
    const { s } = solveFor([-0.3, 1.2, 2.5], 0, 0, 0);
    expect(s.miss).toBeGreaterThan(1);
    expect(s.stretch).toBeCloseTo(1, 2);
    expect(s.elbow).toBeLessThan(5);
  });
});

describe("the sword path", () => {
  const keys: SwordKey[] = [
    { f: 0, grip: [-0.3, 1.0, 0.3], yaw: 0, pitch: 30, roll: 0 },
    { f: 6, grip: [-0.4, 1.5, 0.0], yaw: -30, pitch: 70, roll: 0, ease: "out" },
    { f: 12, grip: [0.2, 0.9, 0.5], yaw: 40, pitch: -10, roll: 60, ease: "smooth" },
    { f: 24, grip: [-0.3, 1.0, 0.3], yaw: 0, pitch: 30, roll: 0, ease: "smooth" },
  ];
  it("passes through each key at its frame", () => {
    const path = new SwordPath(keys);
    const t = newTarget();
    for (const k of keys) {
      path.sample(k.f, t);
      expect(t.grip.distanceTo(new Vector3(...k.grip))).toBeLessThan(1e-6);
      expect(t.rot.angleTo(swordRotation(k.yaw, k.pitch, k.roll))).toBeLessThan(1e-5);
    }
  });
  it("holds the first key before it and the last after it", () => {
    const path = new SwordPath(keys);
    const a = newTarget();
    const b = newTarget();
    path.sample(-5, a);
    path.sample(0, b);
    expect(a.grip.distanceTo(b.grip)).toBe(0);
    path.sample(24, a);
    path.sample(99, b);
    expect(a.grip.distanceTo(b.grip)).toBe(0);
  });
  it("moves smoothly: no frame-to-frame jump in the grip or the blade", () => {
    const path = new SwordPath(keys);
    const t = newTarget();
    let prev = new Vector3();
    let prevRot = new Quaternion();
    let worstGrip = 0;
    let worstRot = 0;
    for (let f = 0; f <= 24; f += 0.5) {
      path.sample(f, t);
      if (f > 0) {
        worstGrip = Math.max(worstGrip, t.grip.distanceTo(prev));
        worstRot = Math.max(worstRot, t.rot.angleTo(prevRot));
      }
      prev = t.grip.clone();
      prevRot = t.rot.clone();
    }
    expect(worstGrip).toBeLessThan(0.2);
    expect(worstRot).toBeLessThan(0.5);
  });
  it("rejects keys that run backwards", () => {
    expect(() => new SwordPath([keys[1], keys[0]])).toThrow();
  });
});
