// A knight in ancient full plate, a statue on a heavy pedestal: great helm with a visor and a ridge, gorget, pauldrons of overlapping lames, a barrelled
// breastplate over mail, arms folded down over the pommel of a greatsword planted point-down between the feet, tassets, cuisses, knee cops, greaves and
// pointed sabatons, a tattered cloak down the back. Rust, bronze and a green patina eat the metal. About 4.3 units tall on a 1.1 pedestal.
// Built in its own frame: the middle of the pedestal's foot at the origin, facing +z.
import { Color, ConeGeometry, CylinderGeometry, Matrix4, SphereGeometry, TorusGeometry } from "three";
import { BRONZE, IRON, RUST, RX, RY, RZ, S, STONE, STONE_DARK, STONE_LIGHT, T, at, box, type KitLists, type Rand, pick, range } from "./kit";

const PATINA = ["#3f7a72", "#4a8a7c", "#35675f"];
const STEEL = ["#5b5d66", "#4c4e57", "#6a6c75", "#3f414a"];

/** A piece of armour's colour: mostly dark aged steel, bronze trim, rust where it has been rained on, a touch of verdigris. */
function plate(rand: Rand, bias: number): string {
  const r = rand();
  if (r < 0.1 + bias * 0.16) return pick(rand, PATINA);
  if (r < 0.34 + bias * 0.3) return pick(rand, RUST);
  if (r < 0.52) return pick(rand, BRONZE);
  return new Color(pick(rand, STEEL)).offsetHSL(0, 0, range(rand, -0.05, 0.04)).getStyle();
}

export function buildKnight(k: KitLists, m: Matrix4, rand: Rand, rusty = 0.5): void {
  const P = () => plate(rand, rusty);
  const metal = (g: Parameters<typeof k.metal.add>[0], mm: Matrix4, c?: string) => k.metal.add(g, c ?? P(), mm);
  // ---------------------------------------------------------------- pedestal: a stepped plinth with a carved band and chipped corners
  k.stone.add(box, STONE_DARK, at(m, T(0, 0.15, 0), S(1.9, 0.3, 1.9)));
  k.stone.add(box, STONE[1], at(m, T(0, 0.62, 0), S(1.6, 0.66, 1.6)));
  k.stone.add(box, STONE_LIGHT, at(m, T(0, 1.0, 0), S(1.78, 0.14, 1.78)));
  for (const [dx, dz] of [[-1, 1], [1, 1]]) k.stone.add(new SphereGeometry(0.12, 6, 5), STONE_LIGHT, at(m, T(dx * 0.7, 0.62, dz * 0.82)));
  // a carved cat-head medallion on the front of the plinth
  k.stone.add(new CylinderGeometry(0.28, 0.28, 0.06, 14), STONE_DARK, at(m, T(0, 0.62, 0.82), RX(Math.PI / 2)));
  k.stone.add(new SphereGeometry(0.14, 8, 6), "#8a7a4a", at(m, T(0, 0.6, 0.86)));
  for (const s of [-1, 1]) k.stone.add(new ConeGeometry(0.07, 0.14, 4), "#8a7a4a", at(m, T(s * 0.09, 0.74, 0.86)));
  const y0 = 1.07;
  const base = at(m, T(0, y0, 0));
  // ---------------------------------------------------------------- feet and legs
  for (const s of [-1, 1]) {
    const leg = at(base, T(s * 0.34, 0, 0.05), RY(s * 0.1));
    // pointed sabaton, ankle, greave with a shin ridge, knee cop, cuisse
    metal(new ConeGeometry(0.17, 0.62, 6), at(leg, T(0, 0.12, 0.3), RX(Math.PI / 2), S(1.05, 1, 0.65)));
    metal(box, at(leg, T(0, 0.14, -0.02), S(0.34, 0.2, 0.46)));
    metal(new CylinderGeometry(0.16, 0.19, 0.2, 10), at(leg, T(0, 0.34, -0.02)));
    metal(new CylinderGeometry(0.17, 0.2, 0.82, 10), at(leg, T(0, 0.82, 0.0)));
    metal(box, at(leg, T(0, 0.82, 0.16), S(0.07, 0.78, 0.07)), pick(rand, BRONZE));
    metal(new SphereGeometry(0.19, 10, 8), at(leg, T(0, 1.28, 0.04), S(1.05, 0.95, 1.0)));
    metal(new ConeGeometry(0.07, 0.16, 5), at(leg, T(0, 1.28, 0.24), RX(Math.PI / 2)), pick(rand, BRONZE));
    metal(new CylinderGeometry(0.22, 0.18, 0.92, 10), at(leg, T(0, 1.8, -0.01)));
    // tasset plates hanging over the thighs
    for (let i = 0; i < 3; i++) metal(box, at(leg, T(0, 2.28 - i * 0.2, 0.1 - i * 0.015), RX(-0.05), S(0.52 - i * 0.03, 0.17, 0.08)));
  }
  // ---------------------------------------------------------------- hips, a mail skirt, belt
  metal(box, at(base, T(0, 2.34, 0), S(0.95, 0.2, 0.55)), "#2c2218");
  metal(new CylinderGeometry(0.48, 0.52, 0.2, 14), at(base, T(0, 2.2, 0), S(1.05, 1, 0.78)), "#4a4a52");
  metal(box, at(base, T(0, 2.4, 0.32), S(0.3, 0.2, 0.06)), pick(rand, BRONZE));
  // ---------------------------------------------------------------- torso: a barrelled breastplate with a central ridge, a waist of lames, mail below the arms
  metal(new SphereGeometry(0.62, 16, 12), at(base, T(0, 3.18, 0), S(1.0, 1.12, 0.72)));
  metal(new CylinderGeometry(0.5, 0.42, 0.5, 12), at(base, T(0, 2.66, 0), S(1.05, 1, 0.74)));
  for (let i = 0; i < 4; i++) metal(new TorusGeometry(0.46 - i * 0.012, 0.03, 5, 14), at(base, T(0, 2.52 + i * 0.1, 0.0), RX(Math.PI / 2), S(1.05, 0.76, 1)), pick(rand, BRONZE));
  metal(box, at(base, T(0, 3.2, 0.42), S(0.07, 0.95, 0.08)), pick(rand, BRONZE));
  // gorget: rings round the neck, then the helm
  for (let i = 0; i < 3; i++) metal(new CylinderGeometry(0.27 - i * 0.015, 0.31 - i * 0.015, 0.1, 12), at(base, T(0, 3.78 + i * 0.1, 0)), "#3c3e47");
  // ---------------------------------------------------------------- helm: a tall great helm with a rounded crown, a visor with eye slits, breaths, and a crest ridge
  const head = at(base, T(0, 4.28, 0.02));
  metal(new CylinderGeometry(0.31, 0.34, 0.66, 14), at(head), pick(rand, STEEL));
  metal(new SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), at(head, T(0, 0.33, 0)), pick(rand, STEEL));
  metal(box, at(head, T(0, 0.56, 0), S(0.05, 0.1, 0.62)), pick(rand, BRONZE));
  metal(box, at(head, T(0, 0.05, 0.325), S(0.5, 0.08, 0.06)), "#16161a");
  k.metal.add(box, "#0c0c0f", at(head, T(0, 0.05, 0.328), S(0.46, 0.04, 0.03)));
  metal(box, at(head, T(0, -0.12, 0.33), S(0.05, 0.46, 0.05)), pick(rand, BRONZE));
  for (let r = 0; r < 3; r++) for (let c = -2; c <= 2; c++) k.metal.add(new SphereGeometry(0.014, 4, 3), "#0c0c0f", at(head, T(c * 0.07 + (c > 0 ? 0.03 : -0.03) * 0 - 0.0, -0.2 - r * 0.07, 0.325)));
  metal(new CylinderGeometry(0.34, 0.35, 0.05, 14), at(head, T(0, -0.28, 0)), pick(rand, BRONZE));
  // ---------------------------------------------------------------- shoulders: pauldrons of overlapping lames, upper arms, couters, forearms crossed over the pommel
  for (const s of [-1, 1]) {
    const sh = at(base, T(s * 0.78, 3.68, 0), RZ(s * -0.35));
    for (let i = 0; i < 4; i++) metal(new SphereGeometry(0.34 - i * 0.02, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), at(sh, T(0, -i * 0.13, 0), S(1.15, 0.5, 1.0)));
    metal(new ConeGeometry(0.06, 0.14, 5), at(sh, T(0, 0.14, 0)), pick(rand, BRONZE));
    // upper arm hangs forward and down, elbow out
    metal(new CylinderGeometry(0.16, 0.14, 0.78, 10), at(base, T(s * 0.86, 3.16, 0.14), RX(0.2), RZ(s * 0.05)));
    metal(new SphereGeometry(0.17, 10, 8), at(base, T(s * 0.85, 2.72, 0.26)));
    metal(new ConeGeometry(0.07, 0.2, 5), at(base, T(s * 0.95, 2.72, 0.26), RZ(-s * Math.PI / 2)), pick(rand, BRONZE));
    // forearm sweeps in toward the centre over the sword's pommel
    metal(new CylinderGeometry(0.13, 0.15, 0.72, 10), at(base, T(s * 0.4, 2.7, 0.5), RZ(s * (Math.PI / 2 - 0.35)), RX(0.1)));
    metal(new SphereGeometry(0.15, 10, 8), at(base, T(s * 0.08, 2.74, 0.55), S(1.2, 0.9, 1.1)), "#2f2f36");
    for (let f = 0; f < 4; f++) metal(box, at(base, T(s * 0.08 - s * 0.05, 2.6 + f * 0.04, 0.66), S(0.2, 0.035, 0.06)), "#2c2c34");
  }
  // ---------------------------------------------------------------- the greatsword planted point-down: blade with a fuller, crossguard, grip and pommel
  const sword = at(base, T(0, 0, 0.6));
  metal(box, at(sword, T(0, 0.9, 0), S(0.17, 1.8, 0.04)), "#7a7b84");
  metal(box, at(sword, T(0, 0.9, 0.025), S(0.05, 1.7, 0.02)), "#4a4b52");
  metal(new ConeGeometry(0.085, 0.4, 4), at(sword, T(0, -0.0, 0), RX(Math.PI), RY(Math.PI / 4)), "#7a7b84");
  metal(box, at(sword, T(0, 1.86, 0), S(0.95, 0.09, 0.1)), pick(rand, BRONZE));
  for (const s of [-1, 1]) metal(new SphereGeometry(0.06, 6, 5), at(sword, T(s * 0.5, 1.86, 0)), pick(rand, BRONZE));
  metal(new CylinderGeometry(0.035, 0.035, 0.46, 8), at(sword, T(0, 2.14, 0)), "#2c2218");
  metal(new SphereGeometry(0.09, 8, 6), at(sword, T(0, 2.42, 0)), pick(rand, BRONZE));
  // ---------------------------------------------------------------- a tattered cloak down the back
  k.plain.add(box, "#2a1c1a", at(base, T(0, 2.45, -0.4), RX(0.06), S(1.15, 2.6, 0.05)));
  for (let i = 0; i < 6; i++) k.plain.add(box, "#2a1c1a", at(base, T(-0.5 + i * 0.2, 1.05 - rand() * 0.3, -0.42), RX(0.04), S(0.18, 0.5 + rand() * 0.4, 0.04)));
  // a little grime: dark streaks of old rain from the shoulders
  for (let i = 0; i < 8; i++) k.metal.add(box, "#25201c", at(base, T(range(rand, -0.6, 0.6), range(rand, 2.8, 3.6), range(rand, 0.2, 0.5)), S(0.03, range(rand, 0.15, 0.4), 0.02)));
  void IRON;
}
