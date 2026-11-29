// The things that furnish the shop, the lighthouse and the cave, built from the same pieces as the beach decorations (merged, with
// colour in the vertices): a rack of fishing rods, a shelf of jars and tins, a rug, the shop counter, the lighthouse's great lens,
// a cluster of glowing crystals, glowing mushrooms, and the dark mouth of a sea cave in a cliff.
import { BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, SphereGeometry, TorusGeometry } from "three";
import type { DecorSpec } from "./map/map-schema";
import type { PartList } from "./part-list";

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);
const RX = (a: number) => new Matrix4().makeRotationX(a);
const RY = (a: number) => new Matrix4().makeRotationY(a);
const RZ = (a: number) => new Matrix4().makeRotationZ(a);
const at = (group: Matrix4, ...steps: Matrix4[]) => steps.reduce((m, s) => m.multiply(s), group.clone());
const pick = <A,>(rand: () => number, list: readonly A[]): A => list[Math.floor(rand() * list.length)];

const box = new BoxGeometry(1, 1, 1);
const sphere = new SphereGeometry(1, 10, 8);
const WOODS = ["#9a6a3c", "#8a5a33", "#a8763f"];
const BRASS = "#d9a640";
const JARS = ["#8fcdb0", "#e8b060", "#d9707e", "#9ab8e0", "#f0e0a0"];
const CRYSTALS = ["#6fe0ff", "#9a7af0", "#5fd0c0", "#b08cff", "#8fb8ff"];
const SHROOMS = ["#5fe8d0", "#ff8ad0", "#8ab8ff", "#b8ff9a"];

/** Builds one furnishing; returns false for a kind it does not know. */
export function buildInteriorItem(kind: DecorSpec["kind"], g: Matrix4, rand: () => number, wood: PartList, plain: PartList): boolean {
  switch (kind) {
    case "rodrack": {
      // Two uprights and a crossbar at the top, a rail low down, and five rods leaning in the rack with red and white floats.
      for (const x of [-0.7, 0.7]) wood.add(box, pick(rand, WOODS), at(g, T(x, 0.7, 0), S(0.07, 1.4, 0.07)));
      wood.add(box, "#8a5a33", at(g, T(0, 1.33, 0.02), S(1.5, 0.07, 0.1)));
      wood.add(box, "#8a5a33", at(g, T(0, 0.35, 0.02), S(1.5, 0.06, 0.1)));
      for (let k = 0; k < 5; k++) {
        const x = -0.55 + k * 0.275;
        const lean = -0.12 + rand() * 0.06;
        const rod = at(g, T(x, 0.02, 0.12), RX(lean));
        wood.add(new CylinderGeometry(0.008, 0.016, 1.7, 5), pick(rand, ["#c8a060", "#a8803e", "#d8b878"]), at(rod, T(0, 0.85, 0)));
        plain.add(sphere, k % 2 ? "#e0654a" : "#f4f0e4", at(rod, T(0.02, 1.0, 0.03), S(0.03, 0.04, 0.03)));
        plain.add(new CylinderGeometry(0.02, 0.02, 0.1, 6), "#3a3a42", at(rod, T(0, 0.35, 0)));
      }
      return true;
    }
    case "shelf": {
      // A tall shelf unit with three shelves of jars, tins and boxes.
      for (const x of [-0.8, 0.8]) wood.add(box, "#7a5030", at(g, T(x, 0.8, 0), S(0.06, 1.6, 0.34)));
      wood.add(box, "#6a4426", at(g, T(0, 0.8, -0.15), S(1.6, 1.6, 0.03)));
      for (const y of [0.05, 0.55, 1.05, 1.57]) wood.add(box, "#8a5a33", at(g, T(0, y, 0), S(1.66, 0.05, 0.36)));
      for (const y of [0.57, 1.07]) {
        for (let k = 0; k < 5; k++) {
          const x = -0.65 + k * 0.32 + (rand() - 0.5) * 0.06;
          const h = 0.18 + rand() * 0.16;
          if (rand() < 0.55) {
            plain.add(new CylinderGeometry(0.07, 0.07, h, 8), pick(rand, JARS), at(g, T(x, y + 0.025 + h / 2, 0.02)));
            plain.add(new CylinderGeometry(0.075, 0.075, 0.03, 8), "#8a5a33", at(g, T(x, y + 0.04 + h, 0.02)));
          } else plain.add(box, pick(rand, ["#c8683e", "#3f7f9a", "#e9b43c", "#efe6c8"]), at(g, T(x, y + 0.025 + h / 2, 0.02), RY((rand() - 0.5) * 0.3), S(0.16, h, 0.14)));
        }
      }
      // The bottom shelf holds a basket and a coil of rope.
      plain.add(new CylinderGeometry(0.18, 0.15, 0.2, 10), "#b8864a", at(g, T(-0.4, 0.17, 0.02)));
      plain.add(new TorusGeometry(0.14, 0.04, 6, 12), "#c8b184", at(g, T(0.4, 0.12, 0.02), RX(Math.PI / 2)));
      return true;
    }
    case "rug": {
      // A flat oval rug with a darker border and two stripes.
      const base = pick(rand, ["#b8483a", "#3f7f9a", "#d9a640"]);
      plain.add(new CylinderGeometry(1, 1, 0.012, 24), "#4a3220", at(g, T(0, 0.006, 0), S(1.05, 1, 0.68)));
      plain.add(new CylinderGeometry(1, 1, 0.012, 24), base, at(g, T(0, 0.012, 0), S(0.97, 1, 0.62)));
      plain.add(new CylinderGeometry(1, 1, 0.012, 24), "#efe6c8", at(g, T(0, 0.018, 0), S(0.78, 1, 0.46)));
      plain.add(new CylinderGeometry(1, 1, 0.012, 24), base, at(g, T(0, 0.024, 0), S(0.62, 1, 0.36)));
      return true;
    }
    case "counter": {
      // The shop counter: a plank front, a pale top, a brass bell, a set of scales and a jar of sweets.
      wood.add(box, "#8a5a33", at(g, T(0, 0.45, 0), S(2.4, 0.9, 0.6)));
      for (let k = 0; k < 6; k++) wood.add(box, k % 2 ? "#7a5030" : "#9a6a3c", at(g, T(-1.0 + k * 0.4, 0.42, 0.305), S(0.37, 0.7, 0.012)));
      wood.add(box, "#c89a60", at(g, T(0, 0.93, 0.02), S(2.5, 0.06, 0.7)));
      plain.add(new CylinderGeometry(0.1, 0.12, 0.04, 12), BRASS, at(g, T(0.8, 0.98, 0.1)));
      plain.add(new SphereGeometry(0.075, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), BRASS, at(g, T(0.8, 1.0, 0.1)));
      plain.add(new CylinderGeometry(0.012, 0.012, 0.3, 5), "#3a3a42", at(g, T(-0.7, 1.08, 0.05)));
      plain.add(box, "#3a3a42", at(g, T(-0.7, 1.24, 0.05), S(0.5, 0.02, 0.02)));
      for (const x of [-0.93, -0.47]) plain.add(new CylinderGeometry(0.09, 0.07, 0.02, 10), BRASS, at(g, T(x, 1.2, 0.05)));
      plain.add(new CylinderGeometry(0.1, 0.1, 0.22, 10), "#e8b060", at(g, T(-0.1, 1.07, 0.15)));
      plain.add(new CylinderGeometry(0.105, 0.105, 0.03, 10), "#8a5a33", at(g, T(-0.1, 1.2, 0.15)));
      return true;
    }
    case "lens": {
      // The lighthouse's great lens: a brass base, a glowing glass drum ringed with brass bands, a bright lamp inside, and a brass cap.
      plain.add(new CylinderGeometry(0.55, 0.65, 0.3, 14), BRASS, at(g, T(0, 0.15, 0)));
      plain.add(new CylinderGeometry(0.4, 0.4, 1.0, 14), "#fff0b8", at(g, T(0, 0.8, 0)));
      for (const y of [0.45, 0.8, 1.15]) plain.add(new TorusGeometry(0.42, 0.035, 6, 20), BRASS, at(g, T(0, y, 0), RX(Math.PI / 2)));
      plain.add(sphere, "#ffffff", at(g, T(0, 0.8, 0), S(0.16, 0.2, 0.16)));
      plain.add(new ConeGeometry(0.46, 0.25, 14), BRASS, at(g, T(0, 1.42, 0)));
      return true;
    }
    case "crystal": {
      // A cluster of tall six-sided crystals leaning out of the floor, each lit from inside.
      const n = 4 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) {
        const a = rand() * Math.PI * 2;
        const h = 0.4 + rand() * 0.7;
        const r = 0.06 + rand() * 0.06;
        const d = k === 0 ? 0 : 0.12 + rand() * 0.2;
        const lean = k === 0 ? 0 : 0.2 + rand() * 0.25;
        const c = pick(rand, CRYSTALS);
        const base = at(g, RY(a), T(d, 0, 0), RZ(-lean));
        plain.add(new CylinderGeometry(r, r * 1.2, h, 6), c, at(base, T(0, h / 2, 0)));
        plain.add(new ConeGeometry(r, h * 0.3, 6), "#e8fbff", at(base, T(0, h + h * 0.15, 0)));
      }
      return true;
    }
    case "glowshroom": {
      const n = 3 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) {
        const a = rand() * Math.PI * 2;
        const d = rand() * 0.3;
        const h = 0.12 + rand() * 0.22;
        const r = 0.07 + rand() * 0.08;
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        plain.add(new CylinderGeometry(r * 0.3, r * 0.4, h, 6), "#e8e4d0", at(g, T(x, h / 2, z)));
        plain.add(new SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), pick(rand, SHROOMS), at(g, T(x, h, z), S(1, 0.7, 1)));
        for (let s = 0; s < 3; s++) plain.add(sphere, "#ffffff", at(g, T(x + Math.cos(s * 2.1) * r * 0.5, h + r * 0.5, z + Math.sin(s * 2.1) * r * 0.5), S(0.012, 0.012, 0.012)));
      }
      return true;
    }
    case "cavemouth": {
      // The dark mouth of a sea cave in a cliff: a black oval set in the wall, framed by a ring of boulders, a heavy lintel and moss.
      plain.add(new CylinderGeometry(1, 1, 0.06, 24), "#06080f", at(g, T(0, 0.95, 0.02), RX(Math.PI / 2), S(0.82, 1, 1.0)));
      const rocks = ["#7d7a74", "#8d8a82", "#6f6d68", "#9c988d"];
      for (let k = 0; k <= 10; k++) {
        const a = (k / 10) * Math.PI;
        const x = Math.cos(a) * 0.95;
        const y = 0.95 + Math.sin(a) * 1.0;
        const s = 0.22 + rand() * 0.12;
        plain.add(new IcosahedronGeometry(1, 1), pick(rand, rocks), at(g, T(x, y, 0.08), RY(rand() * 6), S(s * 1.1, s, s * 0.9)));
      }
      for (const x of [-1.0, 1.0]) for (let y = 0.2; y < 0.9; y += 0.35) plain.add(new IcosahedronGeometry(1, 1), pick(rand, rocks), at(g, T(x, y, 0.08), S(0.26, 0.22, 0.24)));
      plain.add(new IcosahedronGeometry(1, 1), "#8d8a82", at(g, T(0, 2.05, 0.06), S(0.9, 0.22, 0.28)));
      for (let k = 0; k < 4; k++) plain.add(sphere, "#5d8a3e", at(g, T(-0.6 + k * 0.4, 2.15, 0.15), S(0.2, 0.08, 0.14)));
      return true;
    }
    default:
      return false;
  }
}
