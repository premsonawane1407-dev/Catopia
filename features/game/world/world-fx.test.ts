import { describe, expect, it } from "vitest";
import { createWorldFx } from "./world-fx";

describe("the world's effects", () => {
  it("starts with nothing going on", () => {
    expect(createWorldFx()).toMatchObject({ fishing: { active: false, phase: "idle" }, crumbs: null, rideRequest: null, ride: null });
  });
});
