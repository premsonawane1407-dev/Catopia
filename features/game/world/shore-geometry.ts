// The things that make a shore look like a shore, built in code: clumps of reeds with cattails, mossy boulders and floating lily
// pads with a few flowers. They go in the same merged "plain" mesh as the rest of the props (colour is in the vertices).
import { Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4 } from "three";
import type { PropSpecs } from "./map/load-map";
import { PartList, lcg } from "./part-list";
import { placementMatrix } from "./static-batch";

const REED_GREENS = ["#5c8a3c", "#6f9a45", "#4f7a36", "#82a64f", "#8a9a4a"];
const CATTAIL = "#5a3a22";
const ROCK_GREYS = ["#8d8a82", "#7d7a74", "#9c988d", "#6f6d68"];
const MOSS = ["#5d8a3e", "#4f7a36", "#6f9a45"];
const PAD_GREENS = ["#3f7a3a", "#4f8c42", "#5f9a48", "#356c33"];
const POST_WOODS = ["#6b4a2e", "#5c3f27", "#7a5535"];
const ROPE = "#c8b184";
const LILY_BLOOM = ["#f4a6c0", "#f8e8f0", "#ffd0e0"];

const pick = <A,>(rand: () => number, list: readonly A[]): A => list[Math.floor(rand() * list.length)];

export function buildShore(specs: Pick<PropSpecs, "reeds" | "rocks" | "lilies" | "posts">, plain: PartList): void {
  const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
  const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);

  // Reeds: tapering blades leaning a little this way and that, a few taller stems with a brown cattail head.
  const blade = new ConeGeometry(0.014, 1, 4);
  blade.translate(0, 0.512, 0);
  const head = new CylinderGeometry(0.028, 0.028, 0.16, 6);
  for (const r of specs.reeds) {
    const g = placementMatrix({ position: r.position });
    const rand = lcg(r.seed * 6151 + 29);
    const blades = Math.max(8, Math.round(r.radius * 46));
    for (let i = 0; i < blades; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * r.radius;
      const h = 0.45 + rand() * 0.6;
      const lean = (rand() - 0.5) * 0.5;
      const turn = rand() * Math.PI * 2;
      const base = g.clone().multiply(T(Math.cos(a) * d, 0, Math.sin(a) * d)).multiply(new Matrix4().makeRotationY(turn)).multiply(new Matrix4().makeRotationZ(lean));
      plain.add(blade, pick(rand, REED_GREENS), base.clone().multiply(S(1, h, 1)));
      if (rand() < 0.22) plain.add(head, CATTAIL, base.clone().multiply(T(0, h * 0.86, 0)));
    }
  }

  // Boulders: a few rounded rocks of different sizes, grey with a cap of moss on some.
  const rock = new IcosahedronGeometry(1, 1);
  for (const r of specs.rocks) {
    const g = placementMatrix({ position: r.position, scale: r.scale });
    const rand = lcg(r.seed * 7919 + 13);
    const n = 3 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i++) {
      const big = i === 0;
      const size = big ? 0.3 + rand() * 0.1 : 0.12 + rand() * 0.12;
      const a = rand() * Math.PI * 2;
      const d = big ? 0 : 0.25 + rand() * 0.25;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const height = size * (0.7 + rand() * 0.2);
      // The rock rests on the ground (its underside is on it).
      const m = g.clone().multiply(T(x, height, z)).multiply(new Matrix4().makeRotationY(rand() * 6)).multiply(S(size * (1 + rand() * 0.35), height, size * (0.9 + rand() * 0.3)));
      plain.add(rock, new Color(pick(rand, ROCK_GREYS)).multiplyScalar(0.92 + rand() * 0.16), m);
      if (rand() < 0.55) plain.add(rock, pick(rand, MOSS), g.clone().multiply(T(x, height * 1.78, z)).multiply(S(size * 0.78, size * 0.26, size * 0.74)));
    }
  }

  // Lily pads: flat green discs on the water, some with a small pink flower in the middle.
  const pad = new CylinderGeometry(1, 1, 0.012, 12);
  const petal = new ConeGeometry(0.05, 0.1, 5);
  for (const l of specs.lilies) {
    const g = placementMatrix({ position: l.position });
    const rand = lcg(l.seed * 4271 + 5);
    const pads = Math.max(3, Math.round(l.radius * 9));
    for (let i = 0; i < pads; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * l.radius;
      const s = 0.1 + rand() * 0.1;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      plain.add(pad, pick(rand, PAD_GREENS), g.clone().multiply(T(x, 0.02, z)).multiply(S(s, 1, s * (0.85 + rand() * 0.2))));
      if (rand() < 0.22) {
        const bloom = new Color(pick(rand, LILY_BLOOM)).multiplyScalar(1.15);
        for (let k = 0; k < 4; k++) plain.add(petal, bloom, g.clone().multiply(T(x, 0.08, z)).multiply(new Matrix4().makeRotationY((k / 4) * Math.PI * 2)).multiply(T(0.03, 0, 0)).multiply(new Matrix4().makeRotationZ(-0.5)));
      }
    }
  }

  // Mooring posts: a short round post with a rounded cap and a band of rope round the neck.
  const stem = new CylinderGeometry(0.07, 0.085, 1, 8);
  stem.translate(0, 0.5, 0);
  const knob = new CylinderGeometry(0.095, 0.08, 0.06, 8);
  const band = new CylinderGeometry(0.093, 0.093, 0.07, 8);
  for (const p of specs.posts) {
    const rand = lcg(p.seed * 3331 + 17);
    const g = placementMatrix({ position: p.position });
    plain.add(stem, pick(rand, POST_WOODS), g.clone().multiply(S(1, p.height, 1)));
    plain.add(knob, new Color(pick(rand, POST_WOODS)).multiplyScalar(0.85), g.clone().multiply(T(0, p.height + 0.02, 0)));
    plain.add(band, ROPE, g.clone().multiply(T(0, p.height * 0.78, 0)));
  }
}
