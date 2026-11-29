// The animals of the seaside as small merged meshes with colour in the vertices: a gull (body with head, beak and legs, and two
// wings that pivot at the shoulder), a crab (shell, eyes, claws and legs) and a butterfly's two wings. Each faces +x.
import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Matrix4, SphereGeometry } from "three";
import { PartList } from "./part-list";

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);
const RZ = (a: number) => new Matrix4().makeRotationZ(a);
const RY = (a: number) => new Matrix4().makeRotationY(a);
const at = (...steps: Matrix4[]) => steps.reduce((m, s) => m.multiply(s), new Matrix4());

export interface CreatureGeometries {
  gull: [BufferGeometry, BufferGeometry, BufferGeometry];
  crab: [BufferGeometry];
  butterfly: [BufferGeometry, BufferGeometry];
}

export function buildCreatureGeometries(): CreatureGeometries {
  const sphere = new SphereGeometry(1, 10, 8);
  const box = new BoxGeometry(1, 1, 1);

  // A gull, standing: white body and head, grey back, orange beak and legs, a dark eye. About 0.4 long.
  const body = new PartList();
  body.add(sphere, "#f4f2ec", at(T(0, 0.17, 0), S(0.2, 0.11, 0.09)));
  body.add(sphere, "#b8c0c8", at(T(-0.02, 0.21, 0), S(0.16, 0.06, 0.085)));
  body.add(sphere, "#f4f2ec", at(T(0.15, 0.27, 0), S(0.065, 0.065, 0.06)));
  body.add(new ConeGeometry(0.02, 0.09, 5), "#f0a030", at(T(0.23, 0.265, 0), RZ(-Math.PI / 2 - 0.15)));
  body.add(sphere, "#2a2a32", at(T(0.18, 0.29, 0.04), S(0.012, 0.012, 0.012)));
  body.add(sphere, "#2a2a32", at(T(0.18, 0.29, -0.04), S(0.012, 0.012, 0.012)));
  body.add(new ConeGeometry(0.05, 0.14, 4), "#e4e0d8", at(T(-0.22, 0.18, 0), RZ(Math.PI / 2 + 0.2), S(1, 1, 0.5)));
  for (const z of [-0.035, 0.035]) body.add(new CylinderGeometry(0.008, 0.008, 0.11, 4), "#f0a030", at(T(0.01, 0.055, z)));
  const wing = (side: 1 | -1) => {
    const w = new PartList();
    // A long tapering wing: a pale inner part with a dark grey tip, reaching out along z.
    w.add(box, "#f0eee8", at(T(0, 0, side * 0.12), S(0.16, 0.012, 0.24)));
    w.add(box, "#9aa4ae", at(T(-0.01, 0, side * 0.3), S(0.13, 0.012, 0.14)));
    w.add(box, "#33353c", at(T(-0.02, 0, side * 0.42), S(0.09, 0.012, 0.1)));
    return w.merge();
  };

  // A crab: a wide red-orange shell, two eyes on stalks, two raised claws and six legs.
  const crab = new PartList();
  crab.add(sphere, "#d9553f", at(T(0, 0.04, 0), S(0.07, 0.035, 0.05)));
  crab.add(sphere, "#e8743a", at(T(0, 0.055, 0), S(0.05, 0.02, 0.035)));
  for (const z of [-0.018, 0.018]) {
    crab.add(new CylinderGeometry(0.004, 0.004, 0.03, 4), "#d9553f", at(T(0.04, 0.085, z)));
    crab.add(sphere, "#1a1a22", at(T(0.04, 0.1, z), S(0.009, 0.009, 0.009)));
  }
  for (const z of [-1, 1]) {
    crab.add(box, "#d9553f", at(T(0.05, 0.05, z * 0.065), S(0.03, 0.012, 0.035)));
    crab.add(sphere, "#e8743a", at(T(0.075, 0.062, z * 0.085), S(0.026, 0.018, 0.02)));
    for (let k = 0; k < 3; k++) crab.add(box, "#c9482f", at(T(-0.02 + k * 0.025, 0.02, z * 0.07), RY(z * 0.2), S(0.012, 0.01, 0.06)));
  }

  // A butterfly: two broad wings with a dark vein, pivoting at the body.
  const bwing = (side: 1 | -1) => {
    const w = new PartList();
    w.add(box, "#ffffff", at(T(0.01, 0, side * 0.04), S(0.07, 0.004, 0.08)));
    w.add(box, "#d8d0c8", at(T(-0.03, 0, side * 0.035), S(0.04, 0.004, 0.06)));
    return w.merge();
  };
  return { gull: [body.merge(), wing(1), wing(-1)], crab: [crab.merge()], butterfly: [bwing(1), bwing(-1)] };
}
