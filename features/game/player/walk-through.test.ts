// A way out the cat walks through (a doorway, the end of a road): stepping into it, heading toward it, takes the cat through with
// nothing to press, and arriving never sends it straight back.
import { describe, expect, it } from "vitest";
import { directionHeading, RUN_SPEED_PX, WALK_SPEED_PX } from "../cat/clips";
import type { Interactable } from "./interactions";
import { WALK_IN_DISTANCE, createPlayer, stepPlayer, type PlayerState, type SimEnv, type SimInput } from "./player-sim";

const UPP = 0.0155;
const DT = 1 / 60;
const BOUNDS = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };

/** A doorway at the origin that is walked through when the cat is within `walk` units of it (0.6 by default), or only pressed for when `walk` is null. */
function doorway(walk: number | null = 0.6): Interactable {
  return {
    id: "door",
    x: 0,
    z: 0,
    radius: 1.5,
    label: "Go in",
    verb: "travel",
    approach: { x: 0, z: 0 },
    facing: 0,
    travel: { map: "inside", x: 0, z: 5, direction: 4, ...(walk === null ? {} : { walk }) },
  };
}

const envWith = (interactables: Interactable[]): SimEnv => ({
  unitsPerPx: UPP,
  motion: true,
  params: { walkSpeed: WALK_SPEED_PX * UPP, runSpeed: RUN_SPEED_PX * UPP, radius: 8 * UPP },
  colliders: [],
  bounds: BOUNDS,
  interactables,
});
const push = (x: number, z: number): SimInput => ({ dt: DT, move: { x, z, gait: "walk" }, target: null, interact: false });
const still: SimInput = { dt: DT, move: null, target: null, interact: false };

/** Steps the cat for up to `seconds`, stopping the moment it asks to take a way. Returns the seconds it took, or null. */
function run(s: PlayerState, env: SimEnv, input: SimInput, seconds: number): number | null {
  for (let t = 0; t < seconds; t += DT) {
    stepPlayer(s, input, env);
    if (s.travel) return t;
  }
  return null;
}

describe("a way that is walked through", () => {
  const env = envWith([doorway()]);

  it("takes the cat when it walks into the doorway", () => {
    const s = createPlayer(0, 3, 4, 0, env.interactables);
    const took = run(s, env, push(0, -1), 8);
    expect(took).not.toBeNull();
    expect(s.travel).toEqual(doorway().travel);
    // It was taken at the doorway, not before it.
    expect(Math.hypot(s.motion.x, s.motion.z)).toBeLessThanOrEqual(0.6);
  });

  it("does not take a cat that walks past it in the street (outside the doorway's small reach)", () => {
    const s = createPlayer(-4, 1.2, 2, 0, env.interactables);
    expect(run(s, env, push(1, 0), 9)).toBeNull();
    // ...and it really did walk past it.
    expect(s.motion.x).toBeGreaterThan(1.5);
  });

  it("does not take a cat that is standing in the doorway", () => {
    const s = createPlayer(0, 0.3, 0, 0);
    expect(run(s, env, still, 3)).toBeNull();
  });

  it("does not take a cat that is walking away from it", () => {
    const s = createPlayer(0, 0.3, 0, 0);
    expect(run(s, env, push(0, 1), 2)).toBeNull();
  });

  it("is still offered as a prompt, and pressing the button still takes the way", () => {
    const s = createPlayer(0, 1.4, 0, 0, env.interactables);
    // Stand just outside the doorway's reach but inside its prompt.
    stepPlayer(s, still, env);
    expect(s.prompt?.id).toBe("door");
    stepPlayer(s, { ...still, interact: true }, env);
    expect(s.travel).toEqual(doorway().travel);
  });
});

describe("arriving through a way", () => {
  const env = envWith([doorway()]);

  it("does not send a cat straight back out of the way it arrived inside", () => {
    const s = createPlayer(0, 0.3, 0, 0, env.interactables);
    expect(s.disarmed.has("door")).toBe(true);
    // Walking toward the doorway's middle while still inside it does nothing: the way is shut.
    expect(run(s, env, push(0, -1), 1)).toBeNull();
  });

  it("opens the way again once the cat has stepped out of it", () => {
    const s = createPlayer(0, 0.3, 0, 0, env.interactables);
    expect(run(s, env, push(0, 1), 2)).toBeNull();
    expect(s.disarmed.has("door")).toBe(false);
    // Now it walks back in, and is taken.
    expect(run(s, env, push(0, -1), 6)).not.toBeNull();
  });

  it("does not shut a way the cat arrives outside of", () => {
    const s = createPlayer(0, 2, 4, 0, env.interactables);
    expect(s.disarmed.size).toBe(0);
  });

  it("walks a few steps on into the new place when it walked in, in the direction it faces", () => {
    const direction = 4;
    const s = createPlayer(10, 10, direction, 0, [], WALK_IN_DISTANCE);
    expect(s.autoWalk).not.toBeNull();
    const heading = directionHeading(direction);
    for (let t = 0; t < 6; t += DT) stepPlayer(s, still, envWith([]));
    // (a walk to a spot ends within a small arrive radius of it)
    expect(Math.abs(s.motion.x - (10 + Math.sin(heading) * WALK_IN_DISTANCE))).toBeLessThan(0.1);
    expect(Math.abs(s.motion.z - (10 + Math.cos(heading) * WALK_IN_DISTANCE))).toBeLessThan(0.1);
    expect(s.autoWalk).toBeNull();
  });

  it("does not walk on at all when it did not arrive on foot", () => {
    const s = createPlayer(10, 10, 4, 0, []);
    expect(s.autoWalk).toBeNull();
  });

  it("is not sent back by its own walk on into the place, even from inside the way it arrived at", () => {
    const s = createPlayer(0, 0.3, 0, 0, env.interactables, WALK_IN_DISTANCE);
    expect(run(s, env, still, 6)).toBeNull();
  });
});

describe("a way without a walk radius", () => {
  it("is taken only with the button, even when the cat walks straight into it", () => {
    const env = envWith([doorway(null)]);
    const s = createPlayer(0, 3, 4, 0, env.interactables);
    // Walk up to it (about four seconds from here) and into its middle: nothing happens.
    expect(run(s, env, push(0, -1), 4.2)).toBeNull();
    expect(Math.hypot(s.motion.x, s.motion.z)).toBeLessThan(0.6);
    // Let the cat settle, and the button takes it.
    for (let i = 0; i < 20; i++) stepPlayer(s, still, env);
    expect(s.prompt?.id).toBe("door");
    stepPlayer(s, { ...still, interact: true }, env);
    expect(s.travel).not.toBeNull();
  });
});
