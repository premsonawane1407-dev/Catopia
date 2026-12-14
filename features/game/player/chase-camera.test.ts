import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import type { Collider } from "./colliders";
import { MAX_PITCH_AGAINST_WALL, chaseAt, chasePose, chasePoseWithin, chaseWeight, clearAlong, runOf, type ChaseZone } from "./chase-camera";

const zone: ChaseZone = { id: "inside", rect: { minX: 0, maxX: 20, minZ: -40, maxZ: 0 }, margin: 4, fov: 54, catScreen: 0.15, pitch: 7, catY: -0.5, interior: 1 };
const input = { focus: [10, 0.33, -20] as [number, number, number], zone, unitsPerPx: 0.0194, deviceHeight: 720, spritePx: 48 };

describe("where the third-person camera applies", () => {
  it("is nothing outside a zone, everything well inside it, and eases in between", () => {
    expect(chaseWeight(zone, -3, -20)).toBe(0);
    expect(chaseWeight(zone, 10, -20)).toBe(1);
    const a = chaseWeight(zone, 10, -0.5);
    const b = chaseWeight(zone, 10, -2);
    const c = chaseWeight(zone, 10, -3.9);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
    expect(c).toBeLessThanOrEqual(1);
  });

  it("picks the zone that holds the cat most firmly", () => {
    const other: ChaseZone = { ...zone, id: "other", rect: { minX: 8, maxX: 30, minZ: -40, maxZ: 5 } };
    expect(chaseAt([zone, other], 25, -20).zone?.id).toBe("other");
    expect(chaseAt([zone, other], 10, -20).weight).toBe(1);
    expect(chaseAt([zone], 99, 99)).toEqual({ zone: null, weight: 0 });
  });
});

describe("the third-person pose", () => {
  it("stands low behind the cat (toward the south), looking north and a little down", () => {
    const pose = chasePose(input);
    expect(pose.position[2]).toBeGreaterThan(input.focus[2] + 2);
    expect(pose.position[1]).toBeGreaterThan(input.focus[1]);
    expect(pose.position[1]).toBeLessThan(input.focus[1] + 4);
    expect(pose.forward[2]).toBeLessThan(-0.95);
    expect(pose.forward[1]).toBeLessThan(0);
    expect(pose.position[0]).toBeCloseTo(input.focus[0], 6);
  });

  it("is at the depth that makes a sprite pixel a whole number of screen pixels", () => {
    for (const deviceHeight of [540, 720, 1080, 1440]) {
      const pose = chasePose({ ...input, deviceHeight });
      const tanHalf = Math.tan((zone.fov * Math.PI) / 360);
      const pixels = (input.unitsPerPx * deviceHeight) / (2 * pose.depth * tanHalf);
      expect(Number.isInteger(pose.scale)).toBe(true);
      expect(pixels).toBeCloseTo(pose.scale, 6);
      expect(pose.scale).toBeGreaterThanOrEqual(1);
    }
  });

  it("puts the cat where the zone says on the screen", () => {
    const pose = chasePose(input);
    const camera = new PerspectiveCamera(zone.fov, 16 / 9, 0.1, 120);
    camera.position.set(...pose.position);
    camera.lookAt(new Vector3(...pose.position).add(new Vector3(...pose.forward)));
    camera.updateMatrixWorld();
    const ndc = new Vector3(...input.focus).project(camera);
    expect(ndc.x).toBeCloseTo(0, 5);
    expect(ndc.y).toBeCloseTo(zone.catY, 3);
  });
});

describe("walls behind the cat", () => {
  const wall: Collider = { kind: "box", id: "wall", x: 10, z: -16, hx: 8, hz: 0.5, height: 13 };
  const from = { x: 10, z: -20 };

  it("leave the way clear when nothing is in it, or what is in it is low or beyond the camera", () => {
    expect(clearAlong(from, { x: 10, z: -16 }, [], 3)).toBe(1);
    expect(clearAlong(from, { x: 10, z: -16 }, [{ ...wall, height: 1.2 }], 3)).toBe(1);
    expect(clearAlong(from, { x: 10, z: -16 }, [{ ...wall, z: -5 }], 3)).toBe(1);
  });

  it("stop the camera in front of a wall that is in the way, a margin short of it", () => {
    const t = clearAlong(from, { x: 10, z: -10 }, [wall], 3, 0.45);
    // the wall's near face is 3.5 behind the cat on a 10-long run, less the margin
    expect(t).toBeCloseTo((3.5 - 0.45) / 10, 6);
    expect(clearAlong(from, { x: 10, z: -10 }, [{ kind: "circle", id: "pier", x: 10, z: -15, r: 0.7, height: 9 }], 3, 0)).toBeCloseTo(4.3 / 10, 6);
  });
});

describe("a camera backed against a wall", () => {
  it("rises and looks down, keeping its distance, so the cat does not swell", () => {
    const usual = chasePose(input);
    const free = runOf(usual, input.focus) * 0.8;
    const pose = chasePoseWithin(input, free);
    expect(pose.pitchDeg).toBeGreaterThan(zone.pitch);
    expect(pose.pitchDeg).toBeLessThan(MAX_PITCH_AGAINST_WALL);
    expect(runOf(pose, input.focus)).toBeLessThanOrEqual(free + 1e-6);
    expect(pose.depth).toBeCloseTo(usual.depth, 6);
    expect(pose.scale).toBe(usual.scale);
    // and no steeper than it had to be: one step less steep would not have fitted
    const lesser = chasePose({ ...input, zone: { ...input.zone, pitch: pose.pitchDeg - 2 } });
    expect(runOf(lesser, input.focus)).toBeGreaterThan(free);
  });

  it("reaches the steepest look exactly, whatever the zone's own pitch (not stopping a step short of it)", () => {
    for (const pitch of [6, 7, 8, 9.5]) {
      const tilted = { ...input, zone: { ...zone, pitch } };
      const pose = chasePoseWithin(tilted, runOf(chasePose(tilted), input.focus) * 0.1);
      expect(pose.pitchDeg).toBeCloseTo(MAX_PITCH_AGAINST_WALL, 6);
    }
  });

  it("comes in toward the cat only when even the steepest look does not fit", () => {
    const usual = chasePose(input);
    const pose = chasePoseWithin(input, runOf(usual, input.focus) * 0.1);
    expect(pose.pitchDeg).toBeCloseTo(MAX_PITCH_AGAINST_WALL, 6);
    expect(pose.depth).toBeLessThan(usual.depth);
    expect(chasePoseWithin(input, 1e6).position).toEqual(usual.position);
  });
});
