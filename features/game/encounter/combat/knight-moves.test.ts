import { describe, expect, it } from "vitest";
import { buildKnightMoves } from "./knight-moves";
import { moveTotal } from "./types";

const built = buildKnightMoves();
const ids = Object.keys(built.moves);

describe("the knight's move table", () => {
  for (const id of ids) {
    const m = built.moves[id];
    const clip = built.clips[id];
    const report = built.reports[id];

    it(`${id}: the animation is exactly as long as the move`, () => {
      expect(clip.duration).toBeCloseTo(moveTotal(m) / 60, 6);
    });
    it(`${id}: the impact beat falls inside the first active frame, within a frame`, () => {
      const impactFrame = (clip.phases?.impact ?? 0) * 60;
      expect(Math.abs(impactFrame - (m.startup + 1))).toBeLessThanOrEqual(1);
      expect(clip.phases!.anticipation).toBeLessThan(clip.phases!.strike + 1e-9);
      expect(clip.phases!.strike).toBeLessThan(clip.phases!.impact);
      expect(clip.phases!.impact).toBeLessThan(clip.phases!.followThrough);
      expect(clip.phases!.followThrough).toBeLessThan(clip.phases!.recovery);
    });
    it(`${id}: the arm reaches every sword key (no frame asks for more than the arm has)`, () => {
      expect(report.maxMiss, `miss ${report.maxMiss}`).toBeLessThan(0.006);
      expect(report.maxStretch).toBeLessThanOrEqual(1);
    });
    it(`${id}: the wrist stays inside what a hand does`, () => {
      expect(report.maxWrist[0], `flex ${report.maxWrist}`).toBeLessThan(100);
      expect(report.maxWrist[1], `twist ${report.maxWrist}`).toBeLessThan(125);
      expect(report.maxWrist[2], `deviation ${report.maxWrist}`).toBeLessThan(100);
    });
    it(`${id}: the sword arm never snaps between frames (what the eye sees: real limb rotation, not Euler channels)`, () => {
      const [upper, fore, hand] = report.maxTurn;
      // A cut is fast, so the upper arm and hand may turn a long way in the middle of it, but never as one frame's flip; the elbow is a slow hinge.
      expect(upper, `upper arm ${upper}`).toBeLessThan(60);
      expect(fore, `forearm ${fore}`).toBeLessThan(40);
      expect(hand, `hand ${hand}`).toBeLessThan(60);
    });
    it(`${id}: no single frame is a spike (a frame turning far more than both its neighbours is a flip, not a motion)`, () => {
      for (let k = 0; k < 3; k++) {
        for (let f = 2; f < report.turns.length - 1; f++) {
          const here = report.turns[f][k];
          const around = Math.max(report.turns[f - 1][k], report.turns[f + 1]?.[k] ?? 0);
          expect(here, `joint ${k} frame ${f}: ${here.toFixed(0)} against ${around.toFixed(0)}`).toBeLessThanOrEqual(around * 2.6 + 25);
        }
      }
    });
    it(`${id}: the blade is somewhere dangerous in every active frame`, () => {
      expect(m.segments).toHaveLength(moveTotal(m) + 1);
      for (let f = m.startup + 1; f <= m.startup + m.active; f++) {
        const s = m.segments[f]![0];
        expect(Number.isFinite(s.b.x + s.b.y + s.b.z)).toBe(true);
        expect(Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y, s.b.z - s.a.z)).toBeGreaterThan(0.9);
      }
    });
    it(`${id}: the blade moves fast during the active frames and slowly in recovery`, () => {
      const speed = (f: number) => {
        const a = m.segments[f - 1]![0].b;
        const b = m.segments[f]![0].b;
        return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 60;
      };
      let active = 0;
      for (let f = m.startup + 1; f <= m.startup + m.active; f++) active = Math.max(active, speed(f));
      expect(active, `active tip speed ${active}`).toBeGreaterThan(9);
      // the fastest the blade ever moves is while it can hurt (give or take the frame it takes to reach and leave that speed)
      expect(report.tipSpeed.frame).toBeGreaterThanOrEqual(m.startup - 1);
      expect(report.tipSpeed.frame).toBeLessThanOrEqual(m.startup + m.active + 2);
      // and the end of recovery is a settle into guard, not a swing
      const total = moveTotal(m);
      let tail = 0;
      for (let f = total - 1; f <= total; f++) tail = Math.max(tail, speed(f));
      expect(tail, `recovery tip speed ${tail} against peak ${report.tipSpeed.value}`).toBeLessThan(report.tipSpeed.value * 0.15);
    });
    it(`${id}: cancel windows sit inside the move`, () => {
      for (const c of m.cancels) {
        expect(c.from).toBeGreaterThan(0);
        expect(c.to).toBeLessThanOrEqual(moveTotal(m));
        expect(c.from).toBeLessThanOrEqual(c.to);
      }
    });
  }
});
