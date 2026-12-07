// The throne: a massive black gothic seat, almost demonic, built to the reference: sweeping crescent horns and a tall central spire, wing-like extensions with
// serrated edges and ribs, a carved skull-faced crest between smaller inner horns, scrolled armrests rolling out at the front, spiral scrollwork up the
// back, a deep reddish-brown cushion, and a flight of dark red stone steps. Built in the throne's own frame: the middle of its foot at the origin, the seat
// facing +z, about 3 units between the armrests and 11 to the tips of the horns.
import { Color, ConeGeometry, CylinderGeometry, Matrix4, Shape, SphereGeometry, TorusGeometry } from "three";
import { RX, RY, RZ, S, T, at, box, curveOf, extrudeShape, type KitLists, type Rand, pick, taperedTube } from "./kit";

const IRON = ["#17181d", "#1e1f25", "#26272e", "#2e3038"];
const IRON_HI = "#454853";
const BONE = "#3a3b43";
const CUSHION = "#4a1c15";
const CUSHION_DARK = "#33110e";

/** A spiral of a scroll in the x/y plane, `turns` turns, wound inward from radius `r0`, at depth z. */
function spiral(cx: number, cy: number, z: number, r0: number, turns: number, flip = 1): [number, number, number][] {
  const pts: [number, number, number][] = [];
  const n = Math.round(turns * 10);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    const r = r0 * (1 - t * 0.85);
    pts.push([cx + flip * Math.cos(a) * r, cy + Math.sin(a) * r, z]);
  }
  return pts;
}

export function buildThrone(k: KitLists, m: Matrix4, rand: Rand): void {
  const iron = () => pick(rand, IRON);
  // ---------------------------------------------------------------- plinth
  k.metal.add(box, IRON[0], at(m, T(0, 0.18, 0), S(7.4, 0.36, 3.5)));
  k.metal.add(box, IRON[1], at(m, T(0, 0.52, 0.02), S(6.5, 0.32, 3.1)));
  for (let i = 0; i < 9; i++) k.metal.add(new SphereGeometry(0.1, 6, 5), IRON_HI, at(m, T(-3.2 + i * 0.8, 0.46, 1.6), S(1, 1, 0.5)));
  // ---------------------------------------------------------------- seat block, cushion, tassels
  k.metal.add(box, IRON[2], at(m, T(0, 1.0, -0.05), S(3.3, 0.8, 2.4)));
  k.metal.add(box, IRON[0], at(m, T(0, 1.42, 0.06), S(3.5, 0.1, 2.5)));
  k.plain.add(new SphereGeometry(1, 16, 10), CUSHION, at(m, T(0, 1.62, 0.12), S(1.5, 0.22, 1.05)));
  k.plain.add(new SphereGeometry(1, 14, 8), CUSHION_DARK, at(m, T(0, 1.5, 0.55), S(1.45, 0.14, 0.7)));
  for (let i = 0; i < 6; i++) {
    const x = -1.2 + i * 0.48;
    k.plain.add(new SphereGeometry(0.045, 5, 4), "#c9a23d", at(m, T(x, 1.72, 0.12 + (i % 2) * 0.3)));
    k.plain.add(new CylinderGeometry(0.018, 0.028, 0.5, 4), CUSHION_DARK, at(m, T(x, 1.28, 1.2)));
  }
  // ---------------------------------------------------------------- armrests: thick rolls with scrolled fronts, on carved supports
  for (const side of [-1, 1]) {
    const x = side * 1.95;
    k.metal.add(box, IRON[1], at(m, T(x, 1.0, -0.1), S(0.95, 1.5, 2.1)));
    k.metal.add(new CylinderGeometry(0.46, 0.5, 2.5, 14), iron(), at(m, T(x, 2.0, -0.05), RX(Math.PI / 2)));
    // carved flutes along the roll
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI - Math.PI / 2;
      k.metal.add(new CylinderGeometry(0.05, 0.05, 2.45, 6), IRON_HI, at(m, T(x + Math.sin(a) * 0.46, 2.0 + Math.cos(a) * 0.46, -0.05), RX(Math.PI / 2)));
    }
    // the volute: a spiral scroll curling over the front end of the roll
    k.metal.add(taperedTube(curveOf(spiral(x, 2.05, 1.28, 0.5, 1.6, side)), 0.17, 0.05, 28, 8), IRON_HI, m);
    k.metal.add(new SphereGeometry(0.34, 12, 9), IRON[3], at(m, T(x, 2.05, 1.3)));
    // a rosette on the end and thorns along the top
    k.metal.add(new TorusGeometry(0.25, 0.05, 6, 14), IRON_HI, at(m, T(x, 2.05, 1.58)));
    for (let t = 0; t < 4; t++) k.metal.add(new ConeGeometry(0.07, 0.34, 5), IRON[0], at(m, T(x + side * 0.1, 2.52, -0.9 + t * 0.55)));
    // the stout pilaster rising behind each armrest, carved, to the wing
    k.metal.add(box, IRON[0], at(m, T(side * 2.12, 3.4, -0.85), S(0.55, 3.4, 0.7)));
    for (let r = 0; r < 4; r++) k.metal.add(new SphereGeometry(0.13, 6, 5), IRON_HI, at(m, T(side * 2.12, 2.4 + r * 0.7, -0.45), S(1, 1.2, 0.6)));
  }
  // ---------------------------------------------------------------- the back: a tall panel with a pointed top, a dark fabric inset, spiral scrollwork
  const back = new Shape();
  back.moveTo(-1.95, 0.9);
  back.lineTo(-1.95, 5.6);
  back.quadraticCurveTo(-1.8, 6.6, 0, 7.4);
  back.quadraticCurveTo(1.8, 6.6, 1.95, 5.6);
  back.lineTo(1.95, 0.9);
  back.closePath();
  k.metal.add(extrudeShape(back, 0.6, 0.04), IRON[1], at(m, T(0, 0, -1.25)));
  const inset = new Shape();
  inset.moveTo(-1.45, 1.5);
  inset.lineTo(-1.45, 4.6);
  inset.quadraticCurveTo(-1.35, 5.4, 0, 6.0);
  inset.quadraticCurveTo(1.35, 5.4, 1.45, 4.6);
  inset.lineTo(1.45, 1.5);
  inset.closePath();
  k.plain.add(extrudeShape(inset, 0.06, 0.01), CUSHION_DARK, at(m, T(0, 0, -0.68)));
  // raised border moulding round the inset
  for (const side of [-1, 1]) k.metal.add(box, IRON_HI, at(m, T(side * 1.5, 3.0, -0.62), S(0.1, 3.2, 0.1)));
  // spiral scrollwork on the fabric: two big scrolls each side, mirrored
  for (const side of [-1, 1]) {
    k.metal.add(taperedTube(curveOf(spiral(side * 0.82, 3.0, -0.6, 0.62, 1.9, side)), 0.075, 0.025, 32, 6), IRON_HI, m);
    k.metal.add(taperedTube(curveOf(spiral(side * 0.82, 4.45, -0.6, 0.5, 1.7, -side)), 0.065, 0.02, 28, 6), IRON_HI, m);
    k.metal.add(taperedTube(curveOf(spiral(side * 1.18, 1.95, -0.6, 0.36, 1.5, side)), 0.055, 0.02, 24, 6), IRON_HI, m);
  }
  // ---------------------------------------------------------------- the skull crest above the seat back: a face with brow, hollow eyes with a faint red ember, fangs
  const crest = at(m, T(0, 5.7, -0.55));
  k.metal.add(new SphereGeometry(0.78, 14, 10), BONE, at(crest, S(1, 1.2, 0.62)));
  k.metal.add(new SphereGeometry(0.5, 12, 8), IRON[2], at(crest, T(0, -0.62, 0.12), S(1, 0.9, 0.7)));
  for (const side of [-1, 1]) {
    k.metal.add(new SphereGeometry(0.2, 8, 6), "#08080a", at(crest, T(side * 0.3, 0.12, 0.32), S(1, 1.1, 0.5)));
    k.glow.add(new SphereGeometry(0.06, 6, 5), new Color().setRGB(1.5, 0.12, 0.06), at(crest, T(side * 0.3, 0.12, 0.38)));
    k.metal.add(box, IRON[0], at(crest, T(side * 0.34, 0.34, 0.38), RZ(side * -0.42), S(0.5, 0.1, 0.12)));
    k.metal.add(new ConeGeometry(0.07, 0.3, 5), BONE, at(crest, T(side * 0.18, -0.68, 0.42), RX(Math.PI)));
    k.metal.add(new ConeGeometry(0.05, 0.22, 5), BONE, at(crest, T(side * 0.06, -0.7, 0.44), RX(Math.PI)));
  }
  k.metal.add(new ConeGeometry(0.09, 0.2, 4), "#08080a", at(crest, T(0, -0.14, 0.46), RX(Math.PI)));
  // ---------------------------------------------------------------- the central spire and the four inner horns round it
  k.metal.add(new ConeGeometry(0.34, 4.6, 6), IRON[0], at(m, T(0, 9.7, -0.6)));
  k.metal.add(new CylinderGeometry(0.4, 0.55, 0.6, 6), IRON[2], at(m, T(0, 7.45, -0.6)));
  for (let i = 0; i < 3; i++) k.metal.add(new TorusGeometry(0.38 - i * 0.05, 0.05, 5, 10), IRON_HI, at(m, T(0, 7.9 + i * 0.9, -0.6), RX(Math.PI / 2)));
  const innerHorns: [number, [number, number, number][], number][] = [
    [1, [[0.7, 7.1, -0.6], [1.3, 8.0, -0.6], [1.5, 9.0, -0.6], [1.15, 9.7, -0.6]], 0.17],
    [1, [[1.45, 6.7, -0.65], [2.3, 7.5, -0.65], [2.75, 8.6, -0.65], [2.55, 9.5, -0.65]], 0.2],
  ];
  for (const side of [-1, 1]) for (const [, pts, r] of innerHorns) k.metal.add(taperedTube(curveOf(pts.map(([x, y, z]) => [x * side, y, z] as [number, number, number])), r, 0.01, 24, 7, 0.85), IRON[1], m);
  // ---------------------------------------------------------------- wings: broad panels sweeping out and up, with a serrated trailing edge and ribs
  for (const side of [-1, 1]) {
    const w = new Shape();
    const P = (x: number, y: number) => [x * side, y] as [number, number];
    w.moveTo(...P(1.95, 1.6));
    w.quadraticCurveTo(...(P(3.2, 2.0).concat(P(4.2, 3.4)) as [number, number, number, number]));
    w.quadraticCurveTo(...(P(5.2, 5.0).concat(P(5.3, 7.2)) as [number, number, number, number]));
    w.lineTo(...P(5.7, 8.6));
    // the trailing edge: spikes pointing down and out, with scalloped curves between
    const edge: [number, number][] = [[5.0, 7.0], [5.5, 6.0], [4.6, 5.9], [5.0, 4.8], [4.1, 4.7], [4.4, 3.5], [3.5, 3.5], [3.7, 2.4], [2.9, 2.5], [2.9, 1.6], [2.3, 1.7]];
    for (const [x, y] of edge) w.lineTo(...P(x, y));
    w.lineTo(...P(1.95, 1.1));
    w.closePath();
    const wm = at(m, T(side * 0.0, 0, -1.05), RY(-side * 0.32));
    k.metal.add(extrudeShape(w, 0.32, 0.03), IRON[2], wm);
    // ribs: tapering tubes along the wing from its root to the spikes
    const ribs: [number, number, number][][] = [
      [[2.2, 2.4, 0.4], [3.5, 3.6, 0.42], [4.7, 5.0, 0.42], [5.2, 6.8, 0.4]],
      [[2.1, 2.0, 0.4], [3.1, 2.8, 0.42], [3.9, 4.0, 0.42], [4.6, 5.4, 0.4]],
      [[2.1, 1.7, 0.4], [3.0, 2.2, 0.42], [3.6, 3.0, 0.42], [3.9, 4.0, 0.4]],
    ];
    for (const r of ribs) k.metal.add(taperedTube(curveOf(r.map(([x, y, z]) => [x * side, y, z] as [number, number, number])), 0.13, 0.03, 20, 6), IRON_HI, wm);
    // spikes along the leading edge
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const x = side * (2.4 + t * 3.1);
      const y = 1.9 + t * 6.2 + Math.sin(t * 3) * 0.2;
      k.metal.add(new ConeGeometry(0.09, 0.4 + (1 - t) * 0.1, 5), IRON[0], at(wm, T(x, y, 0.2), RZ(-side * (0.5 + t * 0.5))));
    }
    // the great crescent horn from the wing tip, sweeping up and curling in over the throne
    const tip = at(m, T(side * 0.0, 0, -1.05), RY(-side * 0.32));
    const horn = curveOf([[side * 5.5, 8.2, 0.15], [side * 6.3, 9.3, 0.1], [side * 6.2, 10.6, 0.0], [side * 5.3, 11.7, -0.1], [side * 4.1, 12.3, -0.2]]);
    const tubed = taperedTube(horn, 0.42, 0.015, 32, 8, 0.9);
    tubed.applyMatrix4(tip);
    k.metal.add(tubed, IRON[1], new Matrix4());
    // ridges ringing the horn near its base
    for (let r = 0; r < 4; r++) k.metal.add(new TorusGeometry(0.4 - r * 0.05, 0.035, 5, 10), IRON_HI, at(tip, T(side * (5.55 + r * 0.22), 8.45 + r * 0.45, 0.12), RZ(side * -0.7), RX(Math.PI / 2)));
  }
}
