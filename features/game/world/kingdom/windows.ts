// Gothic windows: the stone and iron round the glass (surround mouldings, mullions, ferramenta bars, tracery) and the panes of glass themselves.
// A window is a lancet (one tall pointed pane), a triple (three lancets, the middle one taller, with small round lights over the sides), a rose
// (a round pane with spokes) or a slit (a very narrow lancet). The panes are separate geometry (`glassGeometry`) so the glass can be drawn by its
// own shader (the stained-glass texture, its glow and the lightning), while the frame joins the stone of the building.
import { BufferGeometry, CircleGeometry, Matrix4, ShapeGeometry, TorusGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { GlassWindow } from "./layout";
import { IRON, RX, S, STONE, STONE_DARK, STONE_LIGHT, T, archRing, archRise, archShape, at, box, type KitLists, type Rand, pick } from "./kit";

/** One pane in a window's own frame: x across from the middle, y up from the bottom of the opening. */
export interface Pane {
  kind: "arch" | "circle";
  x: number;
  y: number;
  /** Width (span) of an arch, or diameter of a circle. */
  w: number;
  /** For an arch: the height of the straight sides. */
  spring: number;
}

export function panesOf(win: Pick<GlassWindow, "kind" | "width" | "height">): Pane[] {
  const { width: w, height: h } = win;
  switch (win.kind) {
    case "lancet":
    case "slit":
      return [{ kind: "arch", x: 0, y: 0, w, spring: Math.max(0.2, h - w * 0.866) }];
    case "triple": {
      const pw = (w - 0.2) / 3;
      const side = h * 0.78;
      return [
        { kind: "arch", x: -(pw + 0.1), y: 0, w: pw, spring: Math.max(0.2, side - pw * 0.866) },
        { kind: "arch", x: 0, y: 0, w: pw, spring: Math.max(0.2, h - pw * 0.866) },
        { kind: "arch", x: pw + 0.1, y: 0, w: pw, spring: Math.max(0.2, side - pw * 0.866) },
        { kind: "circle", x: -(pw + 0.1), y: side + 0.12, w: pw * 0.5, spring: 0 },
        { kind: "circle", x: pw + 0.1, y: side + 0.12, w: pw * 0.5, spring: 0 },
      ];
    }
    case "rose":
      return [{ kind: "circle", x: 0, y: 0, w, spring: 0 }];
  }
}

/** The panes' geometry in the window's own frame (middle of the bottom edge at the origin, glass at z = 0, facing +z), UVs over the window's bounding box. */
export function glassGeometry(win: Pick<GlassWindow, "kind" | "width" | "height">): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const p of panesOf(win)) {
    let g: BufferGeometry;
    if (p.kind === "arch") {
      g = new ShapeGeometry(archShape(p.w, p.spring), 1);
    } else {
      g = new CircleGeometry(p.w / 2, 28);
      g.translate(0, p.w / 2, 0);
    }
    g = g.toNonIndexed();
    g.translate(p.x, p.y, 0);
    // One stained-glass picture spans every pane of the window.
    const pos = g.getAttribute("position");
    const uv = g.getAttribute("uv");
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / win.width + 0.5, pos.getY(i) / win.height);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error("glass geometry would not merge");
  return merged;
}

/**
 * The stone and iron round a window, built in the window's own frame with `m` at the middle of the bottom edge of the opening on the wall's
 * face (facing +z): a moulded surround and a sill, the mullions between lancets, iron ferramenta bars across the glass, and tracery.
 */
export function windowFrame(k: KitLists, m: Matrix4, win: Pick<GlassWindow, "kind" | "width" | "height">, rand: Rand, opts: { band?: number; depth?: number } = {}): void {
  const band = opts.band ?? (win.kind === "slit" ? 0.07 : 0.14);
  const depth = opts.depth ?? 0.34;
  for (const p of panesOf(win)) {
    if (p.kind === "arch") {
      // A deep reveal (the surround steps back in two orders) and a label of lighter stone on the face.
      k.stone.add(archRing(p.w, p.spring, band, depth * 0.55), pick(rand, STONE), at(m, T(p.x, p.y, -depth * 0.45)));
      k.stone.add(archRing(p.w + 0.04, p.spring, band * 0.85, depth * 0.3), STONE_LIGHT, at(m, T(p.x, p.y, 0.0 + depth * 0.1)));
      // Iron ferramenta: two horizontal bars and a vertical one, a diamond of lead cames drawn by the texture.
      const rise = archRise(p.w, p.spring);
      const bars = Math.max(1, Math.floor(rise / 1.1));
      for (let i = 1; i <= bars; i++) {
        const y = (rise * i) / (bars + 1);
        if (y < p.spring) k.plain.add(box, IRON[0], at(m, T(p.x, p.y + y, 0.03), S(p.w + 0.04, 0.035, 0.035)));
      }
      k.plain.add(box, IRON[0], at(m, T(p.x, p.y + p.spring / 2, 0.03), S(0.03, p.spring, 0.035)));
      // sill
      k.stone.add(box, STONE_LIGHT, at(m, T(p.x, p.y - 0.08, depth * 0.1), S(p.w + band * 2 + 0.28, 0.14, depth * 0.9)));
    } else {
      // round light: a moulded ring, spokes of iron, and a small ring of tracery
      const ring = new TorusGeometry(p.w / 2 + band * 0.7, band * 0.7, 8, 28);
      k.stone.add(ring, STONE_LIGHT, at(m, T(p.x, p.y + p.w / 2, 0.04)));
      k.stone.add(new TorusGeometry(p.w / 2 + band * 0.7 + 0.1, band * 0.5, 6, 28), STONE[1], at(m, T(p.x, p.y + p.w / 2, -0.05)));
      const spokes = win.kind === "rose" ? 8 : 4;
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI;
        k.plain.add(box, IRON[0], at(m, T(p.x, p.y + p.w / 2, 0.035), new Matrix4().makeRotationZ(a), S(p.w, 0.03, 0.03)));
      }
      if (win.kind === "rose") k.stone.add(new TorusGeometry(p.w * 0.22, 0.03, 6, 20), STONE_LIGHT, at(m, T(p.x, p.y + p.w / 2, 0.05)));
    }
  }
  if (win.kind === "triple") {
    // Slim mullion shafts between the lancets, and a common hood over them.
    const pw = (win.width - 0.2) / 3;
    for (const s of [-1, 1]) k.stone.add(box, STONE_LIGHT, at(m, T(s * (pw / 2 + 0.05), win.height * 0.4, 0.06), S(0.1, win.height * 0.8, 0.2)));
    k.stone.add(box, STONE_DARK, at(m, T(0, -0.1, 0.12), S(win.width + 0.5, 0.14, 0.4)));
  }
  void RX;
}
