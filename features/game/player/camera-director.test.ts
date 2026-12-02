import { describe, expect, it } from "vitest";
import { followTarget, stepFollow } from "./follow-camera";
import { CLIMB_RATE, HOLD_SECONDS, LIMITS, NEUTRAL, SHOTS, createDirector, pickSituation, stepDirector, trackClimb, wantedShot, zoneWeight, type CameraZone, type Situation } from "./camera-director";

const calm = { mode: "idle", speaking: false, fishing: false, riding: false };
const at = { x: 0, z: 0 };
const run = (d: ReturnType<typeof createDirector>, input: Omit<Parameters<typeof pickSituation>[0], "climbing">, seconds: number, zones: CameraZone[] = []) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepDirector(d, input, zones, at, 1 / 60, true);
  return d.shown;
};

describe("which situation the cat is in", () => {
  const pick = (over: Partial<Parameters<typeof pickSituation>[0]>) => pickSituation({ ...calm, climbing: 0, ...over });
  it("reads the most specific one first: a boat over a fishing line over words over resting over speed", () => {
    expect(pick({ riding: true, fishing: true, speaking: true, mode: "sleep" })).toBe("ride");
    expect(pick({ fishing: true, speaking: true })).toBe("fish");
    expect(pick({ speaking: true, mode: "sit" })).toBe("look");
    expect(pick({ mode: "sleep" })).toBe("sleep");
    expect(pick({ mode: "sit" })).toBe("rest");
    expect(pick({ mode: "emote" })).toBe("emote");
    expect(pick({ mode: "run" })).toBe("run");
    expect(pick({ mode: "walk" })).toBe("explore");
    expect(pick({ mode: "idle" })).toBe("explore");
  });

  it("calls a steady rise or fall of the floor a climb, but only while walking or running", () => {
    expect(pick({ mode: "walk", climbing: CLIMB_RATE * 2 })).toBe("climb");
    expect(pick({ mode: "run", climbing: -CLIMB_RATE * 2 })).toBe("climb");
    expect(pick({ mode: "walk", climbing: CLIMB_RATE * 0.5 })).toBe("explore");
    expect(pick({ mode: "idle", climbing: 1 })).toBe("explore");
  });

  it("tracks a stair's treads as one steady climb, and ignores a jump", () => {
    const d = createDirector();
    let lift = 3;
    trackClimb(d, lift, false, 1 / 60);
    for (let i = 0; i < 90; i++) {
      // a tread of 0.125 every third of a second, like walking a stair
      if (i % 20 === 0) lift += 0.125;
      trackClimb(d, lift, false, 1 / 60);
    }
    expect(d.climbing).toBeGreaterThan(CLIMB_RATE);
    const j = createDirector();
    trackClimb(j, 0, false, 1 / 60);
    for (let i = 0; i < 30; i++) trackClimb(j, Math.sin((i / 30) * Math.PI) * 0.6, true, 1 / 60);
    expect(Math.abs(j.climbing)).toBeLessThan(0.01);
  });
});

describe("the shots", () => {
  it("are small and inside the limits, so the cat is always on screen and the picture never tips over", () => {
    for (const [name, s] of Object.entries(SHOTS)) {
      expect(Math.abs(s.pitch), name).toBeLessThanOrEqual(LIMITS.pitch);
      expect(Math.abs(s.height), name).toBeLessThanOrEqual(LIMITS.height);
      expect(Math.abs(s.bias.x) + Math.abs(s.bias.z), name).toBeLessThanOrEqual(LIMITS.bias);
      expect(s.ahead, name).toBeLessThanOrEqual(LIMITS.aheadMax);
      expect(s.tau, name).toBeGreaterThanOrEqual(LIMITS.tauMin);
      expect(s.tau, name).toBeLessThanOrEqual(LIMITS.tauMax);
    }
  });

  it("say what each situation feels like: running leads further and follows looser, resting settles low and slow, fishing looks past the cat", () => {
    expect(SHOTS.run.ahead).toBeGreaterThan(NEUTRAL.ahead);
    expect(SHOTS.run.tau).toBeGreaterThan(NEUTRAL.tau);
    expect(SHOTS.rest.pitch).toBeLessThan(0);
    expect(SHOTS.sleep.tau).toBeGreaterThan(SHOTS.rest.tau);
    expect(SHOTS.fish.bias.z).toBeLessThan(0);
    expect(SHOTS.look.bias.z).toBeGreaterThan(0);
    expect(SHOTS.climb.pitch).toBeGreaterThan(0);
  });
});

describe("zones", () => {
  const zone: CameraZone = { id: "z", rect: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 }, shot: { pitch: 4, bias: { z: -1 } }, margin: 2 };

  it("fade in smoothly from the edge, with no step anywhere", () => {
    expect(zoneWeight(zone, -1, 5)).toBe(0);
    expect(zoneWeight(zone, 0, 5)).toBe(0);
    expect(zoneWeight(zone, 5, 5)).toBe(1);
    let prev = 0;
    for (let x = 0; x <= 2.05; x += 0.05) {
      const w = zoneWeight(zone, x, 5);
      expect(w).toBeGreaterThanOrEqual(prev);
      expect(w - prev).toBeLessThan(0.1);
      prev = w;
    }
  });

  it("add to the situation's shot in proportion, and are clamped to the limits", () => {
    const inside = wantedShot("explore", [zone], 5, 5);
    expect(inside.pitch).toBeCloseTo(4, 9);
    expect(inside.bias.z).toBeCloseTo(-1, 9);
    expect(wantedShot("explore", [zone], 20, 20)).toEqual(SHOTS.explore);
    const huge: CameraZone = { ...zone, shot: { pitch: 9, height: 0.8, ahead: 1.5, bias: { z: 1.8 }, tau: 1 } };
    const w = wantedShot("climb", [huge, huge, huge], 5, 5);
    expect(w.pitch).toBe(LIMITS.pitch);
    expect(w.ahead).toBeLessThanOrEqual(LIMITS.aheadMax);
    expect(w.tau).toBeLessThanOrEqual(LIMITS.tauMax);
    expect(Math.abs(w.bias.z)).toBeLessThanOrEqual(LIMITS.bias);
  });
});

describe("the director over time", () => {
  it("eases to a new shot rather than cutting to it, and arrives", () => {
    const d = createDirector();
    run(d, { ...calm, mode: "sit" }, 0.2);
    expect(d.situation).toBe("explore"); // not yet: the situation has to hold
    const early = run(d, { ...calm, mode: "sit" }, 0.4).pitch;
    expect(early).toBeLessThan(0);
    expect(early).toBeGreaterThan(SHOTS.rest.pitch);
    expect(run(d, { ...calm, mode: "sit" }, 6).pitch).toBeCloseTo(SHOTS.rest.pitch, 1);
  });

  it("waits for a situation to hold before answering it, so a flicker between two does nothing", () => {
    const d = createDirector();
    for (let i = 0; i < 40; i++) {
      stepDirector(d, { ...calm, mode: i % 2 ? "run" : "walk" }, [], at, 1 / 60, true);
    }
    expect(d.situation).toBe("explore");
    expect(HOLD_SECONDS).toBeGreaterThan(0.1);
    run(d, { ...calm, mode: "run" }, 0.5);
    expect(d.situation).toBe("run");
  });

  it("answers a fishing line, a boat and a conversation at once", () => {
    const d = createDirector();
    stepDirector(d, { ...calm, fishing: true }, [], at, 1 / 60, true);
    expect(d.situation).toBe("fish");
    stepDirector(d, { ...calm, speaking: true }, [], at, 1 / 60, true);
    expect(d.situation).toBe("look");
  });

  it("gives the same shots at any frame rate", () => {
    const a = createDirector();
    const b = createDirector();
    for (let t = 0; t < 2; t += 1 / 30) stepDirector(a, { ...calm, mode: "sleep" }, [], at, 1 / 30, true);
    for (let t = 0; t < 2; t += 1 / 120) stepDirector(b, { ...calm, mode: "sleep" }, [], at, 1 / 120, true);
    expect(a.shown.pitch).toBeCloseTo(b.shown.pitch, 1);
    expect(a.shown.tau).toBeCloseTo(b.shown.tau, 1);
  });

  it("is switched off with reduced motion: always the plain camera, at once", () => {
    const d = createDirector();
    const s = stepDirector(d, { ...calm, mode: "sleep", fishing: true }, [], at, 1 / 60, false);
    expect(s).toEqual(NEUTRAL);
    expect(d.situation).toBe("explore" as Situation);
  });
});

describe("what the follow does with a shot", () => {
  const bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
  const cat = { x: 0, z: 0, vx: 2, vz: 0 };
  it("looks further ahead with more look-ahead, none with none, and is moved by the bias", () => {
    const plain = followTarget(cat, true, bounds).x;
    expect(followTarget(cat, true, bounds, 1.9).x).toBeGreaterThan(plain);
    expect(followTarget(cat, true, bounds, 0).x).toBe(0);
    expect(followTarget({ ...cat, vx: 0 }, true, bounds, 1, { x: 0, z: 0.5 }).z).toBeCloseTo(0.5, 9);
    // The plain camera (reduced motion) never leads.
    expect(followTarget(cat, false, bounds, 2).x).toBe(0);
  });

  it("follows more slowly with a larger time constant", () => {
    const quick = stepFollow({ x: 0, z: 0 }, { x: 1, z: 0 }, 0.1, true, 0.2).x;
    const slow = stepFollow({ x: 0, z: 0 }, { x: 1, z: 0 }, 0.1, true, 1.0).x;
    expect(quick).toBeGreaterThan(slow);
  });
});
