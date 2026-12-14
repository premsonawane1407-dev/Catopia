import { describe, expect, it } from "vitest";
import { buildKnightStates } from "./knight-states";
import { KNIGHT_TUNING } from "./tuning";

const built = buildKnightStates();

describe("the knight's state clips", () => {
  it("has a clip for each thing he does that is not an attack", () => {
    expect(Object.keys(built.clips).sort()).toEqual(["dash", "fall", "hurt", "jump", "land"]);
  });

  it("the dash clip lasts as long as the dash the simulation runs", () => {
    expect(built.clips.dash.duration).toBeCloseTo((KNIGHT_TUNING.dashFrames + KNIGHT_TUNING.dashRecovery) / 60, 6);
  });

  for (const id of Object.keys(built.clips)) {
    const report = built.reports[id];
    it(`${id}: the sword arm reaches where the clip puts the sword`, () => {
      expect(report.maxMiss, `miss ${report.maxMiss}`).toBeLessThan(0.006);
      expect(report.maxStretch).toBeLessThanOrEqual(1);
    });
    it(`${id}: the wrist stays inside what a hand does`, () => {
      expect(report.maxWrist[0], `flex ${report.maxWrist}`).toBeLessThan(100);
      expect(report.maxWrist[1], `twist ${report.maxWrist}`).toBeLessThan(125);
      expect(report.maxWrist[2], `deviation ${report.maxWrist}`).toBeLessThan(100);
    });
    it(`${id}: the sword arm never snaps between frames`, () => {
      const [upper, fore, hand] = report.maxTurn;
      expect(upper, `upper arm ${upper}`).toBeLessThan(60);
      expect(fore, `forearm ${fore}`).toBeLessThan(40);
      expect(hand, `hand ${hand}`).toBeLessThan(60);
    });
  }
});
