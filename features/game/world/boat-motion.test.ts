import { describe, expect, it } from "vitest";
import { ROWBOAT, headingOf, hullClear, nearMooring, stepBoat, turnBetween, type BoatState, type Passable } from "./boat-motion";

const open: Passable = () => true;
const start: BoatState = { x: 0, z: 0, heading: 0, speed: 0 };
const run = (s: BoatState, steer: { x: number; z: number } | null, seconds: number, passable: Passable = open) => {
  let b = s;
  for (let t = 0; t < seconds; t += 1 / 60) b = stepBoat(b, steer, 1 / 60, ROWBOAT, passable);
  return b;
};

describe("rowing", () => {
  it("reads a push as a heading: along +x is 0, away from the camera (-z) is a quarter turn", () => {
    expect(headingOf({ x: 1, z: 0 })).toBeCloseTo(0, 9);
    expect(headingOf({ x: 0, z: -1 })).toBeCloseTo(Math.PI / 2, 9);
    expect(Math.abs(headingOf({ x: -1, z: 0 }))).toBeCloseTo(Math.PI, 9);
  });

  it("turns the short way round, never the long way", () => {
    expect(turnBetween(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 9);
    expect(turnBetween(0.1, -0.1)).toBeCloseTo(-0.2, 9);
    expect(turnBetween(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 9);
    expect(Math.abs(turnBetween(3, -3))).toBeLessThan(0.3);
  });

  it("speeds up gradually to a rowing pace and no faster, going where it points", () => {
    const early = run(start, { x: 1, z: 0 }, 0.5);
    expect(early.speed).toBeGreaterThan(0.3);
    expect(early.speed).toBeLessThan(ROWBOAT.maxSpeed);
    const long = run(start, { x: 1, z: 0 }, 6);
    expect(long.speed).toBeCloseTo(ROWBOAT.maxSpeed, 5);
    expect(long.x).toBeGreaterThan(8);
    expect(Math.abs(long.z)).toBeLessThan(0.01);
  });

  it("swings the bow round at the turn rate, and pulls less hard while it is still turning", () => {
    const turning = stepBoat({ ...start, speed: 2 }, { x: 0, z: -1 }, 0.1, ROWBOAT, open);
    expect(turning.heading).toBeCloseTo(ROWBOAT.turnRate * 0.1, 9);
    const settled = run(start, { x: 0, z: -1 }, 3);
    expect(settled.heading).toBeCloseTo(Math.PI / 2, 5);
    expect(settled.z).toBeLessThan(-5);
    // Rowing across the line is slower than rowing along it.
    const across = stepBoat({ ...start, heading: Math.PI / 2, speed: 2.8 }, { x: 1, z: 0 }, 0.5, ROWBOAT, open);
    expect(across.speed).toBeLessThan(2.8);
  });

  it("firm pushes only: a whisper of stick does nothing, and a half push is a gentler pace", () => {
    expect(run(start, { x: 0.1, z: 0 }, 2).speed).toBe(0);
    const half = run(start, { x: 0.6, z: 0 }, 6);
    expect(half.speed).toBeCloseTo(ROWBOAT.maxSpeed * 0.6, 5);
  });

  it("glides to a stop when let go, and stays put", () => {
    const going = run(start, { x: 1, z: 0 }, 4);
    const gliding = run(going, null, 0.5);
    expect(gliding.speed).toBeGreaterThan(0);
    expect(gliding.speed).toBeLessThan(going.speed);
    const stopped = run(going, null, 5);
    expect(stopped.speed).toBe(0);
    expect(run(stopped, null, 3)).toEqual(stopped);
  });

  it("never goes where the hull would not float: it stops at a wall of land, bow first", () => {
    const wall = (x: number) => x < 5;
    const b = run(start, { x: 1, z: 0 }, 10, wall);
    expect(hullClear(b.x, b.z, b.heading, ROWBOAT.reach, wall)).toBe(true);
    expect(b.x).toBeGreaterThan(3.5);
    expect(b.x).toBeLessThan(5 - ROWBOAT.reach + 0.05);
    expect(b.speed).toBeLessThan(0.1);
  });

  it("slides along a shore instead of sticking to it", () => {
    // The water is the strip z > -1; the boat heads up and to the right, into the bank.
    const bank = (_x: number, z: number) => z > -1;
    const b = run({ x: 0, z: 0, heading: Math.PI / 4, speed: 0 }, { x: 1, z: -1 }, 5, bank);
    expect(b.x).toBeGreaterThan(3);
    expect(b.z).toBeGreaterThan(-1 + ROWBOAT.reach * Math.sin(Math.PI / 4) - 0.2);
  });

  it("checks the stern and the bow as well as the middle", () => {
    const onlyMiddle = (x: number) => Math.abs(x) < 0.1;
    expect(hullClear(0, 0, 0, ROWBOAT.reach, onlyMiddle)).toBe(false);
    expect(hullClear(0, 0, 0, ROWBOAT.reach, open)).toBe(true);
  });

  it("knows when it is close enough to the pier to tie up", () => {
    expect(nearMooring({ x: 30, z: -16 }, { x: 31, z: -16.5 })).toBe(true);
    expect(nearMooring({ x: 20, z: -16 }, { x: 31, z: -16.5 })).toBe(false);
    expect(nearMooring({ x: 28, z: -16.5 }, { x: 31, z: -16.5 }, 2)).toBe(false);
  });
});
