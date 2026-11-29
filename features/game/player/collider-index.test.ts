import { describe, expect, it } from "vitest";
import { collidersNear } from "./collider-index";
import { platformAhead, resolveCollisions, supportHeight, type Bounds, type Collider } from "./colliders";

/** A small repeatable random sequence. */
const sequence = (start: number) => {
  let s = start;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
};

function scatter(count: number, seed = 5): Collider[] {
  const rand = sequence(seed);
  const out: Collider[] = [];
  for (let i = 0; i < count; i++) {
    const x = rand() * 60 - 30;
    const z = rand() * 60 - 30;
    out.push(rand() < 0.5 ? { kind: "circle", id: `c${i}`, x, z, r: 0.2 + rand() * 0.8, height: rand() < 0.5 ? 0.3 + rand() : undefined } : { kind: "box", id: `b${i}`, x, z, hx: 0.2 + rand() * 3, hz: 0.2 + rand() * 3, height: rand() < 0.5 ? 0.3 + rand() : undefined });
  }
  return out;
}

const overlaps = (c: Collider, x0: number, x1: number, z0: number, z1: number) => {
  const [a0, a1, b0, b1] = c.kind === "circle" ? [c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r] : [c.x - c.hx, c.x + c.hx, c.z - c.hz, c.z + c.hz];
  return a1 >= x0 && a0 <= x1 && b1 >= z0 && b0 <= z1;
};

describe("the collider index", () => {
  const list = scatter(400);

  it("finds every collider that overlaps the area asked about, in the list's own order", () => {
    const rand = sequence(11);
    for (let i = 0; i < 300; i++) {
      const x = rand() * 60 - 30;
      const z = rand() * 60 - 30;
      const w = rand() * 5;
      const near = collidersNear(list, x - w, x + w, z - w, z + w);
      const wanted = list.filter((c) => overlaps(c, x - w, x + w, z - w, z + w));
      for (const c of wanted) expect(near).toContain(c);
      // Whatever else it returns keeps the order of the full list.
      const positions = near.map((c) => list.indexOf(c));
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    }
  });

  it("returns far fewer than the whole list", () => {
    expect(collidersNear(list, 0, 1, 0, 1).length).toBeLessThan(40);
  });

  it("hands back a short list as it is", () => {
    const few = scatter(10);
    expect(collidersNear(few, -100, 100, -100, 100)).toBe(few);
  });

  it("changes nothing the cat feels: the same pushes, floors and ledges as scanning the colliders around it", () => {
    const bounds: Bounds = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
    const rand = sequence(77);
    let compared = 0;
    for (let i = 0; i < 400; i++) {
      const p = { x: rand() * 50 - 25, z: rand() * 50 - 25 };
      const y = rand() < 0.5 ? 0 : 0.8;
      // A short list is never indexed, so it is scanned in full: what the full, indexed list must agree with.
      const around = list.filter((c) => overlaps(c, p.x - 4, p.x + 4, p.z - 4, p.z + 4));
      if (around.length >= 48) continue;
      compared++;
      expect(resolveCollisions(p, 0.25, list, bounds, y)).toEqual(resolveCollisions(p, 0.25, around, bounds, y));
      expect(supportHeight(p, 0.25, list, y)).toBe(supportHeight(p, 0.25, around, y));
      expect(platformAhead(p, 1, 0.3, 0.25, list, y, 0.55)).toBe(platformAhead(p, 1, 0.3, 0.25, around, y, 0.55));
    }
    expect(compared).toBeGreaterThan(300);
  });
});
