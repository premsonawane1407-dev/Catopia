// The small vocabulary the two fighters are modelled with: ellipsoids, tapered limbs, rounded plates, cones, flat extruded outlines, thin tubes. Every
// piece is added to a joint of the rig (so it moves with it) with a colour baked into its vertices, and the pieces of a joint are merged into one mesh,
// so a whole fighter is a few dozen draw calls at most. Solid parts and glowing parts are kept apart (the glow is drawn unlit and blooms).
import { BufferGeometry, CylinderGeometry, ConeGeometry, ExtrudeGeometry, Matrix4, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector3, Euler } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { PartList } from "../../world/part-list";
import type { Rig } from "./rig";

type V3 = readonly [number, number, number];

/** A transform from position, Euler rotation (radians) and scale; the order a modeller reads them in. */
export function xf(position: V3 = [0, 0, 0], rotation: V3 = [0, 0, 0], scale: V3 | number = 1): Matrix4 {
  const s: V3 = typeof scale === "number" ? [scale, scale, scale] : scale;
  return new Matrix4().compose(new Vector3(...position), new Quaternion().setFromEuler(new Euler(rotation[0], rotation[1], rotation[2], "YXZ")), new Vector3(...s));
}

/** A sphere stretched to the radii given, centred on the origin. */
export function ellipsoid(rx: number, ry: number, rz: number, widthSegments = 14, heightSegments = 10): BufferGeometry {
  const g = new SphereGeometry(1, widthSegments, heightSegments);
  g.scale(rx, ry, rz);
  return g;
}

/** A tapered round limb running from y = 0 down to y = -length (wider at the top). */
export function limb(length: number, rTop: number, rBottom: number, radial = 10): BufferGeometry {
  const g = new CylinderGeometry(rTop, rBottom, length, radial, 1, false);
  g.translate(0, -length / 2, 0);
  return g;
}

/** A tapered limb running from y = 0 up to y = length (wider at the bottom). */
export function stalk(length: number, rBottom: number, rTop: number, radial = 10): BufferGeometry {
  const g = new CylinderGeometry(rTop, rBottom, length, radial, 1, false);
  g.translate(0, length / 2, 0);
  return g;
}

/** A rounded-edge plate (armour). */
export function plate(w: number, h: number, d: number, bevel = 0.012, segments = 2): BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, segments, Math.min(bevel, w / 2, h / 2, d / 2));
}

/** A cone with its base at y = 0 and its tip at y = height. */
export function spike(radius: number, height: number, radial = 6): BufferGeometry {
  const g = new ConeGeometry(radius, height, radial, 1);
  g.translate(0, height / 2, 0);
  return g;
}

/** A ring in the XZ plane (a belt, a collar, a scarf wrap) that can be squashed to an oval with `scale`. */
export function ring(radius: number, tube: number, radial = 8, tubular = 20): BufferGeometry {
  const g = new TorusGeometry(radius, tube, radial, tubular);
  g.rotateX(Math.PI / 2);
  return g;
}

/** A flat outline pushed out to a thickness (the profile of an ear, a crown spike, a collar blade); the outline is in the XY plane, the thickness along Z, centred. */
export function flat(points: readonly (readonly [number, number])[], thickness: number, bevel = 0.006): BufferGeometry {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const g = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -thickness / 2);
  return g;
}

/** A thin tapered tube between two points (a whisker, a chain link, a blade edge). */
export function strut(from: V3, to: V3, r0: number, r1: number, radial = 5): BufferGeometry {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const direction = b.clone().sub(a);
  const length = direction.length();
  // The cylinder's top (+Y) takes the first radius given, so the end nearer `to` gets r1.
  const g = new CylinderGeometry(r1, r0, length, radial, 1, false);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** The pieces of one fighter, collected by the joint they belong to. */
export class FighterParts {
  private readonly solid = new Map<string, PartList>();
  private readonly glow = new Map<string, PartList>();

  /** A solid piece on `joint`. */
  add(joint: string, geometry: BufferGeometry, color: string, matrix?: Matrix4): void {
    this.list(this.solid, joint).add(geometry, color, matrix);
  }

  /** A glowing piece on `joint` (eyes, runes, gems, magic). */
  light(joint: string, geometry: BufferGeometry, color: string, matrix?: Matrix4): void {
    this.list(this.glow, joint).add(geometry, color, matrix);
  }

  /** The same piece on both sides: `build(side)` is called with 1 for the left (+X) and -1 for the right, and adds what it likes to `${name}L` / `${name}R`. */
  both(build: (side: 1 | -1, suffix: "L" | "R") => void): void {
    build(1, "L");
    build(-1, "R");
  }

  private list(map: Map<string, PartList>, joint: string): PartList {
    let l = map.get(joint);
    if (!l) {
      l = new PartList();
      map.set(joint, l);
    }
    return l;
  }

  /** Merges each joint's pieces. With a rig, throws on a joint the rig does not have, so a typo is caught at once; without one (a sword, a scepter) any name will do. */
  build(rig?: Rig): BuiltParts {
    const out: BuiltParts = { solid: new Map(), glow: new Map() };
    for (const [name, list] of this.solid) {
      rig?.id(name);
      out.solid.set(name, list.merge());
    }
    for (const [name, list] of this.glow) {
      rig?.id(name);
      out.glow.set(name, list.merge());
    }
    return out;
  }
}

export interface BuiltParts {
  solid: Map<string, BufferGeometry>;
  glow: Map<string, BufferGeometry>;
}

/** Counts what a built fighter costs: vertices, triangles and meshes (one per joint per kind). */
export function partsStats(parts: BuiltParts): { meshes: number; triangles: number } {
  let triangles = 0;
  let meshes = 0;
  for (const m of [parts.solid, parts.glow]) {
    for (const g of m.values()) {
      meshes++;
      triangles += (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    }
  }
  return { meshes, triangles };
}
