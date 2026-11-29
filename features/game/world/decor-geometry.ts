// The small things of the seaside, built in code and merged into the same few meshes as the rest of the props: loungers, towels,
// sandcastles, buckets, shells, starfish, driftwood, buoys, nets, baskets, crab pots, paw prints, an old rowboat on the sand,
// a ring buoy, an anchor, seaweed, pebbles, tide pools, a half-buried chest, a message in a bottle, a fish-drying rack and
// tufts of beach grass. Colour is baked into the vertices; everything stands on the ground at its position (y = 0 there).
import { BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, SphereGeometry, TorusGeometry } from "three";
import type { DecorSpec } from "./map/map-schema";
import { PartList, lcg } from "./part-list";
import { placementMatrix } from "./static-batch";
import { buildHull } from "./boat-geometry";
import { buildInteriorItem } from "./interior-decor";

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);
const RX = (a: number) => new Matrix4().makeRotationX(a);
const RY = (a: number) => new Matrix4().makeRotationY(a);
const RZ = (a: number) => new Matrix4().makeRotationZ(a);
const at = (group: Matrix4, ...steps: Matrix4[]) => steps.reduce((m, s) => m.multiply(s), group.clone());
const pick = <A,>(rand: () => number, list: readonly A[]): A => list[Math.floor(rand() * list.length)];

const WOOD = ["#9a6a3c", "#8a5a33", "#a8763f"];
const DRIFT = ["#b8a58a", "#a89478", "#9c8a72", "#c4b49a"];
const CANVAS: [string, string][] = [["#f4f0e4", "#3a9a9a"], ["#f4f0e4", "#e0654a"], ["#f4f0e4", "#e9b43c"], ["#f4f0e4", "#4a78b8"], ["#f4f0e4", "#d9707e"]];
const TOWELS = [["#e0654a", "#f4f0e4"], ["#3a9a9a", "#f6e6a0"], ["#e9b43c", "#f4f0e4"], ["#d9707e", "#fff4e8"], ["#4a78b8", "#f4f0e4"]];
const SAND = ["#e6cf9c", "#dcc088", "#d2b27a"];
const SHELLS = ["#f4d8d0", "#f2e2c8", "#e8b8a8", "#f6eee0", "#d8a898"];
const STARS = ["#e8743a", "#f08a5a", "#d9553f", "#f4a26a"];
const FISH = ["#b8c8d4", "#a8bccc", "#c8d4dc"];
const ROPE = "#c8b184";
const IRON = "#3d3d46";

const box = new BoxGeometry(1, 1, 1);
const cyl = (r: number, h: number, n = 10) => new CylinderGeometry(r, r, h, n);

/** Builds every decoration in `specs` into the three part lists. */
export function buildDecor(specs: readonly DecorSpec[], wood: PartList, plain: PartList): void {
  const geo = {
    pebble: new IcosahedronGeometry(1, 0),
    dome: new SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    sphere: new SphereGeometry(1, 10, 8),
    arm: new ConeGeometry(0.04, 0.24, 5),
    blade: new ConeGeometry(0.012, 1, 3),
    ring: new TorusGeometry(1, 0.1, 6, 18),
  };
  for (const d of specs) {
    const g = placementMatrix({ position: d.position, rotationY: d.rotationY, scale: d.scale });
    const rand = lcg(d.seed * 4217 + 11);
    switch (d.kind) {
      case "lounger": {
        // A wooden sun lounger: two slanted side rails, a slatted seat and a reclined back, striped canvas on top.
        const [c1, c2] = pick(rand, CANVAS);
        const w = pick(rand, WOOD);
        for (const x of [-0.26, 0.26]) {
          wood.add(box, w, at(g, T(x, 0.22, 0.28), S(0.045, 0.045, 0.9)));
          wood.add(box, w, at(g, T(x, 0.12, -0.12), S(0.045, 0.24, 0.045)));
          wood.add(box, w, at(g, T(x, 0.12, 0.7), S(0.045, 0.24, 0.045)));
          wood.add(box, w, at(g, T(x, 0.42, -0.5), RX(0.9), S(0.045, 0.045, 0.7)));
        }
        for (let i = 0; i < 6; i++) {
          const stripe = i % 2 ? c1 : c2;
          plain.add(box, stripe, at(g, T(0, 0.255, 0.7 - i * 0.145), S(0.5, 0.035, 0.12)));
        }
        for (let i = 0; i < 4; i++) plain.add(box, i % 2 ? c1 : c2, at(g, T(0, 0.3 + i * 0.065, -0.14 - i * 0.14 * 0.62), RX(0.9), S(0.5, 0.035, 0.12)));
        break;
      }
      case "towel": {
        const [a, b] = pick(rand, TOWELS);
        plain.add(box, a, at(g, T(0, 0.006, 0), S(0.5, 0.012, 0.95)));
        for (const z of [-0.3, 0, 0.3]) plain.add(box, b, at(g, T(0, 0.0125, z), S(0.5, 0.012, 0.07)));
        break;
      }
      case "sandcastle": {
        const sand = pick(rand, SAND);
        plain.add(new CylinderGeometry(0.22, 0.3, 0.16, 12), sand, at(g, T(0, 0.08, 0)));
        plain.add(new CylinderGeometry(0.14, 0.2, 0.14, 12), pick(rand, SAND), at(g, T(0, 0.23, 0)));
        for (const [x, z] of [[-0.3, -0.15], [0.3, 0.1], [-0.12, 0.3]]) {
          plain.add(new CylinderGeometry(0.06, 0.08, 0.26, 8), pick(rand, SAND), at(g, T(x, 0.13, z)));
          plain.add(new ConeGeometry(0.075, 0.1, 8), "#d9707e", at(g, T(x, 0.31, z)));
        }
        wood.add(cyl(0.006, 0.26, 4), "#e8e0d0", at(g, T(0, 0.43, 0)));
        plain.add(box, "#e0654a", at(g, T(0.05, 0.5, 0), S(0.1, 0.06, 0.004)));
        break;
      }
      case "bucket": {
        const c = pick(rand, ["#e0654a", "#4a9ad9", "#e9b43c", "#5fb87a"]);
        plain.add(new CylinderGeometry(0.1, 0.075, 0.15, 12), c, at(g, T(0, 0.075, 0)));
        plain.add(new TorusGeometry(0.09, 0.008, 4, 12, Math.PI), "#d8d8d8", at(g, T(0, 0.15, 0), RX(0.1)));
        // The shovel lies beside it.
        wood.add(box, "#8a5a33", at(g, T(0.3, 0.012, 0.08), RY(0.5), S(0.3, 0.014, 0.02)));
        plain.add(box, pick(rand, ["#e9b43c", "#e0654a", "#4a9ad9"]), at(g, T(0.46, 0.012, 0.0), RY(0.5), S(0.09, 0.014, 0.08)));
        break;
      }
      case "shell": {
        // A scallop (a ribbed fan) or a spiral shell, chosen by the seed.
        const c = pick(rand, SHELLS);
        if (rand() < 0.55) {
          plain.add(geo.dome, c, at(g, T(0, 0, 0), RY(rand() * 6), S(0.055, 0.025, 0.05)));
          for (let i = -2; i <= 2; i++) plain.add(box, "#fff6ec", at(g,T(Math.sin(i * 0.35) * 0.02, 0.026, -Math.cos(i * 0.35) * 0.02), RY(i * 0.35), S(0.004, 0.006, 0.05)));
        } else {
          plain.add(new ConeGeometry(0.04, 0.1, 7), c, at(g, T(0, 0.04, 0), RY(rand() * 6), RZ(Math.PI / 2 - 0.15)));
          plain.add(geo.sphere, "#f6eee0", at(g, T(0.045, 0.03, 0), S(0.03, 0.03, 0.03)));
        }
        break;
      }
      case "starfish": {
        const c = pick(rand, STARS);
        const turn = rand() * 6;
        for (let k = 0; k < 5; k++) plain.add(geo.arm, c, at(g, RY(turn + (k / 5) * Math.PI * 2), T(0.09, 0.018, 0), RZ(-Math.PI / 2 + 0.05), S(1, 1, 0.55)));
        plain.add(geo.pebble, c, at(g, T(0, 0.02, 0), S(0.045, 0.02, 0.045)));
        for (let k = 0; k < 5; k++) plain.add(geo.pebble, "#f6d8b0", at(g, RY(turn + (k / 5) * Math.PI * 2), T(0.07, 0.034, 0), S(0.008, 0.008, 0.008)));
        break;
      }
      case "driftwood": {
        const c = pick(rand, DRIFT);
        wood.add(cyl(0.05, 1.1, 7), c, at(g, T(0, 0.065, 0), RZ(Math.PI / 2), RY(0.1), S(1, 1, 0.8)));
        wood.add(cyl(0.035, 0.5, 6), pick(rand, DRIFT), at(g, T(0.35, 0.17, 0.1), RZ(Math.PI / 2 - 0.5), RY(0.5)));
        wood.add(new ConeGeometry(0.05, 0.14, 6), pick(rand, DRIFT), at(g, T(-0.58, 0.065, 0), RZ(Math.PI / 2)));
        break;
      }
      case "buoy": {
        plain.add(geo.sphere, "#e0654a", at(g, T(0, 0.2, 0), S(0.17, 0.2, 0.17)));
        plain.add(new CylinderGeometry(0.172, 0.172, 0.07, 14), "#f4f0e4", at(g, T(0, 0.2, 0)));
        plain.add(cyl(0.012, 0.18, 5), IRON, at(g, T(0, 0.45, 0)));
        plain.add(geo.sphere, "#f4f0e4", at(g, T(0, 0.55, 0), S(0.02, 0.02, 0.02)));
        break;
      }
      case "net": {
        // A fishing net hung to dry between two poles: threads across and down, sagging in the middle, with corks along the top.
        const w = 1.5;
        const h = 0.9;
        for (const x of [-w / 2, w / 2]) wood.add(cyl(0.035, 1.3, 6), pick(rand, WOOD), at(g, T(x, 0.65, 0)));
        wood.add(cyl(0.015, w + 0.1, 5), "#8a5a33", at(g, T(0, 1.2, 0), RZ(Math.PI / 2)));
        for (let r = 0; r < 7; r++) {
          const y = 1.18 - r * (h / 6);
          plain.add(box, ROPE, at(g, T(0, y, 0), S(w, 0.012, 0.012)));
        }
        for (let c = 0; c < 11; c++) {
          const x = -w / 2 + 0.05 + (c / 10) * (w - 0.1);
          const sag = Math.sin((c / 10) * Math.PI) * 0.08;
          plain.add(box, ROPE, at(g, T(x, 1.18 - h / 2 - sag / 2, 0), S(0.012, h + sag, 0.012)));
          if (c % 2 === 0) plain.add(geo.sphere, "#e0654a", at(g, T(x, 1.2, 0.015), S(0.022, 0.022, 0.022)));
        }
        break;
      }
      case "basket": {
        plain.add(new CylinderGeometry(0.2, 0.15, 0.28, 12), "#b8864a", at(g, T(0, 0.14, 0)));
        for (const y of [0.06, 0.14, 0.22]) plain.add(new TorusGeometry(0.175 + (y - 0.06) * 0.2, 0.008, 4, 14), "#8a6034", at(g, T(0, y, 0), RX(Math.PI / 2)));
        for (let k = 0; k < 4; k++) {
          const a = rand() * 6;
          plain.add(geo.sphere, pick(rand, FISH), at(g, T(Math.cos(a) * 0.09, 0.3, Math.sin(a) * 0.09), RY(a), RZ(0.3), S(0.1, 0.03, 0.035)));
          plain.add(geo.sphere, "#2a2a32", at(g, T(Math.cos(a) * 0.09 + Math.cos(a) * 0.08, 0.318, Math.sin(a) * 0.09 - Math.sin(a) * 0.08), S(0.008, 0.008, 0.008)));
        }
        break;
      }
      case "crabpot": {
        for (const y of [0.04, 0.2, 0.34]) plain.add(new TorusGeometry(0.22 - y * 0.2, 0.012, 4, 14), "#7a5a38", at(g, T(0, y, 0), RX(Math.PI / 2)));
        for (let k = 0; k < 6; k++) plain.add(box, "#7a5a38", at(g, RY((k / 6) * Math.PI), T(0, 0.19, 0), S(0.012, 0.36, 0.012), RX(0)));
        plain.add(geo.dome, "#a08a64", at(g, T(0, 0.02, 0), S(0.22, 0.34, 0.22)));
        plain.add(cyl(0.005, 0.3, 4), ROPE, at(g, T(0.2, 0.2, 0.1), RZ(0.9)));
        break;
      }
      case "footprints": {
        // A trail of little paw prints (a pad and four toes) walking along -z, a bit to either side.
        const dark = "#bfa271";
        for (let i = 0; i < 12; i++) {
          const z = -i * 0.3;
          const x = (i % 2 ? 0.07 : -0.07) + (rand() - 0.5) * 0.03;
          const pr = at(g, T(x, 0.006, z), RY((rand() - 0.5) * 0.3));
          plain.add(new CylinderGeometry(0.035, 0.035, 0.004, 8), dark, at(pr, S(1, 1, 0.8)));
          for (const tx of [-0.036, -0.012, 0.012, 0.036]) plain.add(new CylinderGeometry(0.013, 0.013, 0.004, 6), dark, at(pr, T(tx, 0, -0.052 + (Math.abs(tx) < 0.02 ? -0.012 : 0))));
        }
        break;
      }
      case "rowboat": {
        // An old rowboat pulled up the beach, tilted a little, with its oars laid in it.
        buildHull(wood, plain, "row", rand, at(g, RZ(0.06 * (rand() - 0.5))), true);
        break;
      }
      case "ringbuoy": {
        for (let k = 0; k < 8; k++) plain.add(new TorusGeometry(0.2, 0.05, 6, 3, Math.PI / 4), k % 2 ? "#f4f0e4" : "#e0654a", at(g, T(0, 0.3, 0), RY(0), RZ((k / 8) * Math.PI * 2), S(1, 1, 1)));
        wood.add(cyl(0.03, 0.62, 5), "#8a5a33", at(g, T(0, 0.31, -0.07)));
        break;
      }
      case "anchor": {
        plain.add(cyl(0.025, 0.7, 6), IRON, at(g, T(0, 0.38, 0)));
        plain.add(cyl(0.02, 0.4, 6), IRON, at(g, T(0, 0.62, 0), RZ(Math.PI / 2)));
        plain.add(new TorusGeometry(0.2, 0.025, 6, 14, Math.PI), IRON, at(g, T(0, 0.26, 0), RZ(Math.PI)));
        plain.add(new TorusGeometry(0.05, 0.012, 5, 10), IRON, at(g, T(0, 0.76, 0)));
        break;
      }
      case "seaweed": {
        const greens = ["#3d5a2a", "#4a6a30", "#2f4a26", "#5a6a34"];
        for (let k = 0; k < 7; k++) {
          const a = rand() * 6;
          const len = 0.2 + rand() * 0.3;
          plain.add(box, pick(rand, greens), at(g, T(Math.cos(a) * 0.12, 0.01, Math.sin(a) * 0.12), RY(a), RZ((rand() - 0.5) * 0.2), S(len, 0.006, 0.025 + rand() * 0.02)));
        }
        break;
      }
      case "pebbles": {
        const tones = ["#8d8a82", "#a8a094", "#c8bca8", "#7d7a74", "#d8c8b0"];
        for (let k = 0; k < 9; k++) {
          const a = rand() * 6;
          const r = Math.sqrt(rand()) * 0.35;
          const s = 0.025 + rand() * 0.04;
          plain.add(geo.pebble, pick(rand, tones), at(g, T(Math.cos(a) * r, s * 0.45, Math.sin(a) * r), RY(rand() * 6), S(s * 1.3, s * 0.7, s)));
        }
        break;
      }
      case "tidepool": {
        // A shallow pool in the rocks: clear water, a ring of stones, a few anemones and a tiny crab-coloured shell.
        plain.add(new CylinderGeometry(0.5, 0.5, 0.012, 16), "#6fc4c4", at(g, T(0, 0.012, 0), S(1, 1, 0.75)));
        plain.add(new CylinderGeometry(0.42, 0.42, 0.006, 16), "#8fd6d0", at(g, T(0.03, 0.02, 0), S(1, 1, 0.65)));
        for (let k = 0; k < 11; k++) {
          const a = (k / 11) * Math.PI * 2 + rand() * 0.3;
          const s = 0.07 + rand() * 0.09;
          plain.add(geo.pebble, pick(rand, ["#7d7a74", "#8d8a82", "#6f6d68", "#9c988d"]), at(g, T(Math.cos(a) * 0.55, s * 0.4, Math.sin(a) * 0.42), RY(rand() * 6), S(s * 1.2, s * 0.8, s)));
        }
        for (let k = 0; k < 4; k++) plain.add(geo.sphere, pick(rand, ["#d95fa0", "#a06ad9", "#e8743a", "#f0c040"]), at(g, T((rand() - 0.5) * 0.5, 0.025, (rand() - 0.5) * 0.3), S(0.03, 0.016, 0.03)));
        break;
      }
      case "treasure": {
        // A small chest, half in the sand: dark wood, iron bands and a curved lid.
        wood.add(box, "#6a4426", at(g, T(0, 0.08, 0), S(0.46, 0.22, 0.3)));
        wood.add(new CylinderGeometry(0.15, 0.15, 0.46, 10, 1, false, 0, Math.PI), "#7a5030", at(g, T(0, 0.19, 0), RZ(Math.PI / 2), RX(0)));
        for (const x of [-0.16, 0.16]) plain.add(box, IRON, at(g, T(x, 0.12, 0), S(0.035, 0.26, 0.32)));
        plain.add(box, "#e9c040", at(g, T(0, 0.18, 0.152), S(0.05, 0.07, 0.014)));
        for (let k = 0; k < 6; k++) plain.add(geo.pebble, pick(rand, SAND), at(g, T((rand() - 0.5) * 0.7, 0.03, (rand() - 0.5) * 0.5), S(0.09, 0.05, 0.08)));
        break;
      }
      case "bottle": {
        plain.add(new CylinderGeometry(0.035, 0.035, 0.16, 8), "#5fa88a", at(g, T(0, 0.06, 0), RZ(Math.PI / 2 - 0.25)));
        plain.add(new CylinderGeometry(0.014, 0.022, 0.08, 6), "#5fa88a", at(g, T(0.11, 0.1, 0), RZ(Math.PI / 2 - 0.25)));
        plain.add(cyl(0.016, 0.02, 6), "#b08850", at(g, T(0.155, 0.11, 0), RZ(Math.PI / 2 - 0.25)));
        plain.add(box, "#efe6c8", at(g, T(-0.02, 0.07, 0), RZ(-0.25), S(0.08, 0.04, 0.03)));
        break;
      }
      case "fishrack": {
        // Two A-frames and a pole across, with silver fish hung up to dry.
        for (const x of [-0.8, 0.8]) {
          wood.add(cyl(0.025, 1.1, 5), pick(rand, WOOD), at(g, T(x, 0.5, 0.15), RX(-0.25)));
          wood.add(cyl(0.025, 1.1, 5), pick(rand, WOOD), at(g, T(x, 0.5, -0.15), RX(0.25)));
        }
        wood.add(cyl(0.02, 1.8, 5), "#8a5a33", at(g, T(0, 0.98, 0), RZ(Math.PI / 2)));
        for (let k = 0; k < 7; k++) {
          const x = -0.7 + k * 0.23 + (rand() - 0.5) * 0.04;
          plain.add(cyl(0.004, 0.16, 3), ROPE, at(g, T(x, 0.9, 0)));
          plain.add(geo.sphere, pick(rand, FISH), at(g, T(x, 0.72, 0), RY(rand() * 0.6), S(0.03, 0.12, 0.012)));
        }
        break;
      }
      case "beachgrass": {
        const greens = ["#9cb25a", "#b4c068", "#88a050", "#c4c47a"];
        const n = 14;
        for (let k = 0; k < n; k++) {
          const a = rand() * 6;
          const lean = 0.15 + rand() * 0.55;
          const h = 0.35 + rand() * 0.3;
          const base = at(g, RY(a), T(0.03 + rand() * 0.05, 0, 0), RZ(-lean));
          plain.add(geo.blade, pick(rand, greens), at(base, T(0, h / 2, 0), S(1, h, 1)));
        }
        break;
      }
      default:
        buildInteriorItem(d.kind, g, rand, wood, plain);
        break;
    }
  }
}
