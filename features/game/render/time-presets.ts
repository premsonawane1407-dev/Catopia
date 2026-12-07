// Lighting and grading for the key moments of the day. Dusk ("blue hour") is the look approved in Phase 0; the day/night
// clock (day-clock.ts) blends between these moments as the hours pass.

export type TimeOfDay = "dawn" | "day" | "golden" | "dusk" | "night";

export interface TimePreset {
  label: string;
  background: string;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  lanternColor: string;
  lanternIntensity: number;
  windowColor: string;
  windowGlow: number;
  /** Own-colour light added to the lit cat so it stays readable. */
  catGlow: number;
  bloomIntensity: number;
  bloomThreshold: number;
  vignette: number;
  saturation: number;
  contrast: number;
  /** How visible the drifting fireflies are, 0 (none) to 1. */
  fireflies: number;
}

export const TIME_PRESETS: Record<TimeOfDay, TimePreset> = {
  dawn: {
    label: "Dawn",
    background: "#e6b9a3",
    fogColor: "#e6b9a3",
    fogDensity: 0.028,
    hemiSky: "#bfc9ee",
    hemiGround: "#9a7b72",
    hemiIntensity: 0.85,
    sunColor: "#ffb88c",
    sunIntensity: 2.4,
    sunPosition: [7, 4, 5],
    lanternColor: "#ffb45e",
    lanternIntensity: 3.5,
    windowColor: "#ffd9a0",
    windowGlow: 0.9,
    catGlow: 0.3,
    bloomIntensity: 0.65,
    bloomThreshold: 0.8,
    vignette: 0.5,
    saturation: 0.08,
    contrast: 0.06,
    fireflies: 0.3,
  },
  day: {
    label: "Day",
    background: "#bcd7e6",
    fogColor: "#bcd7e6",
    fogDensity: 0.016,
    hemiSky: "#dfeaff",
    hemiGround: "#b8a07c",
    hemiIntensity: 1,
    sunColor: "#fff0d4",
    sunIntensity: 3.8,
    sunPosition: [-3, 9, 4],
    lanternColor: "#ffb45e",
    lanternIntensity: 0,
    windowColor: "#ffe2a8",
    windowGlow: 0.08,
    catGlow: 0.1,
    bloomIntensity: 0.35,
    bloomThreshold: 0.95,
    vignette: 0.35,
    saturation: 0.05,
    contrast: 0.04,
    fireflies: 0,
  },
  golden: {
    label: "Golden hour",
    background: "#d9b98c",
    fogColor: "#d9b98c",
    fogDensity: 0.02,
    hemiSky: "#cfd8f0",
    hemiGround: "#a9835f",
    hemiIntensity: 0.9,
    sunColor: "#ffc57a",
    sunIntensity: 3.4,
    sunPosition: [-7, 6, 5],
    lanternColor: "#ffb45e",
    lanternIntensity: 2.5,
    windowColor: "#ffd08a",
    windowGlow: 0.35,
    catGlow: 0.2,
    bloomIntensity: 0.55,
    bloomThreshold: 0.85,
    vignette: 0.45,
    saturation: 0.06,
    contrast: 0.05,
    fireflies: 0.2,
  },
  dusk: {
    label: "Blue hour",
    background: "#4f5f86",
    fogColor: "#4f5f86",
    fogDensity: 0.03,
    hemiSky: "#8497cf",
    hemiGround: "#5a4a52",
    hemiIntensity: 0.85,
    sunColor: "#9fb2ff",
    sunIntensity: 1.3,
    sunPosition: [-6, 7, 6],
    lanternColor: "#ffb45e",
    lanternIntensity: 9,
    windowColor: "#ffc46e",
    windowGlow: 2.2,
    catGlow: 0.5,
    bloomIntensity: 1.0,
    bloomThreshold: 0.7,
    vignette: 0.6,
    saturation: 0.12,
    contrast: 0.08,
    fireflies: 1,
  },
  night: {
    label: "Night",
    background: "#171c3a",
    fogColor: "#171c3a",
    fogDensity: 0.045,
    hemiSky: "#3a4b8c",
    hemiGround: "#1b1a2c",
    hemiIntensity: 0.65,
    sunColor: "#8aa2ff",
    sunIntensity: 0.9,
    sunPosition: [5, 8, 4],
    lanternColor: "#ffaa55",
    lanternIntensity: 14,
    windowColor: "#ffb85e",
    windowGlow: 3.2,
    catGlow: 0.6,
    bloomIntensity: 1.3,
    bloomThreshold: 0.6,
    vignette: 0.7,
    saturation: 0.15,
    contrast: 0.1,
    fireflies: 1,
  },
};

export const DEFAULT_TIME: TimeOfDay = "dusk";

export const TIMES_OF_DAY: readonly TimeOfDay[] = ["dawn", "day", "golden", "dusk", "night"];

export function isTimeOfDay(value: string | null | undefined): value is TimeOfDay {
  return TIMES_OF_DAY.includes(value as TimeOfDay);
}

/** How a place is lit apart from the sky: out in the open (the time of day, untouched), indoors, in a cave, or under the castle's moon. */
export type Mood = "outdoor" | "indoor" | "cave" | "moonlit";

/**
 * Rewrites a look in place for a closed place. The time of day no longer matters under a roof, so a room is a warm, even dusk of
 * lamplight and a cave a deep blue gloom, whatever the clock says. Outdoors changes nothing.
 */
export function applyMood(look: TimePreset, mood: Mood): void {
  if (mood === "outdoor") return;
  if (mood === "moonlit") {
    // the castle's outside: blue moonlight and a purple mist whatever the clock says, bright enough to see the way, with the windows aglow.
    Object.assign(look, {
      background: "#2a2250",
      fogColor: "#3a2f66",
      fogDensity: 0.024,
      hemiSky: "#8da2e8",
      hemiGround: "#4a3a6a",
      hemiIntensity: 1.2,
      sunColor: "#b4c4ff",
      sunIntensity: 2.0,
      sunPosition: [-6, 9, 5],
      lanternColor: "#ffb45e",
      lanternIntensity: 10,
      windowColor: "#b98cff",
      windowGlow: 2.6,
      catGlow: 0.55,
      bloomIntensity: 1.1,
      bloomThreshold: 0.65,
      vignette: 0.6,
      saturation: 0.16,
      contrast: 0.09,
      fireflies: 1,
    });
    return;
  }
  if (mood === "indoor") {
    Object.assign(look, {
      background: "#2a1c15",
      fogColor: "#2a1c15",
      fogDensity: 0.01,
      hemiSky: "#ffe0b0",
      hemiGround: "#8a6040",
      hemiIntensity: 1.1,
      sunColor: "#ffc98a",
      sunIntensity: 0.45,
      sunPosition: [3, 8, 6],
      lanternColor: "#ffb45e",
      lanternIntensity: 5,
      windowColor: "#ffd9a0",
      windowGlow: 0.5,
      catGlow: 0.25,
      bloomIntensity: 0.55,
      bloomThreshold: 0.8,
      vignette: 0.45,
      saturation: 0.1,
      contrast: 0.08,
      fireflies: 0,
    });
    return;
  }
  Object.assign(look, {
    background: "#091022",
    fogColor: "#091022",
    fogDensity: 0.02,
    hemiSky: "#5a86c8",
    hemiGround: "#1a2a44",
    hemiIntensity: 0.6,
    sunColor: "#7aa0e0",
    sunIntensity: 0.12,
    sunPosition: [2, 9, 4],
    lanternColor: "#8fe8ff",
    lanternIntensity: 4.5,
    windowColor: "#8fe8ff",
    windowGlow: 0.5,
    catGlow: 0.4,
    bloomIntensity: 0.9,
    bloomThreshold: 0.7,
    vignette: 0.6,
    saturation: 0.1,
    contrast: 0.1,
    fireflies: 1,
  });
}

/**
 * The steepest the sun is allowed to stand over the castle's windows: a sun high overhead would put its patches of coloured light where nobody could see them, at
 * the foot of the walls. At 40° a window five metres up throws its picture some six metres across the floor, to the edge of the carpet, as a low sun in a real
 * cathedral does; the mornings and evenings are lower still, so the hours still differ.
 */
export const INTERIOR_SUN_MAX_ELEVATION = 40;

/**
 * The look inside the Forgotten Castle, made from the day's look at that moment: thick stone walls and a vaulted roof keep the sky out, so the hemisphere's fill
 * is dim, cool and blue-brown, the fog thin and dark, and the lamps and flames do the lighting. The sun or the moon keeps its direction and colour, because
 * its light still falls through the tall windows, as beams and coloured patches (the roof and walls cast the shadow that makes it so). The castle blends toward this
 * as the cat walks in (see player/chase-camera.ts and DayCycle).
 */
export function interiorLook(day: TimePreset): TimePreset {
  const [sx, sy, sz] = day.sunPosition;
  const run = Math.hypot(sx, sz) || 1;
  const flattened = Math.min(sy, run * Math.tan((INTERIOR_SUN_MAX_ELEVATION * Math.PI) / 180));
  return {
    ...day,
    sunPosition: [sx, flattened, sz],
    label: "Inside the castle",
    background: "#06050a",
    fogColor: "#0a0912",
    fogDensity: 0.004,
    hemiSky: "#6a78b8",
    hemiGround: "#3a2218",
    hemiIntensity: 0.62,
    sunIntensity: day.sunIntensity * 0.9 + 0.5,
    lanternColor: "#ff9a3c",
    lanternIntensity: 14,
    catGlow: 0.4,
    bloomIntensity: 1.0,
    bloomThreshold: 0.7,
    vignette: 0.55,
    saturation: 0.14,
    contrast: 0.12,
    fireflies: 0,
  };
}
