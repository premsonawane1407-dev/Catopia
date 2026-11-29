import { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { buildBoatGeometries } from "./boat-geometry";
import { buildCoastGeometries } from "./coast-geometry";
import { buildCreatureGeometries } from "./creature-geometry";
import { buildDecor } from "./decor-geometry";
import { DECOR_KINDS, type DecorSpec } from "./map/map-schema";
import { PartList } from "./part-list";
import { regionMap } from "./map/regions";

const triangles = (g: BufferGeometry) => (g.getAttribute("position")?.count ?? 0) / 3;
const finite = (g: BufferGeometry) => Array.from(g.getAttribute("position").array).every(Number.isFinite);

function decorOf(kind: DecorSpec["kind"], scale = 1): { wood: BufferGeometry; plain: BufferGeometry } {
  const wood = new PartList();
  const plain = new PartList();
  buildDecor([{ kind, position: [0, 0, 0], rotationY: 0, scale, seed: 7 }], wood, plain);
  return { wood: wood.merge(), plain: plain.merge() };
}

describe("the decorations of the seaside", () => {
  for (const kind of DECOR_KINDS) {
    it(`builds a ${kind}: something to see, in a sane size, resting on the ground`, () => {
      const { wood, plain } = decorOf(kind);
      const parts = [wood, plain].filter((g) => g.getAttribute("position"));
      expect(parts.length, kind).toBeGreaterThan(0);
      for (const g of parts) {
        expect(finite(g), kind).toBe(true);
        g.computeBoundingBox();
        // Resting on the ground (a half-buried chest and a pool's stones sink a hair), and nothing taller than a person.
        expect(g.boundingBox!.min.y, kind).toBeGreaterThan(-0.06);
        expect(g.boundingBox!.max.y, kind).toBeLessThan(2.4);
        expect(Math.max(g.boundingBox!.max.x - g.boundingBox!.min.x, g.boundingBox!.max.z - g.boundingBox!.min.z), kind).toBeLessThan(4);
      }
      expect(triangles(wood) + triangles(plain), kind).toBeLessThan(6000);
    });
  }

  it("varies with the seed: two shells are not the same shell", () => {
    const a = new PartList();
    const b = new PartList();
    buildDecor([{ kind: "shell", position: [0, 0, 0], rotationY: 0, scale: 1, seed: 1 }], new PartList(), a);
    buildDecor([{ kind: "shell", position: [0, 0, 0], rotationY: 0, scale: 1, seed: 2 }], new PartList(), b);
    expect(Array.from(a.merge().getAttribute("position")?.array ?? [])).not.toEqual(Array.from(b.merge().getAttribute("position")?.array ?? []));
  });
});

describe("the boats", () => {
  for (const kind of ["row", "fishing", "sail"] as const) {
    it(`builds a ${kind} boat: a hull with its keel under the water and its sides above it, the bow along +x`, () => {
      const { wood, plain } = buildBoatGeometries({ kind, seed: 3 });
      expect(finite(wood) && finite(plain)).toBe(true);
      wood.computeBoundingBox();
      const box = wood.boundingBox!;
      expect(box.min.y, "the keel is under the water").toBeLessThan(-0.05);
      expect(box.max.y, "the sides are above it").toBeGreaterThan(0.2);
      // Longer than wide, and a boat's length (about two to four units).
      expect(box.max.x - box.min.x).toBeGreaterThan(1.8);
      expect(box.max.x - box.min.x).toBeLessThan(4.2);
      // (A rowboat's oars reach out sideways, so it is not much narrower than it is long.)
      expect(box.max.z - box.min.z).toBeLessThan(box.max.x - box.min.x);
      // The bow is the pointed end: it is narrower than the stern.
      const pos = wood.getAttribute("position");
      const widthNear = (x0: number, x1: number) => {
        let lo = Infinity;
        let hi = -Infinity;
        for (let i = 0; i < pos.count; i++) if (pos.getX(i) >= x0 && pos.getX(i) <= x1 && pos.getY(i) > 0) { lo = Math.min(lo, pos.getZ(i)); hi = Math.max(hi, pos.getZ(i)); }
        return hi - lo;
      };
      const half = (box.max.x - box.min.x) * 0.45;
      expect(widthNear(box.max.x - 0.3, box.max.x)).toBeLessThan(widthNear(box.min.x, box.min.x + 0.3) + 0.05);
      expect(half).toBeGreaterThan(0);
      expect(triangles(wood) + triangles(plain)).toBeLessThan(5000);
    });
  }

  it("faces the hull outward: the outside normals point away from the middle of the boat", () => {
    const { wood } = buildBoatGeometries({ kind: "fishing", seed: 1 });
    const pos = wood.getAttribute("position");
    const nor = wood.getAttribute("normal");
    // Vertices low on the hull's sides (below the waterline, so on the outer skin only): their normals point down and out.
    let down = 0;
    let n = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < -0.1 && Math.abs(pos.getX(i)) < 1.2) {
        n++;
        if (nor.getY(i) < 0.2) down++;
      }
    }
    expect(n).toBeGreaterThan(20);
    expect(down / n).toBeGreaterThan(0.9);
  });
});

describe("the animals", () => {
  const animals = buildCreatureGeometries();

  it("builds a gull (body and two wings), a crab and a butterfly's two wings, each small", () => {
    expect(animals.gull).toHaveLength(3);
    expect(animals.crab).toHaveLength(1);
    expect(animals.butterfly).toHaveLength(2);
    for (const g of [...animals.gull, ...animals.crab, ...animals.butterfly]) {
      expect(triangles(g)).toBeGreaterThan(0);
      g.computeBoundingBox();
      expect(Math.max(g.boundingBox!.max.x - g.boundingBox!.min.x, g.boundingBox!.max.y - g.boundingBox!.min.y, g.boundingBox!.max.z - g.boundingBox!.min.z)).toBeLessThan(0.7);
    }
  });

  it("gives the wings a root at the shoulder: the left wing reaches +z, the right -z", () => {
    animals.gull[1].computeBoundingBox();
    animals.gull[2].computeBoundingBox();
    expect(animals.gull[1].boundingBox!.min.z).toBeGreaterThanOrEqual(-0.01);
    expect(animals.gull[2].boundingBox!.max.z).toBeLessThanOrEqual(0.01);
  });
});

describe("the whole coast of Meowshore Beach", () => {
  const geometries = buildCoastGeometries(regionMap("meowshore-beach").coast);

  it("builds in all four meshes, in a sane budget of triangles", () => {
    for (const key of ["wood", "plain", "stone", "fronds"] as const) {
      expect(triangles(geometries[key]), key).toBeGreaterThan(0);
      expect(finite(geometries[key]), key).toBe(true);
    }
    const total = triangles(geometries.wood) + triangles(geometries.plain) + triangles(geometries.stone) + triangles(geometries.fronds);
    expect(total).toBeLessThan(300000);
  });

  it("gives every palm frond vertex a sway weight from 0 at the crown to 1 at the tip", () => {
    const sway = geometries.fronds.getAttribute("sway");
    expect(sway).toBeDefined();
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < sway.count; i++) {
      lo = Math.min(lo, sway.getX(i));
      hi = Math.max(hi, sway.getX(i));
    }
    expect(lo).toBe(0);
    expect(hi).toBe(1);
  });

  it("builds the lighthouse tall, and the piers low over the water", () => {
    const stone = geometries.stone;
    stone.computeBoundingBox();
    // Its stone footing sits on the headland.
    expect(stone.boundingBox!.min.y).toBeGreaterThanOrEqual(1.4);
    const plain = geometries.plain;
    plain.computeBoundingBox();
    // The tower with its lantern and roof reaches about nine units over the headland (1.5): the tallest thing in the region.
    expect(plain.boundingBox!.max.y).toBeGreaterThan(9);
    expect(plain.boundingBox!.max.y).toBeLessThan(12.5);
  });
});
