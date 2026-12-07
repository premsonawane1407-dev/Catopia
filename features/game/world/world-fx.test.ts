import { describe, expect, it } from "vitest";
import { createWorldFx, setWorldFlags } from "./world-fx";

describe("the world's effects", () => {
  it("starts with nothing going on", () => {
    expect(createWorldFx()).toMatchObject({ fishing: { active: false, phase: "idle" }, crumbs: null, rideRequest: null, ride: null });
    expect(createWorldFx().flags.size).toBe(0);
  });

  it("keeps the story flags in step with the player's progress: each call replaces them, it does not add to them", () => {
    const fx = createWorldFx();
    setWorldFlags(fx, ["met-biscuit", "whispered-to-kitten"]);
    expect(fx.flags.has("whispered-to-kitten")).toBe(true);
    expect(fx.flags.size).toBe(2);
    setWorldFlags(fx, ["met-biscuit"]);
    expect([...fx.flags]).toEqual(["met-biscuit"]);
    setWorldFlags(fx, []);
    expect(fx.flags.size).toBe(0);
  });

  it("takes its own copy of the flags (the list it was given may change later), and shares nothing between worlds", () => {
    const fx = createWorldFx();
    const other = createWorldFx();
    const given = ["a"];
    setWorldFlags(fx, given);
    given.push("b");
    expect(fx.flags.has("b")).toBe(false);
    expect(other.flags.has("a")).toBe(false);
    // it accepts anything iterable, as a progress record's keys are
    setWorldFlags(fx, new Set(["c"]));
    expect([...fx.flags]).toEqual(["c"]);
  });
});
