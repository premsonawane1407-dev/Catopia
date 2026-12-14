import { describe, expect, it } from "vitest";
import { PET_SPRITE, PetPainter, type PetOptions } from "./pets";

const poses: PetOptions[] = [
  { kind: "cat", pose: "stand", t: 0 },
  { kind: "cat", pose: "walk", t: 0.13 },
  { kind: "cat", pose: "walk", t: 0.31 },
  { kind: "cat", pose: "struck", t: 0.05 },
  { kind: "cat", pose: "struck", t: 0.9 },
  { kind: "cat", pose: "fallen", t: 2 },
  { kind: "cat", pose: "fallen", t: 2, rim: 0.9 },
  { kind: "kitten", pose: "sleep", t: 0 },
  { kind: "kitten", pose: "wake", t: 0.5 },
  { kind: "kitten", pose: "wake", t: 1.6, glow: 0.8 },
  { kind: "kitten", pose: "stand", t: 0, glow: 1 },
  { kind: "kitten", pose: "walk", t: 0.2, glow: 1 },
];

describe("the cat and the kitten", () => {
  it("are painted in every pose inside the picture, never touching its edge, in flat colour", () => {
    const p = new PetPainter();
    for (const o of poses) {
      const b = p.paint(o).bounds();
      const name = `${o.kind} ${o.pose} t=${o.t}`;
      expect(b, name).not.toBeNull();
      expect(b!.x0, name).toBeGreaterThan(0);
      expect(b!.y0, name).toBeGreaterThan(0);
      expect(b!.x1, name).toBeLessThan(PET_SPRITE.w - 1);
      expect(b!.y1, name).toBeLessThan(PET_SPRITE.h - 1);
      const d = p.buffer.data;
      for (let i = 3; i < d.length; i += 4) expect(d[i] === 0 || d[i] === 255).toBe(true);
    }
  });

  it("stand on the floor when standing or walking", () => {
    const p = new PetPainter();
    for (const o of poses.filter((q) => q.pose === "stand" || q.pose === "walk")) {
      const b = p.paint(o).bounds()!;
      expect(Math.abs(b.y1 - PET_SPRITE.footY), `${o.kind} ${o.pose}`).toBeLessThanOrEqual(6);
    }
  });

  it("the kitten is smaller than the cat, and the poses differ from one another", () => {
    const p = new PetPainter();
    const cat = p.paint({ kind: "cat", pose: "stand", t: 0 }).bounds()!;
    const kit = p.paint({ kind: "kitten", pose: "stand", t: 0 }).bounds()!;
    expect(kit.x1 - kit.x0).toBeLessThan(cat.x1 - cat.x0);
    const a = Array.from(p.paint({ kind: "cat", pose: "walk", t: 0.1 }).data);
    const c = Array.from(p.paint({ kind: "cat", pose: "walk", t: 0.25 }).data);
    expect(a).not.toEqual(c);
    const d1 = Array.from(p.paint({ kind: "cat", pose: "fallen", t: 1 }).data);
    const d2 = Array.from(p.paint({ kind: "cat", pose: "stand", t: 1 }).data);
    expect(d1).not.toEqual(d2);
  });

  it("are deterministic", () => {
    const a = Array.from(new PetPainter().paint({ kind: "kitten", pose: "wake", t: 1.2, glow: 0.5 }).data);
    const b = Array.from(new PetPainter().paint({ kind: "kitten", pose: "wake", t: 1.2, glow: 0.5 }).data);
    expect(a).toEqual(b);
  });

  it("the kitten's eyes burn red when the glow is up, and are closed (no red) when asleep", () => {
    const p = new PetPainter();
    const reds = (o: PetOptions) => {
      p.paint(o);
      let n = 0;
      const d = p.buffer.data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i] > 230 && d[i + 1] < 90 && d[i + 2] < 100) n++;
      return n;
    };
    expect(reds({ kind: "kitten", pose: "stand", t: 0, glow: 1 })).toBeGreaterThan(3);
    expect(reds({ kind: "kitten", pose: "stand", t: 0, glow: 0 })).toBe(0);
    expect(reds({ kind: "kitten", pose: "sleep", t: 0, glow: 1 })).toBe(0);
  });
});
