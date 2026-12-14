import { describe, expect, it } from "vitest";
import { presetAtHour } from "./day-clock";
import { INTERIOR_SUN_MAX_ELEVATION, interiorLook } from "./time-presets";

const elevation = ([x, y, z]: readonly number[]) => (Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI;
const bearing = ([x, , z]: readonly number[]) => Math.atan2(x, z);
const HOURS = Array.from({ length: 48 }, (_, i) => i / 2);

describe("the look inside the Forgotten Castle", () => {
  it("never stands the sun higher over the windows than the cap, at any hour", () => {
    for (const hour of HOURS) {
      const inside = interiorLook(presetAtHour(hour));
      expect(elevation(inside.sunPosition), `${hour}h`).toBeLessThanOrEqual(INTERIOR_SUN_MAX_ELEVATION + 1e-9);
    }
  });

  it("brings a sun that is overhead down to exactly the cap, and keeps its compass bearing", () => {
    const overhead = { ...presetAtHour(12), sunPosition: [3, 80, -4] as [number, number, number] };
    const inside = interiorLook(overhead);
    expect(elevation(inside.sunPosition)).toBeCloseTo(INTERIOR_SUN_MAX_ELEVATION, 9);
    expect(bearing(inside.sunPosition)).toBeCloseTo(bearing(overhead.sunPosition), 9);
  });

  it("leaves a low sun exactly where the day had it, so mornings and evenings still differ from noon", () => {
    for (const hour of HOURS) {
      const day = presetAtHour(hour);
      if (elevation(day.sunPosition) >= INTERIOR_SUN_MAX_ELEVATION) continue;
      expect(interiorLook(day).sunPosition, `${hour}h`).toEqual(day.sunPosition);
    }
    // ...and the day does sweep through lower angles than the cap (otherwise the cap would flatten every hour into one)
    const elevations = new Set(HOURS.map((h) => elevation(interiorLook(presetAtHour(h)).sunPosition).toFixed(3)));
    expect(elevations.size).toBeGreaterThan(4);
  });

  it("keeps the sun's colour (its light still comes through the glass), and does not change the preset it is given", () => {
    const day = presetAtHour(14);
    const copy = structuredClone(day);
    const inside = interiorLook(day);
    expect(day).toEqual(copy);
    expect(inside.sunColor).toBe(day.sunColor);
    expect(inside.label).toBe("Inside the castle");
    // the flames do the lighting: a strong warm lamp, thin dark fog, no fireflies
    expect(inside.lanternIntensity).toBeGreaterThan(day.lanternIntensity);
    expect(inside.fogDensity).toBeLessThan(0.01);
    expect(inside.fireflies).toBe(0);
  });
});
