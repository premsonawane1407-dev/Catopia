// The side chambers' stone, wood and brass: brick walls with deep-set windows and the doors to the hall, a plank floor and a beamed ceiling, and everything in them:
// shelves of books, tables, chairs, barrels, crates, sacks, pews, an altar, cases of relics on plinths, suits of armour, chests, the hidden vault. In the
// hall's frame (see plan.ts). Merged into the same material groups as the hall (see kit.ts).
import { BufferGeometry, ConeGeometry, CylinderGeometry, LatheGeometry, Matrix4, SphereGeometry, TorusGeometry, Vector2 } from "three";
import { buildKnight } from "./knight-geometry";
import { candleStand, insignia, lectern, taperStick } from "./hall-geometry";
import { CASE_HEIGHT, PLINTH_TOP, type ChamberLayout, type Prop, type Relic } from "./chamber-layout";
import { CHAMBER_DOOR, ROOM_WALL, VAULT, type HallLayout } from "./layout";
import { panesOf, windowFrame } from "./windows";
import { BRONZE, GOLD, IRON, OAK, RX, RY, RZ, S, STONE, STONE_DARK, STONE_LIGHT, T, archRing, ashlar, at, box, lcg, ledge, mergeKit, newKit, onGround, pick, range, sconce, type KitLists, type Rand } from "./kit";

const I = () => new Matrix4();
const cyl = (rt: number, rb: number, h: number, seg = 10) => new CylinderGeometry(rt, rb, h, seg);
const FACE = 0.73;
/** The height of a chamber's ceiling above its floor. */
export const CEILING = 5.7;
/** The small medieval bricks of the chambers (warm and dark, the hall's walls being the cooler grey ashlar). */
export const BRICKS = ["#5d3e33", "#6b4638", "#503429", "#74503f", "#4a3128", "#664236"];
const BOOKS = ["#5a1e1c", "#3b2a1a", "#23402e", "#1f2f4a", "#6b4a1f", "#4a2840", "#7a2a22", "#2e3d3a", "#8a6a2a", "#3a1f2a"];
const CERAMIC = ["#8a6a4a", "#6a4a34", "#9a7a5a", "#5a4a3a", "#4a5a4a"];

// ---------------------------------------------------------------- props
function bookRow(k: KitLists, m: Matrix4, from: number, to: number, y: number, depth: number, rand: Rand, dense = 0.9): void {
  let x = from;
  while (x < to - 0.05) {
    const w = range(rand, 0.032, 0.085);
    if (rand() > dense) {
      x += range(rand, 0.15, 0.5);
      continue;
    }
    const h = range(rand, 0.26, 0.52);
    const d = range(rand, 0.22, 0.36);
    const lean = rand() < 0.07 ? range(rand, -0.25, 0.25) : 0;
    const col = pick(rand, BOOKS);
    k.plain.add(box, col, at(m, T(x + w / 2, y + h / 2, depth), RZ(lean), S(w, h, d)));
    // a gold band on the spine, a lighter page edge
    if (rand() < 0.6) k.plain.add(box, GOLD, at(m, T(x + w / 2, y + h * range(rand, 0.55, 0.8), depth + d / 2 + 0.003), RZ(lean), S(w + 0.004, 0.014, 0.008)));
    k.plain.add(box, "#cbbd98", at(m, T(x + w / 2, y + h / 2, depth - d / 2 + 0.004), RZ(lean), S(w * 0.9, h * 0.94, 0.008)));
    x += w + (lean ? 0.05 : 0.004);
  }
}

/** A bookcase: carcass, boards, rows of books and a cornice. `m` at the middle of its foot, front toward +z. */
function shelf(k: KitLists, m: Matrix4, w: number, h: number, rand: Rand, books = true): void {
  const wood = () => pick(rand, OAK);
  k.wood.add(box, "#2a1a10", at(m, T(0, h / 2, -0.25), S(w, h, 0.05)));
  for (const s of [-1, 1]) k.wood.add(box, wood(), at(m, T(s * (w / 2 - 0.03), h / 2, 0), S(0.07, h, 0.58)));
  k.wood.add(box, wood(), at(m, T(0, h + 0.04, 0.0), S(w + 0.14, 0.08, 0.66)));
  k.wood.add(box, wood(), at(m, T(0, h + 0.11, 0.04), S(w + 0.04, 0.06, 0.6)));
  k.wood.add(box, wood(), at(m, T(0, 0.06, 0.02), S(w, 0.12, 0.58)));
  const levels = Math.max(2, Math.round((h - 0.2) / 0.7));
  for (let i = 0; i <= levels; i++) {
    const y = 0.14 + (i * (h - 0.28)) / levels;
    k.wood.add(box, wood(), at(m, T(0, y, 0), S(w - 0.1, 0.04, 0.54)));
    if (books && i < levels) bookRow(k, m, -w / 2 + 0.1, w / 2 - 0.1, y + 0.02, 0.0, rand, 0.93);
  }
}

/** A table: a planked top, an apron, turned legs and a stretcher. `m` at the floor under its middle, length along x. */
function table(k: KitLists, m: Matrix4, w: number, d: number, rand: Rand): void {
  const wood = () => pick(rand, OAK);
  k.wood.add(box, wood(), at(m, T(0, 0.95, 0), S(w, 0.07, d)));
  k.wood.add(box, wood(), at(m, T(0, 0.88, 0), S(w - 0.12, 0.1, d - 0.12)));
  for (let i = 0; i < 4; i++) k.wood.add(box, "#2a1a10", at(m, T(0, 0.987, -d / 2 + ((i + 0.5) * d) / 4), S(w - 0.02, 0.008, 0.012)));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (w / 2 - 0.14);
      const z = sz * (d / 2 - 0.14);
      k.wood.add(cyl(0.05, 0.065, 0.84, 8), wood(), at(m, T(x, 0.42, z)));
      k.wood.add(new SphereGeometry(0.075, 8, 6), wood(), at(m, T(x, 0.6, z), S(1, 0.7, 1)));
      k.wood.add(box, wood(), at(m, T(x, 0.04, z), S(0.14, 0.08, 0.14)));
    }
    k.wood.add(box, wood(), at(m, T(sx * (w / 2 - 0.14), 0.2, 0), S(0.05, 0.05, d - 0.3)));
  }
  k.wood.add(box, wood(), at(m, T(0, 0.2, 0), S(w - 0.4, 0.05, 0.05)));
}

function chair(k: KitLists, m: Matrix4, rand: Rand): void {
  const wood = () => pick(rand, OAK);
  k.wood.add(box, wood(), at(m, T(0, 0.52, 0), S(0.52, 0.05, 0.5)));
  k.plain.add(box, "#6a1e22", at(m, T(0, 0.56, 0.02), S(0.46, 0.05, 0.44)));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) k.wood.add(box, wood(), at(m, T(sx * 0.22, 0.25, sz * 0.21), S(0.05, 0.5, 0.05)));
    k.wood.add(box, wood(), at(m, T(sx * 0.23, 1.0, -0.22), S(0.05, 1.0, 0.05)));
  }
  k.wood.add(box, wood(), at(m, T(0, 1.02, -0.22), S(0.5, 0.18, 0.04)));
  for (let i = 0; i < 3; i++) k.wood.add(box, wood(), at(m, T(-0.14 + i * 0.14, 0.82, -0.22), S(0.04, 0.4, 0.03)));
  k.wood.add(box, wood(), at(m, T(0, 1.14, -0.22), S(0.56, 0.06, 0.06)));
}

function stool(k: KitLists, m: Matrix4, rand: Rand): void {
  k.wood.add(cyl(0.24, 0.24, 0.05, 12), pick(rand, OAK), at(m, T(0, 0.55, 0)));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.wood.add(cyl(0.025, 0.035, 0.55, 6), pick(rand, OAK), at(m, T(Math.cos(a) * 0.15, 0.27, Math.sin(a) * 0.15), RZ(Math.cos(a) * 0.1), RX(-Math.sin(a) * 0.1)));
  }
}

/** A barrel on a lathe: staves bulging in the middle, three iron hoops, a lid. `m` at the foot. */
function barrel(k: KitLists, m: Matrix4, s: number, rand: Rand): void {
  const profile = [[0.0, 0], [0.34, 0], [0.37, 0.1], [0.43, 0.38], [0.45, 0.55], [0.43, 0.72], [0.37, 1.0], [0.34, 1.1], [0.0, 1.1]].map(([x, y]) => new Vector2(x * s, y * s));
  k.wood.add(new LatheGeometry(profile, 14), pick(rand, OAK), m);
  for (const [y, r] of [[0.14, 0.375], [0.55, 0.455], [0.96, 0.38]]) k.metal.add(new TorusGeometry(r * s, 0.022 * s, 5, 16), IRON[0], at(m, T(0, y * s, 0), RX(Math.PI / 2)));
  k.wood.add(cyl(0.3 * s, 0.3 * s, 0.03 * s, 12), "#3a2616", at(m, T(0, 1.1 * s, 0)));
}

function cask(k: KitLists, m: Matrix4, rand: Rand): void {
  // a large barrel on its side in a cradle: the lathe turned onto its flank
  barrel(k, at(m, T(0, 0.52, 0), RX(Math.PI / 2), T(0, -0.55, 0), S(1.2, 1.2, 1.2)), 1, rand);
  for (const z of [-0.4, 0.4]) k.wood.add(box, pick(rand, OAK), at(m, T(0, 0.1, z), S(0.9, 0.2, 0.1)));
  k.metal.add(cyl(0.05, 0.05, 0.14, 6), BRONZE[0], at(m, T(0, 0.46, 0.64), RX(Math.PI / 2)));
}

function crate(k: KitLists, m: Matrix4, rand: Rand): void {
  const wood = () => pick(rand, OAK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.wood.add(box, wood(), at(m, T(sx * 0.44, 0.475, sz * 0.44), S(0.09, 0.95, 0.09)));
  for (let i = 0; i < 4; i++) {
    const y = 0.14 + i * 0.22;
    for (const [sx, sz, w, d] of [[0, 1, 0.8, 0.03], [0, -1, 0.8, 0.03], [1, 0, 0.03, 0.8], [-1, 0, 0.03, 0.8]] as const) k.wood.add(box, wood(), at(m, T(sx * 0.47, y, sz * 0.47), S(sx ? 0.03 : w, 0.17, sz ? 0.03 : d)));
  }
  k.wood.add(box, wood(), at(m, T(0, 0.96, 0), S(0.98, 0.04, 0.98)));
  k.metal.add(box, IRON[0], at(m, T(0, 0.5, 0.485), S(0.2, 0.08, 0.02)));
}

function sack(k: KitLists, m: Matrix4, rand: Rand): void {
  const col = pick(rand, ["#8a7a5a", "#7a6a4a", "#9a8a68", "#6a5a42"]);
  k.plain.add(new SphereGeometry(0.34, 10, 8), col, at(m, T(0, 0.26, 0), S(1, 0.85, 0.9)));
  k.plain.add(new ConeGeometry(0.14, 0.26, 7), col, at(m, T(0, 0.58, 0), RZ(range(rand, -0.2, 0.2))));
  k.plain.add(cyl(0.07, 0.06, 0.04, 8), "#4a3a22", at(m, T(0, 0.5, 0)));
  k.plain.add(new SphereGeometry(0.06, 6, 5), col, at(m, T(0.06, 0.7, 0), S(1, 0.8, 1)));
}

function jars(k: KitLists, m: Matrix4, w: number, rand: Rand): void {
  const jar = new LatheGeometry([[0.0, 0], [0.08, 0], [0.1, 0.05], [0.12, 0.16], [0.1, 0.24], [0.06, 0.28], [0.065, 0.33], [0.0, 0.33]].map(([x, y]) => new Vector2(x, y)), 8);
  for (const y of [0.18, 0.88, 1.58]) {
    for (let x = -w / 2 + 0.25; x < w / 2 - 0.2; x += range(rand, 0.22, 0.34)) {
      const glass = rand() < 0.35;
      k.plain.add(jar, glass ? pick(rand, ["#3a6a4a", "#4a7a5a", "#6a4a2a"]) : pick(rand, CERAMIC), at(m, T(x, y + 0.02, 0.03), S(range(rand, 0.85, 1.2), range(rand, 0.8, 1.4), range(rand, 0.85, 1.2))));
    }
  }
}

/** A scatter of loose straw on the floor. */
function hay(k: KitLists, m: Matrix4, w: number, d: number, rand: Rand): void {
  for (let i = 0; i < 70; i++) {
    k.plain.add(box, pick(rand, ["#a8903a", "#98803a", "#b89c4a", "#8a7430"]), at(m, T(range(rand, -w / 2, w / 2), 0.02 + rand() * 0.07, range(rand, -d / 2, d / 2)), RY(rand() * Math.PI), RZ(range(rand, -0.3, 0.3)), S(range(rand, 0.35, 0.7), 0.012, 0.014)));
  }
}

function bookstack(k: KitLists, m: Matrix4, rand: Rand): void {
  for (let i = 0; i < 5; i++) {
    const w = range(rand, 0.34, 0.5);
    k.plain.add(box, pick(rand, BOOKS), at(m, T(range(rand, -0.03, 0.03), 0.03 + i * 0.07, range(rand, -0.03, 0.03)), RY(range(rand, -0.5, 0.5)), S(w, 0.065, w * 0.72)));
  }
}

function ladder(k: KitLists, m: Matrix4, rand: Rand): void {
  // leaning against a bookcase: rails and rungs, tilted back
  const lean = at(m, RX(-0.12));
  for (const s of [-1, 1]) k.wood.add(box, pick(rand, OAK), at(lean, T(s * 0.26, 1.7, 0), S(0.06, 3.4, 0.07)));
  for (let i = 0; i < 9; i++) k.wood.add(cyl(0.022, 0.022, 0.5, 6), pick(rand, OAK), at(lean, T(0, 0.35 + i * 0.34, 0), RZ(Math.PI / 2)));
}

function globe(k: KitLists, m: Matrix4, rand: Rand): void {
  k.wood.add(cyl(0.2, 0.28, 0.12, 12), pick(rand, OAK), at(m, T(0, 0.06, 0)));
  k.wood.add(cyl(0.05, 0.07, 0.9, 8), pick(rand, OAK), at(m, T(0, 0.55, 0)));
  k.plain.add(new SphereGeometry(0.36, 18, 12), "#2f5a6a", at(m, T(0, 1.32, 0)));
  for (let i = 0; i < 7; i++) k.plain.add(new SphereGeometry(range(rand, 0.07, 0.14), 6, 5), pick(rand, ["#6a7a3a", "#8a7a4a", "#587238"]), at(m, T(range(rand, -0.25, 0.25), 1.32 + range(rand, -0.25, 0.25), 0.2 + rand() * 0.1), S(1.3, 1, 0.5)));
  k.metal.add(new TorusGeometry(0.4, 0.018, 6, 28), BRONZE[1], at(m, T(0, 1.32, 0), RY(0.5), RZ(0.4)));
  k.metal.add(new TorusGeometry(0.4, 0.014, 6, 28), BRONZE[0], at(m, T(0, 1.32, 0), RX(Math.PI / 2), RZ(0.4)));
}

function pew(k: KitLists, m: Matrix4, w: number, rand: Rand): void {
  const wood = () => pick(rand, OAK);
  k.wood.add(box, wood(), at(m, T(0, 0.5, 0), S(w, 0.07, 0.5)));
  k.wood.add(box, wood(), at(m, T(0, 0.95, -0.26), S(w, 0.62, 0.06)));
  k.wood.add(box, wood(), at(m, T(0, 1.28, -0.26), S(w + 0.1, 0.07, 0.1)));
  for (const s of [-1, 1]) {
    k.wood.add(box, wood(), at(m, T(s * (w / 2 + 0.02), 0.62, -0.05), S(0.1, 1.24, 0.66)));
    k.wood.add(new SphereGeometry(0.1, 8, 6), wood(), at(m, T(s * (w / 2 + 0.02), 1.3, 0.2)));
    k.wood.add(box, wood(), at(m, T(s * (w / 2 - 0.2), 0.12, 0.2), S(0.05, 0.06, 0.34)));
  }
  k.plain.add(box, "#5a1a1e", at(m, T(0, 0.55, 0.0), S(w - 0.1, 0.05, 0.44)));
}

function chest(k: KitLists, m: Matrix4, w: number, open: boolean, rand: Rand): void {
  const d = 0.66;
  k.wood.add(box, pick(rand, OAK), at(m, T(0, 0.28, 0), S(w, 0.56, d)));
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) k.metal.add(box, IRON[0], at(m, T(x, 0.28, 0), S(0.1, 0.58, d + 0.02)));
  for (const y of [0.1, 0.46]) k.metal.add(box, IRON[1], at(m, T(0, y, d / 2 + 0.005), S(w + 0.02, 0.05, 0.015)));
  const lid = at(m, T(0, 0.56, -d / 2), open ? RX(-1.25) : RX(0));
  k.wood.add(new CylinderGeometry(d / 2, d / 2, w, 12, 1, false, 0, Math.PI), pick(rand, OAK), at(lid, T(0, 0, d / 2), RZ(Math.PI / 2), RY(Math.PI / 2), RX(0)));
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) k.metal.add(new CylinderGeometry(d / 2 + 0.01, d / 2 + 0.01, 0.1, 12, 1, false, 0, Math.PI), IRON[0], at(lid, T(x, 0, d / 2), RZ(Math.PI / 2), RY(Math.PI / 2)));
  k.metal.add(box, BRONZE[1], at(m, T(0, 0.52, d / 2 + 0.02), S(0.14, 0.16, 0.03)));
  if (open) {
    // gold heaped inside, a few coins fallen over the rim
    for (let i = 0; i < 46; i++) k.metal.add(new CylinderGeometry(0.045, 0.045, 0.012, 8), pick(rand, [GOLD, "#d8b24a", "#b8922f"]), at(m, T(range(rand, -w / 2 + 0.15, w / 2 - 0.15), 0.57 + rand() * 0.07, range(rand, -d / 2 + 0.12, d / 2 - 0.12)), RX(range(rand, -0.5, 0.5)), RZ(range(rand, -0.5, 0.5))));
    for (let i = 0; i < 6; i++) k.metal.add(new CylinderGeometry(0.045, 0.045, 0.012, 8), GOLD, at(m, T(range(rand, -0.4, 0.4), 0.01, d / 2 + range(rand, 0.08, 0.5)), RX(Math.PI / 2 * 0), S(1, 1, 1)));
    k.metal.add(new SphereGeometry(0.06, 8, 6), "#8a1a2a", at(m, T(0.2, 0.62, 0.05)));
    k.metal.add(new SphereGeometry(0.05, 8, 6), "#1a5a8a", at(m, T(-0.25, 0.61, -0.1)));
  }
}

/** A suit of plate armour on a stand (the statue knight's smaller, brighter cousin). */
function armour(k: KitLists, m: Matrix4, rand: Rand): void {
  buildKnight(k, at(m, T(0, 0, 0), S(0.52, 0.52, 0.52)), rand, 0.05);
}

// ---------------------------------------------------------------- the relics
const GEMS = ["#9a1a2c", "#1a5a9a", "#1a8a5a", "#8a2a8a"];
function relic(k: KitLists, m: Matrix4, which: Relic, rand: Rand): void {
  // m at the middle of the plinth's top
  switch (which) {
    case "crown": {
      k.plain.add(cyl(0.2, 0.2, 0.09, 18), "#5a1a22", at(m, T(0, 0.045, 0)));
      k.metal.add(new TorusGeometry(0.19, 0.03, 8, 22), GOLD, at(m, T(0, 0.12, 0), RX(Math.PI / 2)));
      k.metal.add(new TorusGeometry(0.19, 0.025, 8, 22), GOLD, at(m, T(0, 0.28, 0), RX(Math.PI / 2)));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.metal.add(new ConeGeometry(0.045, 0.2, 5), GOLD, at(m, T(Math.cos(a) * 0.19, 0.3, Math.sin(a) * 0.19)));
        k.metal.add(new SphereGeometry(0.03, 7, 5), pick(rand, GEMS), at(m, T(Math.cos(a) * 0.19, 0.2, Math.sin(a) * 0.19)));
        k.metal.add(new SphereGeometry(0.02, 6, 4), "#f4e8c8", at(m, T(Math.cos(a) * 0.19, 0.41, Math.sin(a) * 0.19)));
      }
      break;
    }
    case "scepter": {
      k.plain.add(box, "#5a1a22", at(m, T(0, 0.03, 0), S(0.7, 0.06, 0.2)));
      k.metal.add(cyl(0.025, 0.025, 0.62, 8), GOLD, at(m, T(0, 0.1, 0), RZ(Math.PI / 2)));
      k.metal.add(new SphereGeometry(0.07, 12, 8), GOLD, at(m, T(0.34, 0.1, 0)));
      k.metal.add(new SphereGeometry(0.045, 10, 8), "#9a1a2c", at(m, T(0.34, 0.1, 0.06)));
      for (let i = 0; i < 5; i++) k.metal.add(new TorusGeometry(0.03, 0.01, 5, 10), BRONZE[1], at(m, T(-0.25 + i * 0.11, 0.1, 0), RY(Math.PI / 2)));
      break;
    }
    case "idol": {
      k.metal.add(cyl(0.18, 0.2, 0.06, 14), BRONZE[0], at(m, T(0, 0.03, 0)));
      k.metal.add(new SphereGeometry(0.14, 12, 9), GOLD, at(m, T(0, 0.22, 0), S(1, 1.25, 0.95)));
      k.metal.add(new SphereGeometry(0.095, 12, 9), GOLD, at(m, T(0, 0.42, 0.01)));
      for (const s of [-1, 1]) {
        k.metal.add(new ConeGeometry(0.035, 0.08, 4), GOLD, at(m, T(s * 0.055, 0.5, 0), RY(Math.PI / 4)));
        k.metal.add(new SphereGeometry(0.014, 6, 5), "#101010", at(m, T(s * 0.038, 0.43, 0.085)));
      }
      k.metal.add(new TorusGeometry(0.12, 0.022, 6, 16), GOLD, at(m, T(0.0, 0.08, 0.1), RX(Math.PI / 2)));
      k.metal.add(new CylinderGeometry(0.018, 0.018, 0.22, 6), GOLD, at(m, T(-0.1, 0.12, -0.12), RZ(0.9)));
      break;
    }
    case "collar": {
      k.plain.add(cyl(0.16, 0.18, 0.1, 16), "#1a2a4a", at(m, T(0, 0.05, 0)));
      k.plain.add(new TorusGeometry(0.12, 0.028, 8, 22), "#8a1a2c", at(m, T(0, 0.14, 0), RX(Math.PI / 2)));
      k.metal.add(new SphereGeometry(0.045, 10, 8), GOLD, at(m, T(0, 0.1, 0.13)));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        k.metal.add(new SphereGeometry(0.016, 6, 5), pick(rand, GEMS), at(m, T(Math.cos(a) * 0.12, 0.17, Math.sin(a) * 0.12)));
      }
      break;
    }
    case "orb": {
      k.metal.add(cyl(0.1, 0.14, 0.08, 12), BRONZE[0], at(m, T(0, 0.04, 0)));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        k.metal.add(new ConeGeometry(0.03, 0.12, 5), BRONZE[1], at(m, T(Math.cos(a) * 0.08, 0.13, Math.sin(a) * 0.08), RZ(-Math.cos(a) * 0.5), RX(Math.sin(a) * 0.5)));
      }
      k.glow.add(new SphereGeometry(0.15, 18, 12), "#6fa8ff", at(m, T(0, 0.27, 0)));
      break;
    }
  }
}

/** A stone plinth with a brass-framed glass case on it (the glass is drawn separately), the relic inside. */
function plinth(k: KitLists, m: Matrix4, rand: Rand, which: Relic | undefined, caseHeight = CASE_HEIGHT): void {
  k.stone.add(box, STONE_DARK, at(m, T(0, 0.08, 0), S(1.05, 0.16, 1.05)));
  k.stone.add(box, STONE[1], at(m, T(0, 0.7, 0), S(0.84, 1.1, 0.84)));
  k.stone.add(box, STONE_LIGHT, at(m, T(0, 1.3, 0), S(0.98, 0.1, 0.98)));
  k.stone.add(box, STONE[3], at(m, T(0, 1.22, 0), S(0.9, 0.08, 0.9)));
  insignia(k, at(m, T(0, 0.7, 0.43)), 0.4);
  if (!which) return;
  const frame = at(m, T(0, PLINTH_TOP, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.metal.add(box, BRONZE[1], at(frame, T(sx * 0.4, caseHeight / 2, sz * 0.4), S(0.035, caseHeight, 0.035)));
  for (const y of [0.0, caseHeight]) for (const [w, d, x, z] of [[0.83, 0.035, 0, 0.4], [0.83, 0.035, 0, -0.4], [0.035, 0.83, 0.4, 0], [0.035, 0.83, -0.4, 0]] as const) k.metal.add(box, BRONZE[1], at(frame, T(x, y, z), S(w, 0.035, d)));
  k.metal.add(box, BRONZE[0], at(frame, T(0, caseHeight + 0.035, 0), S(0.86, 0.03, 0.86)));
  k.plain.add(box, "#1d1214", at(frame, T(0, 0.015, 0), S(0.78, 0.03, 0.78)));
  // the case is lit: a warm pool on its floor under the relic, and a lamp's glowing lens in the underside of its cap (its light is in kingdom-meshes.tsx)
  k.glow.add(cyl(0.3, 0.3, 0.006, 24), "#ffb866", at(frame, T(0, 0.032, 0)));
  k.glow.add(cyl(0.11, 0.15, 0.02, 14), "#ffe2a8", at(frame, T(0, caseHeight - 0.012, 0)));
  relic(k, at(frame, T(0, 0.03, 0)), which, rand);
}

function altar(k: KitLists, m: Matrix4, w: number, rand: Rand): void {
  k.stone.add(box, STONE_DARK, at(m, T(0, 0.12, 0), S(w + 0.3, 0.24, 1.25)));
  k.stone.add(box, STONE[1], at(m, T(0, 0.74, 0), S(w, 1.0, 0.95)));
  k.stone.add(box, STONE_LIGHT, at(m, T(0, 1.28, 0), S(w + 0.16, 0.1, 1.08)));
  k.plain.add(box, "#6a1a22", at(m, T(0, 0.85, 0.5), S(w * 0.72, 0.8, 0.03)));
  k.plain.add(box, GOLD, at(m, T(0, 0.46, 0.52), S(w * 0.72, 0.03, 0.02)));
  k.plain.add(box, "#6a1a22", at(m, T(0, 1.335, 0), S(w * 0.5, 0.012, 0.78)));
  relic(k, at(m, T(0, 1.34, 0.0)), "idol", rand);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) k.stone.add(box, STONE[(i + 1) % 3], at(m, T(s * (w / 2 + 0.5 - i * 0.0), 0.08 + i * 0.0, 0), S(0.05, 0.02, 0.02)));
  }
  insignia(k, at(m, T(0, 0.78, 0.5)), 0.7);
}

// ---------------------------------------------------------------- the build
export function buildChamberGeometries(layout: HallLayout): Record<keyof KitLists, BufferGeometry> {
  const k = newKit();
  const oy = layout.origin[1];
  onGround(k, oy);
  for (const c of layout.chambers) {
    const rand = lcg(c.props[0]?.seed ?? 77);
    const side = c.side;
    const sgn = side;
    const zc = (c.zN + c.zS) / 2;
    const len = c.zS - c.zN;
    const hallX = sgn * c.x0;
    const outerX = sgn * c.x1;
    const doorZ = CHAMBER_DOORS[c.id] ?? zc;
    const brick = { course: 0.3, palette: BRICKS };
    const face = (x: number, z: number, rot: number, y = 0) => at(I(), T(x, y, z), RY(rot), T(0, 0, -FACE));
    // -------------------------------------------------------------- walls, from inside
    // the hall's wall: its door is cut right through it at the door's own z, so the wall is made in two strips round the door
    if (c.id !== "vault") {
      const n0 = c.zN;
      const s1 = c.zS;
      const doorStrip0 = doorZ - 1.7;
      const doorStrip1 = doorZ + 1.7;
      const strip = (z0: number, z1: number, door: boolean) => {
        if (z1 - z0 < 0.05) return;
        const m = face(hallX, (z0 + z1) / 2, sgn * (Math.PI / 2));
        ashlar(k, m, z1 - z0, CEILING, 1.0, rand, door ? { ...brick, opening: { w: CHAMBER_DOOR.width, spring: CHAMBER_DOOR.spring }, through: true } : { ...brick, moss: 0.25 });
      };
      strip(n0, doorStrip0, false);
      strip(doorStrip0, doorStrip1, true);
      strip(doorStrip1, s1, false);
    } else {
      ashlar(k, face(hallX, zc, sgn * (Math.PI / 2)), len, CEILING, 1.0, rand, { ...brick, moss: 0.4 });
    }
    // the outer wall, with its windows cut right through
    // windows that open through the wall (the glass sits in the thickness of the wall); a self-lit panel (casts: false) is only framed on the wall's face
    const outerWins = c.windows.filter((w) => Math.abs(Math.abs(w.position[0]) - c.x1) < 0.5);
    const cuts = outerWins.filter((w) => w.casts).sort((p, q) => p.position[2] - q.position[2]);
    let cursor = c.zN;
    const outerStrip = (z0: number, z1: number, w?: (typeof cuts)[number]) => {
      if (z1 - z0 < 0.05) return;
      const m = face(outerX, (z0 + z1) / 2, -sgn * (Math.PI / 2));
      if (w) {
        const pane = panesOf(w)[0];
        ashlar(k, m, z1 - z0, CEILING, 1.0, rand, { ...brick, opening: { w: w.width, spring: pane.spring, y0: w.position[1] - w.height / 2 }, through: true });
      } else ashlar(k, m, z1 - z0, CEILING, 1.0, rand, { ...brick, moss: 0.35 });
    };
    for (const w of cuts) {
      outerStrip(cursor, w.position[2] - 0.85, undefined);
      outerStrip(w.position[2] - 0.85, w.position[2] + 0.85, w);
      cursor = w.position[2] + 0.85;
    }
    outerStrip(cursor, c.zS, undefined);
    for (const w of outerWins) windowFrame(k, at(I(), T(outerX, w.position[1] - w.height / 2, w.position[2]), RY(w.facing)), w, rand, { depth: w.casts ? 0.5 : 0.2 });
    // the north and south walls
    const xm = (c.x0 + c.x1) / 2;
    const wid = c.x1 - c.x0;
    ashlar(k, face(sgn * xm, c.zN, 0), wid, CEILING, 1.0, rand, { ...brick, moss: 0.3 });
    ashlar(k, face(sgn * xm, c.zS, Math.PI), wid, CEILING, 1.0, rand, { ...brick, moss: 0.3 });
    // skirting and a picture rail round the room
    ledge(k, at(I(), T(sgn * xm, 0.0, c.zN + 0.04)), wid, 0.3, 0.1, STONE[3]);
    ledge(k, at(I(), T(sgn * xm, 0.0, c.zS - 0.04)), wid, 0.3, 0.1, STONE[3]);
    ledge(k, at(I(), T(sgn * xm, CEILING - 0.3, c.zN + 0.05)), wid, 0.3, 0.14, STONE_LIGHT);
    ledge(k, at(I(), T(sgn * xm, CEILING - 0.3, c.zS - 0.05)), wid, 0.3, 0.14, STONE_LIGHT);
    // the door's mouldings on the chamber's side
    if (c.id !== "vault") {
      const dm = at(I(), T(hallX, 0, doorZ), RY(sgn * (Math.PI / 2)));
      const cw = CHAMBER_DOOR.width;
      const cs = CHAMBER_DOOR.spring;
      k.stone.add(archRing(cw, cs, 0.26, 0.12), STONE_LIGHT, at(dm, T(0, 0, 0.02)));
      k.stone.add(archRing(cw + 0.5, cs + 0.12, 0.2, 0.1), STONE[1], at(dm, T(0, 0, 0.06)));
      for (const j of [-1, 1]) k.stone.add(box, STONE[2], at(dm, T(j * (cw / 2 + 0.3), 0.5, 0.1), S(0.16, 1.0, 0.16)));
    }
    // -------------------------------------------------------------- floor: planks and flags, and a ceiling of beams
    const floorX = sgn * xm;
    if (c.kind === "library" || c.kind === "vault") {
      for (let x = c.x0 + 0.15; x < c.x1 - 0.05; x += 0.34) k.wood.add(box, pick(rand, OAK), at(I(), T(sgn * x, 0.012, zc), S(0.31, 0.024, len - 0.2)));
    } else {
      // dark flagstones
      for (let x = c.x0 + 0.5; x < c.x1; x += 1.0) for (let z = c.zN + 0.5; z < c.zS; z += 1.0 + (Math.floor(x) % 2) * 0.0) k.stone.add(box, pick(rand, [STONE_DARK, STONE[2], STONE[4]]), at(I(), T(sgn * x, 0.01, z), S(0.96, 0.02, 0.96)));
    }
    k.plain.add(box, "#17120f", at(I(), T(floorX, CEILING + 0.1, zc), S(wid + 0.2, 0.2, len + 0.2)));
    for (let z = c.zN + 0.7; z < c.zS - 0.3; z += 1.35) {
      k.wood.add(box, pick(rand, OAK), at(I(), T(floorX, CEILING - 0.14, z), S(wid, 0.28, 0.24)));
      for (const s of [-1, 1]) k.wood.add(box, pick(rand, OAK), at(I(), T(floorX + s * (wid / 2 - 0.3), CEILING - 0.42, z), RZ(s * 0.6), S(0.5, 0.1, 0.16)));
    }
    for (let x = c.x0 + 0.7; x < c.x1 - 0.2; x += 1.6) k.wood.add(box, pick(rand, OAK), at(I(), T(sgn * x, CEILING - 0.07, zc), S(0.18, 0.14, len)));
    // -------------------------------------------------------------- furnishings
    for (const p of c.props) buildProp(k, p, c, rand);
    // iron: sconces, tapers, candle stands
    for (const f of c.fires) {
      const fm = at(I(), T(f.position[0], f.position[1], f.position[2]), RY(f.facing));
      if (f.kind === "sconce") {
        sconce(k, fm);
        k.plain.add(box, "#17120f", at(fm, T(0, 0.9, 0.012), S(0.34, 1.0, 0.01)));
      } else if (f.kind === "candle") candleStand(k, fm, f.scale, rand);
      else if (f.kind === "taper") taperStick(k, fm, f.scale, rand);
    }
    void ROOM_WALL;
    void VAULT;
  }
  return mergeKit(k);
}

/** Where each chamber's door is (z on the hall's wall); the vault has none. */
const CHAMBER_DOORS: Record<string, number> = { library: 9.8, relics: 9.8, storeroom: -11.8, chapel: -11.8 };

function buildProp(k: KitLists, p: Prop, c: ChamberLayout, rand: Rand): void {
  const m = at(I(), T(p.position[0], p.position[1], p.position[2]), RY(p.rotationY));
  const r = lcg(p.seed);
  switch (p.kind) {
    case "shelf":
      shelf(k, m, p.w || 2.0, 3.8, r);
      break;
    case "lowshelf":
      shelf(k, m, p.w || 2.0, 2.0, r);
      break;
    case "table":
      table(k, m, p.w || 2.6, p.d || 1.1, r);
      break;
    case "roundtable": {
      k.wood.add(cyl(0.12, 0.2, 0.9, 10), pick(r, OAK), at(m, T(0, 0.45, 0)));
      k.wood.add(cyl(0.9 * (p.w || 1), 0.9 * (p.w || 1), 0.07, 22), pick(r, OAK), at(m, T(0, 0.95, 0)));
      k.wood.add(cyl(0.45, 0.5, 0.06, 14), pick(r, OAK), at(m, T(0, 0.05, 0)));
      k.plain.add(cyl(0.7 * (p.w || 1), 0.7 * (p.w || 1), 0.012, 20), "#cdbb8a", at(m, T(0, 0.99, 0)));
      for (let i = 0; i < 5; i++) k.plain.add(box, "#7a5a2a", at(m, T(range(r, -0.4, 0.4), 1.0, range(r, -0.4, 0.4)), RY(r() * Math.PI), S(0.2, 0.004, 0.012)));
      break;
    }
    case "chair":
      chair(k, m, r);
      break;
    case "stool":
      stool(k, m, r);
      break;
    case "barrel":
      barrel(k, m, 1, r);
      break;
    case "cask":
      cask(k, m, r);
      break;
    case "crate":
      crate(k, m, r);
      break;
    case "sack":
      sack(k, m, r);
      break;
    case "jars":
      jars(k, m, p.w || 2.0, r);
      break;
    case "hay":
      hay(k, m, p.w || 2, p.d || 1.5, r);
      break;
    case "bookstack":
      bookstack(k, m, r);
      break;
    case "ladder":
      ladder(k, m, r);
      break;
    case "globe":
      globe(k, m, r);
      break;
    case "lectern":
      lectern(k, m, r);
      break;
    case "pew":
      pew(k, m, p.w || 2.1, r);
      break;
    case "chest":
      chest(k, m, p.w || 1.1, c.id === "vault" && p.position[0] < -12, r);
      break;
    case "armour":
      armour(k, m, r);
      break;
    case "altar":
      altar(k, m, p.w || 2.4, r);
      break;
    case "plinth":
      plinth(k, m, r, c.relics[p.id]);
      break;
    case "rug":
      break;
  }
  void rand;
}
