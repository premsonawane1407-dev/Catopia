import { describe, expect, it } from "vitest";
import { RUN_SPEED_PX, WALK_SPEED_PX } from "../cat/clips";
import type { Interactable } from "./interactions";
import { createPlayer, stepPlayer, type SimEnv, type SimInput } from "./player-sim";

const UPP = 0.0155;
const idle: SimInput = { dt: 1 / 60, move: null, target: null, interact: false };
const gate: Interactable = { id: "gate", x: 0, z: 0, radius: 1.5, label: "Take the path", verb: "travel", approach: { x: 0, z: 0 }, facing: 0, travel: { map: "meowshore-beach", x: 3, z: 4, direction: 6 } };
const env: SimEnv = { unitsPerPx: UPP, motion: true, params: { walkSpeed: WALK_SPEED_PX * UPP, runSpeed: RUN_SPEED_PX * UPP, radius: 8 * UPP }, colliders: [], bounds: { minX: -9, maxX: 9, minZ: -9, maxZ: 9 }, interactables: [gate] };

describe("taking a way out", () => {
  it("offers the way when the cat stands at it, and takes it at once on the press, without walking or sitting", () => {
    const p = createPlayer(0, 0.2);
    for (let i = 0; i < 10; i++) stepPlayer(p, idle, env);
    expect(p.prompt?.id).toBe("gate");
    expect(p.travel).toBeNull();
    stepPlayer(p, { ...idle, interact: true }, env);
    expect(p.travel).toEqual({ map: "meowshore-beach", x: 3, z: 4, direction: 6 });
    // It is a request for the world to read, not a pose: the cat did not start settling or walking anywhere.
    expect(p.pending).toBeNull();
    expect(p.rest).toBeNull();
  });

  it("does nothing when the cat is not at the way out", () => {
    const p = createPlayer(5, 5);
    stepPlayer(p, { ...idle, interact: true }, env);
    expect(p.travel).toBeNull();
  });
});
