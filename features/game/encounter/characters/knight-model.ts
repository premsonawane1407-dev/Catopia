// The Forgotten Knight, modelled from the concept sheet: a compact black cat in dark steel, a heavy crimson scarf, big layered pauldrons, a belt with a
// bronze buckle, and eyes that burn icy blue. The cloak and scarf tails are not here (they are simulated cloth, see cloth.ts); the sword is its own
// object (see sword-model.ts) because it leaves the hand when thrown.
import { ellipsoid, flat, limb, plate, ring, spike, stalk, strut, xf, FighterParts } from "./parts";
import { KNIGHT } from "./proportions";

export const KNIGHT_COLORS = {
  fur: "#18171f",
  furLight: "#2a2833",
  furInner: "#5b3a49",
  nose: "#6a4350",
  whisker: "#9a9aae",
  cloth: "#201e2a",
  steel: "#303445",
  steelMid: "#43495f",
  steelLight: "#6f7898",
  steelDark: "#1b1d29",
  leather: "#4d3123",
  leatherDark: "#2b1b14",
  bronze: "#a07a42",
  bronzeDark: "#6c5232",
  crimson: "#7e1832",
  crimsonLight: "#a8233f",
  crimsonDark: "#3f0c1b",
  ice: "#7fe6ff",
  iceLight: "#d2f8ff",
} as const;

const C = KNIGHT_COLORS;

export function buildKnightParts(): FighterParts {
  const p = new FighterParts();

  // ---- hips: the pelvis, hip guards and the front tasset ----
  p.add("hips", ellipsoid(0.165, 0.1, 0.12), C.cloth);
  p.both((s) => {
    p.add("hips", plate(0.04, 0.15, 0.17, 0.014), C.steelMid, xf([s * 0.165, -0.03, 0], [0, 0, -s * 0.12]));
  });
  p.add("hips", plate(0.16, 0.22, 0.03, 0.012), C.steel, xf([0, -0.15, 0.115], [-0.14, 0, 0]));
  p.add("hips", plate(0.1, 0.02, 0.034, 0.008), C.bronze, xf([0, -0.045, 0.117], [-0.14, 0, 0]));
  p.add("hips", plate(0.15, 0.2, 0.03, 0.012), C.steelDark, xf([0, -0.14, -0.115], [0.14, 0, 0]));

  // ---- spine: the waist, the belt and its buckle ----
  p.add("spine", ellipsoid(0.15, 0.115, 0.11), C.cloth, xf([0, 0.07, 0]));
  p.add("spine", ring(0.135, 0.024), C.leather, xf([0, -0.005, 0], [0, 0, 0], [1.08, 1, 0.84]));
  p.add("spine", plate(0.065, 0.055, 0.024, 0.01), C.bronze, xf([0, -0.004, 0.118]));
  p.add("spine", plate(0.036, 0.028, 0.028, 0.006), C.steelDark, xf([0, -0.004, 0.121]));
  p.add("spine", plate(0.06, 0.075, 0.045, 0.012), C.leatherDark, xf([0.148, -0.03, 0.04], [0, 0.2, 0.05]));
  p.add("spine", plate(0.055, 0.07, 0.04, 0.012), C.leatherDark, xf([-0.148, -0.03, 0.04], [0, -0.2, -0.05]));

  // ---- chest: the breastplate, back plate and gorget ----
  p.add("chest", ellipsoid(0.185, 0.16, 0.135), C.steel, xf([0, 0.11, 0.015]));
  p.add("chest", ellipsoid(0.055, 0.14, 0.04), C.steelMid, xf([0, 0.125, 0.11]));
  p.add("chest", ellipsoid(0.175, 0.15, 0.1), C.steelDark, xf([0, 0.11, -0.04]));
  p.add("chest", ellipsoid(0.125, 0.06, 0.105), C.steelMid, xf([0, 0.25, 0.005]));
  p.add("chest", ring(0.115, 0.01), C.bronze, xf([0, 0.285, 0.0], [0, 0, 0], [1, 1, 0.92]));
  p.add("chest", ring(0.17, 0.012), C.bronzeDark, xf([0, 0.015, 0.01], [0, 0, 0], [1.02, 1, 0.8]));

  // ---- neck: fur and the heavy scarf wrapped round it ----
  p.add("neck", stalk(0.09, 0.075, 0.065), C.fur, xf([0, -0.01, 0]));
  p.add("neck", ring(0.125, 0.06), C.crimson, xf([0, 0.01, 0], [0.08, 0, 0], [1.02, 0.95, 0.95]));
  p.add("neck", ring(0.112, 0.05), C.crimsonLight, xf([0, 0.055, 0.008], [0.1, 0, 0], [1, 0.95, 0.95]));
  p.add("neck", ring(0.1, 0.04), C.crimson, xf([0, 0.095, 0.012], [0.12, 0, 0]));
  p.add("neck", ellipsoid(0.065, 0.055, 0.055), C.crimsonDark, xf([0.075, 0.03, 0.115]));
  p.add("neck", ellipsoid(0.05, 0.045, 0.045), C.crimsonLight, xf([0.05, 0.05, 0.13]));

  // ---- head: skull, cheeks, muzzle, nose, brow, whiskers; the eyes are glow ----
  p.add("head", ellipsoid(0.205, 0.18, 0.195), C.fur, xf([0, 0.15, 0]));
  p.both((s) => {
    p.add("head", ellipsoid(0.095, 0.085, 0.1), C.furLight, xf([s * 0.135, 0.075, 0.07]));
    p.add("head", ellipsoid(0.05, 0.02, 0.05), C.fur, xf([s * 0.09, 0.205, 0.145], [0.4, 0, -s * 0.28]));
  });
  p.add("head", ellipsoid(0.09, 0.062, 0.085), C.furLight, xf([0, 0.065, 0.165]));
  p.add("head", ellipsoid(0.048, 0.04, 0.05), C.fur, xf([0, 0.02, 0.15]));
  p.add("head", ellipsoid(0.02, 0.014, 0.014), C.nose, xf([0, 0.09, 0.243]));
  p.both((s) => {
    for (let i = 0; i < 3; i++) {
      const y = 0.06 + i * 0.012;
      p.add("head", strut([s * 0.07, y, 0.225], [s * 0.3, y + (i - 1) * 0.03, 0.2 - i * 0.02], 0.0032, 0.0012), C.whisker);
    }
  });
  p.both((s) => {
    p.light("head", ellipsoid(0.052, 0.025, 0.02), C.ice, xf([s * 0.088, 0.152, 0.18], [0, s * 0.25, s * 0.42]));
    p.add("head", plate(0.1, 0.016, 0.034, 0.006), C.steelDark, xf([s * 0.088, 0.19, 0.172], [0.25, s * 0.25, s * 0.32]));
    p.add("head", ellipsoid(0.0075, 0.024, 0.006), C.steelDark, xf([s * 0.09, 0.152, 0.196], [0, s * 0.25, s * 0.42]));
  });

  // ---- ears ----
  p.both((s, side) => {
    const tilt = xf([0, 0, 0], [0, 0, -s * 0.12]);
    p.add(`ear${side}`, flat([[-0.082, -0.01], [0.082, -0.01], [0.03, 0.17], [0.0, 0.205], [-0.028, 0.17]], 0.05, 0.005), C.fur, tilt);
    p.add(`ear${side}`, flat([[-0.05, 0.005], [0.05, 0.005], [0.017, 0.14], [0.0, 0.158], [-0.016, 0.14]], 0.05, 0.004), C.furInner, xf([0, 0, 0.012], [0, 0, -s * 0.12]));
  });

  // ---- shoulders: three layered pauldrons ----
  p.both((s, side) => {
    p.add(`shoulder${side}`, ellipsoid(0.125, 0.075, 0.13), C.steelMid, xf([s * 0.04, 0.025, 0], [0, 0, -s * 0.32]));
    p.add(`shoulder${side}`, ellipsoid(0.13, 0.05, 0.125), C.steel, xf([s * 0.07, -0.03, 0], [0, 0, -s * 0.42]));
    p.add(`shoulder${side}`, ellipsoid(0.125, 0.04, 0.115), C.steelDark, xf([s * 0.095, -0.075, 0], [0, 0, -s * 0.5]));
    p.add(`shoulder${side}`, ellipsoid(0.02, 0.02, 0.02), C.bronze, xf([s * 0.06, 0.1, 0]));
    p.add(`shoulder${side}`, ring(0.1, 0.007), C.bronze, xf([s * 0.045, 0.03, 0], [0, 0, -s * 0.32], [1, 1, 1.05]));
  });

  // ---- arms ----
  p.both((_s, side) => {
    p.add(`upperArm${side}`, limb(0.25, 0.056, 0.048), C.cloth);
    p.add(`upperArm${side}`, limb(0.17, 0.063, 0.057), C.steel, xf([0, -0.04, 0]));
    p.add(`upperArm${side}`, ring(0.062, 0.008), C.bronzeDark, xf([0, -0.07, 0]));
    p.add(`upperArm${side}`, ring(0.058, 0.008), C.bronzeDark, xf([0, -0.19, 0]));
    p.add(`forearm${side}`, ellipsoid(0.062, 0.055, 0.062), C.steelMid, xf([0, 0.0, 0]));
    p.add(`forearm${side}`, limb(0.2, 0.056, 0.046), C.steel, xf([0, -0.03, 0]));
    p.add(`forearm${side}`, ring(0.05, 0.009), C.bronzeDark, xf([0, -0.215, 0]));
    p.add(`hand${side}`, plate(0.078, 0.095, 0.064, 0.016), C.steelDark, xf([0, -0.05, 0]));
    p.add(`hand${side}`, plate(0.072, 0.045, 0.074, 0.014), C.steel, xf([0, -0.09, 0.004]));
    p.add(`hand${side}`, ellipsoid(0.022, 0.034, 0.022), C.steelDark, xf([0.0, -0.055, 0.048]));
  });

  // ---- legs ----
  p.both((_s, side) => {
    p.add(`thigh${side}`, limb(0.32, 0.088, 0.073), C.cloth);
    p.add(`thigh${side}`, plate(0.115, 0.21, 0.036, 0.012), C.steel, xf([0, -0.15, 0.066], [-0.04, 0, 0]));
    p.add(`shin${side}`, ellipsoid(0.082, 0.065, 0.078), C.steelMid, xf([0, 0.005, 0.034]));
    p.add(`shin${side}`, ellipsoid(0.017, 0.017, 0.017), C.bronze, xf([0, 0.005, 0.11]));
    p.add(`shin${side}`, limb(0.3, 0.07, 0.057), C.steel, xf([0, -0.02, 0]));
    p.add(`shin${side}`, plate(0.034, 0.26, 0.034, 0.01), C.steelMid, xf([0, -0.16, 0.054]));
    p.add(`foot${side}`, plate(0.125, 0.085, 0.2, 0.03), C.leatherDark, xf([0, -0.04, 0.045]));
    p.add(`foot${side}`, ellipsoid(0.064, 0.046, 0.07), C.steel, xf([0, -0.055, 0.145]));
    p.add(`foot${side}`, plate(0.135, 0.02, 0.25, 0.008), C.steelDark, xf([0, -0.083, 0.05]));
    p.add(`foot${side}`, ring(0.066, 0.012), C.bronzeDark, xf([0, 0.0, 0]));
  });

  // ---- tail: a chain of tapering segments ----
  const n = KNIGHT.tailSegments;
  for (let i = 1; i <= n; i++) {
    const r0 = 0.056 - (0.04 * (i - 1)) / n;
    const r1 = 0.056 - (0.04 * i) / n;
    p.add(`tail${i}`, strut([0, 0, 0], [0, 0, -KNIGHT.tailSegment * 1.08], r0, r1, 8), C.fur);
    p.add(`tail${i}`, ellipsoid(r1, r1, r1), C.fur, xf([0, 0, -KNIGHT.tailSegment]));
  }
  p.add(`tail${n}`, spike(0.016, 0.07, 5), C.furLight, xf([0, 0, -KNIGHT.tailSegment], [-Math.PI / 2, 0, 0]));
  return p;
}
