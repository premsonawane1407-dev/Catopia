// The Forgotten Castle's outside, built in code from its layout: a compact gothic keep with a pointed great doorway and a steep gable, two round
// flanking towers with slate spires, ruined curtain walls and corner towers, a stair between parapets, cat statues, torch stands and braziers,
// all grown over with moss, roots and vines. Merged into material groups (see kit.ts).
import { Color, ConeGeometry, Matrix4, Vector3, CylinderGeometry, SphereGeometry } from "three";
import { BACK, FRONT, LANDING_HEIGHT, STAIR_HALF, STAIR_RUN, type GateLayout, type Tower, type WallRun } from "./layout";

import { GOLD, MOSS, RUST, S, STONE, STONE_LIGHT, SLATE, T, RX, RY, RZ, archRing, archSlab, ashlar, at, box, brazier, buttress, column, lcg, leafClump, ledge, mergeKit, mossFringe, newKit, onGround, pick, pinnacle, range, root, sconce, wallRoot, spire, stoneCat, torchStand, towerShaft, vine, type KitLists, type Rand } from "./kit";
import { windowFrame } from "./windows";

/** Where the chambers' blocks end: the south block's north face and the north block's south face (in the hall's frame). */
const SOUTH_BLOCK_N = 4.9;
const NORTH_BLOCK_S = -7.7;

export function buildGateGeometries(layout: GateLayout) {
  const k = newKit();
  const [gx, ground, gz] = layout.origin;
  const base = ground + LANDING_HEIGHT;
  const rand = lcg(layout.towers[0]?.seed ?? 7);
  const frontZ = layout.keep.zFront;
  const keep = layout.keep;
  onGround(k, base);

  // ---------------------------------------------------------------- the keep's front: ashlar with the great doorway, string courses, quoins, buttresses
  const keepW = keep.x * 2;
  const doorW = layout.doorway.width;
  const spring = layout.doorway.height - doorW * 0.866;
  const face = at(new Matrix4(), T(gx, base, frontZ - 0.5));
  ashlar(k, face, keepW, keep.height, 1.0, rand, { opening: { w: doorW, spring }, through: true, moss: 0.9 });
  // a plinth course round the foot and two string courses
  ledge(k, at(new Matrix4(), T(gx, base, frontZ + 0.04)), keepW + 0.3, 0.42, 0.36, STONE[3]);
  ledge(k, at(new Matrix4(), T(gx, base + keep.height * 0.52, frontZ + 0.06)), keepW + 0.14, 0.22, 0.24);
  ledge(k, at(new Matrix4(), T(gx, base + keep.height - 0.1, frontZ + 0.12)), keepW + 0.5, 0.34, 0.5, STONE_LIGHT);
  // the doorway: three stepped orders of mouldings, jamb shafts with capitals, a label (hood) and a finial
  const ringY = base;
  k.stone.add(archRing(doorW, spring, 0.34, 0.16), STONE_LIGHT, at(new Matrix4(), T(gx, ringY, frontZ + 0.04)));
  k.stone.add(archRing(doorW + 0.68, spring + 0.2, 0.3, 0.12), STONE[1], at(new Matrix4(), T(gx, ringY, frontZ + 0.1)));
  k.stone.add(archRing(doorW + 1.28, spring + 0.38, 0.24, 0.1), STONE[4], at(new Matrix4(), T(gx, ringY, frontZ + 0.15)));
  k.stone.add(archRing(doorW + 1.76, spring + 0.5, 0.14, 0.2), STONE_LIGHT, at(new Matrix4(), T(gx, ringY, frontZ + 0.2)));
  for (const side of [-1, 1]) {
    column(k, at(new Matrix4(), T(gx + side * (doorW / 2 + 0.34), base, frontZ + 0.25), S(0.5, 0.52, 0.5)), 0.28, spring + 0.9, rand, { shafts: 0 });
    pinnacle(k, at(new Matrix4(), T(gx + side * (doorW / 2 + 1.1), base + spring + 1.0, frontZ + 0.14)), 0.7, 0.2);
  }
  k.stone.add(new ConeGeometry(0.2, 0.55, 4), STONE_LIGHT, at(new Matrix4(), T(gx, base + layout.doorway.height + 1.18, frontZ + 0.3), RY(Math.PI / 4)));
  k.stone.add(new SphereGeometry(0.17, 6, 5), STONE_LIGHT, at(new Matrix4(), T(gx, base + layout.doorway.height + 0.9, frontZ + 0.3)));
  // (the great doors' leaves stand open inside the hall, which the cat walks into: see hall-geometry.ts)
  // an iron-banded threshold and worn steps in front of it
  k.stone.add(box, STONE[3], at(new Matrix4(), T(gx, base + 0.04, frontZ + 0.3), S(doorW + 0.5, 0.1, 0.8)));
  // buttresses at the front corners with pinnacles
  for (const side of [-1, 1]) {
    buttress(k, at(new Matrix4(), T(gx + side * (keep.x - 0.5), base, frontZ + 0.4)), 1.1, keep.height - 1.0, 0.8, rand);
    // gargoyle cats crouched on the eaves corners
    stoneCat(k, at(new Matrix4(), T(gx + side * (keep.x + 0.05), base + keep.height + 0.05, frontZ + 0.1), RY(side * -0.3), S(0.55, 0.55, 0.55)), rand);
  }

  // the gable: ashlar clipped to the slope, coping, a rose window's surround, a finial
  const gableH = keep.ridge - keep.height;
  const half = keep.x + 0.05;
  const gableM = at(new Matrix4(), T(gx, base + keep.height, frontZ - 0.5));
  ashlar(k, gableM, keepW, gableH, 1.0, rand, { halfWidthAt: (y) => half * (1 - y / gableH), course: 0.55 });
  const slope = Math.atan2(gableH, half);
  const slopeLen = Math.hypot(half, gableH);
  for (const side of [-1, 1]) {
    // verge stone along each slope, with crockets
    k.stone.add(box, STONE_LIGHT, at(new Matrix4(), T(gx + side * half * 0.5, base + keep.height + gableH * 0.5 + 0.12, frontZ + 0.16), RZ(-side * slope), S(slopeLen + 0.5, 0.34, 0.5)));
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      k.stone.add(new ConeGeometry(0.1, 0.34, 4), STONE_LIGHT, at(new Matrix4(), T(gx + side * half * (1 - t) * 0.98, base + keep.height + gableH * t + 0.45, frontZ + 0.2), RY(Math.PI / 4)));
    }
  }
  pinnacle(k, at(new Matrix4(), T(gx, base + keep.ridge + 0.1, frontZ + 0.1)), 1.0, 0.36);
  k.plain.add(box, GOLD, at(new Matrix4(), T(gx, base + keep.ridge + 1.9, frontZ + 0.1), S(0.08, 0.7, 0.08)));
  k.plain.add(box, GOLD, at(new Matrix4(), T(gx, base + keep.ridge + 2.05, frontZ + 0.1), S(0.4, 0.08, 0.08)));

  // the roof behind the gable: two slate slopes running back to the keep's rear, with courses, a ridge and crockets
  const rzFront = frontZ - 0.2;
  const rLen = keep.zFront - keep.zBack + 0.6;
  const rise = keep.ridge - keep.height;
  const slopeW = Math.hypot(keep.x + 0.5, rise);
  const ang = Math.atan2(rise, keep.x + 0.5);
  const courses = Math.round(slopeW / 0.5);
  // each course is a row of single slates, staggered like a real roof (every other course starts half a slate in), each a little different in thickness, tilt and tone,
  // the odd one slipped a little out of line: not one long slab
  const slateLen = 0.5;
  const slates = Math.max(1, Math.round(rLen / slateLen));
  const step = rLen / slates;
  for (const side of [-1, 1]) {
    for (let c = 0; c < courses; c++) {
      const t = (c + 0.5) / courses;
      const lx = gx + side * (keep.x + 0.4 - Math.cos(ang) * (t * slopeW));
      const ly = base + keep.height - 0.1 + Math.sin(ang) * (t * slopeW);
      // the slates' spans along the roof, from the front to the back: whole ones, or a half at each end of the staggered courses
      const spans: [number, number][] = [];
      if (c % 2) {
        spans.push([rzFront, rzFront - step / 2]);
        for (let i = 0; i < slates - 1; i++) spans.push([rzFront - (i + 0.5) * step, rzFront - (i + 1.5) * step]);
        spans.push([rzFront - (slates - 0.5) * step, rzFront - rLen]);
      } else for (let i = 0; i < slates; i++) spans.push([rzFront - i * step, rzFront - (i + 1) * step]);
      for (const [z0, z1] of spans) {
        const slipped = rand() < 0.04;
        // (a slate slipped out of line rides a little proud of its course and a little down the slope)
        const lift = slipped ? 0.05 : 0;
        const down = slipped ? 0.07 : 0;
        const x = lx + side * (Math.cos(ang) * down) - side * Math.sin(ang) * lift;
        const y = ly - Math.sin(ang) * down + Math.cos(ang) * lift;
        k.slate.add(
          box,
          pick(rand, SLATE),
          at(new Matrix4(), T(x, y, (z0 + z1) / 2), RZ(-side * ang + (rand() - 0.5) * 0.03), RX((rand() - 0.5) * 0.05), S(slopeW / courses + 0.1, 0.07 + (c % 2) * 0.02 + rand() * 0.015, Math.abs(z0 - z1) * 1.03)),
        );
      }
    }
  }
  k.slate.add(box, SLATE[3], at(new Matrix4(), T(gx, base + keep.ridge + 0.05, rzFront - rLen / 2), S(0.34, 0.16, rLen + 0.1)));
  for (let i = 0; i < 9; i++) k.slate.add(new ConeGeometry(0.1, 0.34, 4), SLATE[2], at(new Matrix4(), T(gx, base + keep.ridge + 0.3, rzFront - (rLen * (i + 0.5)) / 9), RY(Math.PI / 4)));
  // chimney stacks standing out of the slopes, with a cap and a pair of pots; and a slender flèche on the ridge, over the middle of the nave
  for (const [side, along] of [[-1, 0.2], [1, 0.34], [-1, 0.62], [1, 0.82]] as const) {
    const t = 0.58;
    const cx = gx + side * (keep.x + 0.4 - Math.cos(ang) * (t * slopeW));
    const cy = base + keep.height - 0.1 + Math.sin(ang) * (t * slopeW);
    const cz = rzFront - rLen * along;
    k.stone.add(box, pick(rand, STONE), at(new Matrix4(), T(cx, cy + 1.0, cz), S(0.95, 2.6, 0.95)));
    k.stone.add(box, STONE_LIGHT, at(new Matrix4(), T(cx, cy + 2.4, cz), S(1.2, 0.2, 1.2)));
    k.stone.add(box, STONE[2], at(new Matrix4(), T(cx, cy - 0.1, cz), S(1.15, 0.4, 1.15)));
    for (const dz of [-0.2, 0.2]) k.plain.add(new CylinderGeometry(0.15, 0.19, 0.55, 8), pick(rand, RUST), at(new Matrix4(), T(cx, cy + 2.78, cz + dz)));
  }
  const fleche = at(new Matrix4(), T(gx, base + keep.ridge + 0.12, rzFront - rLen * 0.47));
  k.stone.add(box, STONE[1], at(fleche, T(0, 0.45, 0), S(1.5, 0.9, 1.5)));
  k.stone.add(box, STONE_LIGHT, at(fleche, T(0, 0.95, 0), S(1.75, 0.16, 1.75)));
  spire(k, at(fleche, T(0, 1.0, 0)), 0.78, 6.2, rand);
  // the rear wall block, so the keep is solid from behind the roof
  k.stone.add(box, STONE[2], at(new Matrix4(), T(gx, base + keep.height / 2, keep.zBack + 0.1), S(keepW, keep.height, 0.5)));
  for (const side of [-1, 1]) k.stone.add(box, STONE[1], at(new Matrix4(), T(gx + side * (keep.x - 0.1), base + keep.height / 2, (frontZ + keep.zBack) / 2), S(0.45, keep.height, frontZ - keep.zBack)));

  // ---------------------------------------------------------------- the wings: battlemented blocks either side of the nave at both ends, their front flush with the facade
  buildWings(k, layout, base, rand);
  // ---------------------------------------------------------------- towers
  layout.towers.forEach((t) => buildTower(k, t, base, rand, layout));
  // ---------------------------------------------------------------- walls
  layout.walls.forEach((w) => buildWall(k, w, base, rand));

  // ---------------------------------------------------------------- windows' stone and iron (the glass is drawn by the glass component)
  for (const win of layout.windows) {
    const m = at(new Matrix4(), T(win.position[0], win.position[1] - win.height / 2, win.position[2]), RY(win.facing));
    windowFrame(k, m, win, rand);
  }

  // ---------------------------------------------------------------- the stair: parapets, newels, braziers, statues, torch stands, sconces
  for (const side of [-1, 1]) {
    const px = gx + side * (STAIR_HALF + 0.3);
    const run = STAIR_RUN + 0.6;
    ashlar(k, at(new Matrix4(), T(px + side * 0.0, ground, gz - run / 2 + 0.3), RY(side * -Math.PI / 2 + Math.PI)), run, ground + LANDING_HEIGHT + 0.7 - ground, 0.6, rand, { course: 0.4, moss: 0.8 });
    // capstone and a newel post with a ball at the foot
    k.stone.add(box, STONE_LIGHT, at(new Matrix4(), T(px, base + 0.74, gz - run / 2 + 0.3), S(0.8, 0.12, run + 0.1)));
    k.stone.add(box, STONE[1], at(new Matrix4(), T(px, ground + 0.9, gz + 0.35), S(0.7, 1.8, 0.7)));
    k.stone.add(new SphereGeometry(0.28, 8, 6), STONE_LIGHT, at(new Matrix4(), T(px, ground + 2.05, gz + 0.35)));
  }
  for (const s of layout.statues) {
    if (s.kind === "cat") stoneCat(k, at(new Matrix4(), T(s.position[0], s.position[1], s.position[2]), RY(s.facing), S(s.scale, s.scale, s.scale)), lcg(s.seed));
  }
  for (const f of layout.fires) {
    const m = at(new Matrix4(), T(f.position[0], f.position[1], f.position[2]));
    if (f.kind === "torch") torchStand(k, m, 2.1);
    else if (f.kind === "brazier") brazier(k, at(m), f.scale, rand);
    else if (f.kind === "sconce") sconce(k, at(new Matrix4(), T(f.position[0], f.position[1], f.position[2]), RY(0)));
  }
  // the standing torches' bases get a ring of fallen leaves; the braziers stand on small plinths
  for (const f of layout.fires.filter((x) => x.kind === "brazier")) k.stone.add(new CylinderGeometry(0.62, 0.7, 0.2, 10), STONE[3], at(new Matrix4(), T(f.position[0], f.position[1] + 0.1, f.position[2])));

  // ---------------------------------------------------------------- the jungle's hold on it: roots over the steps and the base, vines, leaf clumps
  growth(k, layout, base, ground, rand);
  return mergeKit(k);
}

/** The masonry either side of the nave: the chambers' blocks at the front and at the back of the castle. Faces in coursed stone where they are seen, plain slabs elsewhere, a flat roof with a parapet and merlons. */
function buildWings(k: KitLists, layout: GateLayout, base: number, rand: Rand): void {
  const { keep, wings } = layout;
  const gx = layout.origin[0];
  const frontZ = keep.zFront;
  const backZ = keep.zBack;
  const h = wings.height;
  const width = wings.x1 - wings.x0;
  const blocks = [
    { z0: frontZ - (FRONT - SOUTH_BLOCK_N), z1: frontZ, front: true },
    { z0: backZ, z1: backZ + (NORTH_BLOCK_S - BACK), front: false },
  ];
  for (const side of [-1, 1] as const) {
    const cx = gx + side * (wings.x0 + width / 2);
    for (const b of blocks) {
      const depth = b.z1 - b.z0;
      const cz = (b.z0 + b.z1) / 2;
      if (b.front) {
        // the face seen from the forecourt, in coursed stone, with a plinth and two string courses
        ashlar(k, at(new Matrix4(), T(cx, base, frontZ - 0.5)), width, h, 1.0, rand, { moss: 1.0 });
        ledge(k, at(new Matrix4(), T(cx, base, frontZ + 0.04)), width + 0.2, 0.4, 0.34, STONE[3]);
        ledge(k, at(new Matrix4(), T(cx, base + h * 0.5, frontZ + 0.06)), width + 0.1, 0.2, 0.22);
      } else {
        k.stone.add(box, STONE[2], at(new Matrix4(), T(cx, base + h / 2, b.z0 + 0.25), S(width, h, 0.5)));
      }
      // the outer flank, the faces toward the waist, and the back/front of the block behind the face
      k.stone.add(box, STONE[1], at(new Matrix4(), T(gx + side * (wings.x1 - 0.2), base + h / 2, cz), S(0.4, h, depth)));
      k.stone.add(box, STONE[0], at(new Matrix4(), T(cx, base + h / 2, b.front ? b.z0 + 0.2 : b.z1 - 0.2), S(width, h, 0.4)));
      // the roof: a slab of old lead, the parapet's coping and its merlons round the outside edges
      k.slate.add(box, SLATE[0], at(new Matrix4(), T(cx, base + h + 0.1, cz), S(width + 0.1, 0.3, depth + 0.1)));
      k.stone.add(box, STONE_LIGHT, at(new Matrix4(), T(gx + side * (wings.x1 - 0.2), base + h + 0.42, cz), S(0.56, 0.12, depth + 0.1)));
      const edgeZ = b.front ? b.z1 - 0.2 : b.z0 + 0.2;
      k.stone.add(box, STONE_LIGHT, at(new Matrix4(), T(cx, base + h + 0.42, edgeZ), S(width + 0.1, 0.12, 0.56)));
      const merlon = (x: number, z: number, alongX: boolean) => {
        if (rand() < 0.12) return;
        k.stone.add(box, pick(rand, STONE), at(new Matrix4(), T(x, base + h + 0.98, z), S(alongX ? 0.64 : 0.34, 0.95, alongX ? 0.34 : 0.64)));
      };
      const nz = Math.max(2, Math.floor(depth / 1.15));
      for (let i = 0; i < nz; i++) merlon(gx + side * (wings.x1 - 0.2), b.z0 + ((i + 0.5) * depth) / nz, false);
      const nx = Math.max(2, Math.floor(width / 1.15));
      for (let i = 0; i < nx; i++) merlon(cx - width / 2 + ((i + 0.5) * width) / nx, edgeZ, true);
      // a stone cat crouched on the corner, and moss along the coping
      stoneCat(k, at(new Matrix4(), T(gx + side * (wings.x1 - 0.2), base + h + 0.5, b.front ? b.z1 - 0.2 : b.z0 + 0.2), RY(side * (b.front ? -0.35 : Math.PI + 0.35)), S(0.5, 0.5, 0.5)), rand);
    }
  }
}

function buildTower(k: KitLists, t: Tower, base: number, rand: Rand, layout: GateLayout): void {
  const r2 = lcg(t.seed * 13 + 5);
  const m = at(new Matrix4(), T(t.x, base, t.z));
  const top = towerShaft(k, m, t.r, t.h, r2, { broken: t.ruined, taper: 0.05 });
  // slit windows spread over the face the camera sees (south, +z): a dark pointed embrasure with a dim lit slit behind
  const rows = Math.max(1, Math.floor((t.h - 3) / 2.8));
  for (let i = 0; i < t.slits; i++) {
    const a = t.slits === 1 ? 0 : -1.0 + (2.0 * i) / (t.slits - 1);
    const y = 2.6 + (i % rows) * 2.7 + (i % 2) * 0.5;
    if (y > t.h - 1.6) continue;
    const rr = t.r * (1 - 0.05 * (y / t.h));
    const sm = at(m, RY(a), T(0, y, rr * 0.97));
    k.stone.add(archRing(0.26, 0.5, 0.09, 0.14), STONE_LIGHT, at(sm, T(0, -0.1, 0.02)));
    k.plain.add(archSlab(0.26, 0.5, 0.01), "#0a0709", at(sm, T(0, -0.1, 0.0)));
    k.glow.add(archSlab(0.14, 0.4, 0.01), new Color().setRGB(1.5, 0.62, 0.18), at(sm, T(0, -0.04, 0.012)));
  }
  if (!t.ruined) {
    spire(k, at(m, T(0, top.top, 0)), top.rTop * 1.05, t.spire, r2);
  } else {
    // a fallen crown: rubble at the foot and ragged teeth of stone at the top, with a young tree growing from it
    rubble(k, r2, new Vector3(t.x + 1.2, base, t.z + t.r + 0.8), 2.0, 14);
    leafClump(k, at(m, T(0.3, t.h - 0.4, 0.3)), 1.8, r2, 9);
    for (let i = 0; i < 6; i++) vine(k, r2, new Vector3(t.x + range(r2, -t.r, t.r) * 0.8, base + t.h - 0.2, t.z + t.r * 0.9), range(r2, 3, 7));
    return;
  }
  // vines hanging from the machicolated ring, moss at the foot and on the ledges
  for (let i = 0; i < 5; i++) {
    const a = range(r2, -1.4, 1.4);
    vine(k, r2, new Vector3(t.x + Math.sin(a) * t.r * 1.25, base + t.h + 0.15, t.z + Math.cos(a) * t.r * 1.25), range(r2, 3, 8.5));
  }
  mossFringe(k, r2, at(m, T(0, 0.9, t.r * 1.2)), t.r * 2, 2.4, 1.0);
  void layout;
}

function buildWall(k: KitLists, w: WallRun, base: number, rand: Rand): void {
  const alongX = w.from[1] === w.to[1];
  const len = Math.abs(alongX ? w.to[0] - w.from[0] : w.to[1] - w.from[1]);
  const midX = (w.from[0] + w.to[0]) / 2;
  const midZ = (w.from[1] + w.to[1]) / 2;
  const turn = alongX ? 0 : -Math.PI / 2;
  const m = at(new Matrix4(), T(midX, base, midZ), RY(turn));
  const stretches: [number, number][] = w.broken ? ([[0, w.broken[0]], [w.broken[1], 1]] as [number, number][]).filter(([s, e]) => e - s > 0.01) : [[0, 1]];
  for (const [s, e] of stretches) {
    const sl = (e - s) * len;
    const cx = (-len / 2) + ((s + e) / 2) * len;
    const sm = at(m, T(cx, 0, 0));
    // both long faces in coursed stone, a core between, a walkway slab, and merlons along the outer (south) edge
    ashlar(k, at(sm, T(0, 0, w.thickness / 2 - 0.5)), sl, w.height, 1.0, rand, { moss: 1.0 });
    ashlar(k, at(sm, RY(Math.PI), T(0, 0, w.thickness / 2 - 0.5)), sl, w.height, 1.0, rand);
    k.stone.add(box, STONE[2], at(sm, T(0, w.height / 2, 0), S(sl - 0.04, w.height, w.thickness - 0.9)));
    k.stone.add(box, STONE_LIGHT, at(sm, T(0, w.height + 0.05, 0), S(sl + 0.1, 0.14, w.thickness + 0.18)));
    const nm = Math.max(1, Math.floor(sl / 1.1));
    for (let i = 0; i < nm; i++) {
      if (rand() < 0.16) continue; // fallen merlons
      const x = -sl / 2 + ((i + 0.5) * sl) / nm;
      k.stone.add(box, pick(rand, STONE), at(sm, T(x, w.height + 0.5, w.thickness / 2 - 0.15), S(0.62, 0.8, 0.32)));
    }
    // ragged ends where a wall has fallen in
    if (s > 0 || e < 1) {
      const endX = s > 0 ? sl / 2 : -sl / 2;
      for (let i = 0; i < 6; i++) k.stone.add(box, pick(rand, STONE), at(sm, T(endX * (s > 0 ? 1 : 1) + range(rand, -0.6, 0.6) * (s > 0 ? -1 : 1), w.height - range(rand, 0, 1.4), range(rand, -0.4, 0.4)), RY(range(rand, 0, 3)), S(range(rand, 0.4, 0.9), range(rand, 0.3, 0.7), range(rand, 0.4, 0.8))));
    }
  }
  if (w.broken) {
    const gx0 = -len / 2 + w.broken[0] * len;
    const gx1 = -len / 2 + w.broken[1] * len;
    const gm = at(m, T((gx0 + gx1) / 2, 0, 0));
    const pos = new Vector3().setFromMatrixPosition(gm);
    rubble(k, rand, pos, Math.max(0.8, (gx1 - gx0) * 0.5), 16);
    leafClump(k, gm, 1.3, rand, 6);
  }
  // vines over the top edge
  const n = Math.max(2, Math.round(len / 1.4));
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n - 0.5) * len;
    const p = new Vector3(t, base + w.height + 0.1, w.thickness / 2 + 0.12).applyMatrix4(at(new Matrix4(), T(midX, 0, midZ), RY(turn)));
    if (w.broken) {
      const f = ((i + 0.5) / n);
      if (f > w.broken[0] && f < w.broken[1]) continue;
    }
    vine(k, rand, p, range(rand, 2, 5));
  }
}

/** Tumbled blocks and a spread of rubble on the ground at `at`, within `radius`: fallen masonry, some mossy. */
export function rubble(k: KitLists, rand: Rand, at3: Vector3, radius: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = radius * Math.sqrt(rand());
    const s = range(rand, 0.18, 0.62);
    const m = new Matrix4().makeTranslation(at3.x + Math.cos(a) * r, at3.y + s * 0.32, at3.z + Math.sin(a) * r).multiply(new Matrix4().makeRotationY(rand() * 6.28)).multiply(new Matrix4().makeRotationZ(range(rand, -0.5, 0.5))).multiply(new Matrix4().makeScale(s * range(rand, 0.9, 1.7), s * range(rand, 0.55, 0.9), s * range(rand, 0.8, 1.3)));
    k.stone.add(box, new Color(pick(rand, STONE)).offsetHSL(0, 0, range(rand, -0.03, 0.03)), m);
    if (rand() < 0.45) k.foliage.add(new SphereGeometry(s * 0.45, 5, 4), pick(rand, MOSS), new Matrix4().makeTranslation(at3.x + Math.cos(a) * r, at3.y + s * 0.62, at3.z + Math.sin(a) * r).multiply(new Matrix4().makeScale(1.4, 0.45, 1.1)));
  }
}

/** Roots over the steps and along the base of the wall, leaf clumps round the foot, hanging vines on the facade, a mat of moss on the landing's edge. */
function growth(k: KitLists, layout: GateLayout, base: number, ground: number, rand: Rand): void {
  const [gx, , gz] = layout.origin;
  const frontZ = layout.keep.zFront;
  // thick roots crossing the landing and creeping up the walls
  for (let i = 0; i < 9; i++) {
    const x = gx + range(rand, -8, 8);
    if (Math.abs(x - gx) < 1.8) continue;
    wallRoot(k, rand, new Vector3(x + range(rand, -1.5, 1.5), base + 0.02, frontZ + range(rand, 1.2, 2.4)), new Vector3(x, base, frontZ + 0.04), range(rand, 1.2, 4.2), range(rand, 0.045, 0.085));
  }
  for (let i = 0; i < 6; i++) {
    const x = gx + (rand() < 0.5 ? -1 : 1) * range(rand, 3.0, 9.5);
    root(k, rand, new Vector3(x, ground + 0.02, gz + range(rand, 1.5, 3)), new Vector3(x + range(rand, -2, 2), ground + 0.02, gz - range(rand, 1, 4)), range(rand, 0.06, 0.12));
  }
  // vine curtains down the facade, either side of the doorway
  for (let i = 0; i < 9; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = gx + side * range(rand, 2.0, 4.2);
    vine(k, rand, new Vector3(x, base + layout.keep.height - 0.1, frontZ + 0.3), range(rand, 2.4, 6));
  }
  // tropical leaves massed round the foot of the facade and the stair
  for (let i = 0; i < 14; i++) {
    const x = gx + range(rand, -9.5, 9.5);
    if (Math.abs(x - gx) < 3.2) continue;
    leafClump(k, at(new Matrix4(), T(x, i < 7 ? base : ground, i < 7 ? frontZ + range(rand, 0.4, 1.0) : gz - range(rand, 0, 3.5))), range(rand, 0.9, 1.6), rand, 6);
  }
  for (const s of [-1, 1]) mossFringe(k, rand, at(new Matrix4(), T(gx + s * 4.6, base, frontZ + 0.05)), 7, 2.4, 1.0);
}
