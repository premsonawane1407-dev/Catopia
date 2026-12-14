import { describe, expect, it } from "vitest";
import type { Interactable } from "./interactions";
import { offeredInteractables, whenHolds } from "./offered";

const at = { x: 0, z: 0 };
const thing = (id: string, when?: Interactable["when"]): Interactable => ({ id, x: 0, z: 0, radius: 1, label: id, verb: "look", approach: at, facing: 0, when });

describe("story conditions on interactions", () => {
  it("hold when every wanted flag is set and no unwanted flag is", () => {
    expect(whenHolds(undefined, new Set())).toBe(true);
    expect(whenHolds({ flags: ["a"] }, new Set(["a"]))).toBe(true);
    expect(whenHolds({ flags: ["a"] }, new Set())).toBe(false);
    expect(whenHolds({ notFlags: ["a"] }, new Set())).toBe(true);
    expect(whenHolds({ notFlags: ["a"] }, new Set(["a"]))).toBe(false);
    expect(whenHolds({ flags: ["a", "b"], notFlags: ["c"] }, new Set(["a", "b"]))).toBe(true);
    expect(whenHolds({ flags: ["a", "b"], notFlags: ["c"] }, new Set(["a", "b", "c"]))).toBe(false);
  });

  it("offers the right ones before and after a flag, and never copies a list that has no conditions", () => {
    const plain = [thing("x"), thing("y")];
    expect(offeredInteractables(plain, new Set(["z"]))).toBe(plain);
    const list = [thing("old", { notFlags: ["done"] }), thing("new", { flags: ["done"] }), thing("always")];
    expect(offeredInteractables(list, new Set()).map((i) => i.id)).toEqual(["old", "always"]);
    expect(offeredInteractables(list, new Set(["done"])).map((i) => i.id)).toEqual(["new", "always"]);
  });

  it("reuses the answer for the very same flags (it is asked every frame) and works it out again for new ones", () => {
    const list = [thing("old", { notFlags: ["done"] })];
    const flags = new Set<string>();
    const first = offeredInteractables(list, flags);
    expect(offeredInteractables(list, flags)).toBe(first);
    expect(offeredInteractables(list, new Set(["done"]))).not.toBe(first);
  });
});
