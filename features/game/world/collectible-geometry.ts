// What a thing to pick up looks like lying about: a shell, a starfish, a sand dollar, a chip of sea glass, a pearl in an open clam, a
// small chest, a bottle with a note. Built from the same pieces as the beach decorations (a bit larger, so they can be seen), each
// as its own little mesh so that it can disappear when it is taken.
import { BufferGeometry, CylinderGeometry, Matrix4, SphereGeometry } from "three";
import { buildDecor } from "./decor-geometry";
import type { CollectibleSpec } from "./map/map-schema";
import { PartList } from "./part-list";

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);
const RY = (a: number) => new Matrix4().makeRotationY(a);

/** How much larger than the decoration of the same kind each collectible is drawn. */
const SCALE: Record<CollectibleSpec["kind"], number> = { shell: 1.9, starfish: 1.6, sanddollar: 1, seaglass: 1, pearl: 1, chest: 1, bottle: 1.7 };

/** Where above the thing its sparkle floats, in world units. */
export const SPARKLE_HEIGHT: Record<CollectibleSpec["kind"], number> = { shell: 0.32, starfish: 0.3, sanddollar: 0.3, seaglass: 0.3, pearl: 0.34, chest: 0.5, bottle: 0.4 };

export interface CollectibleGeometry {
  wood: BufferGeometry;
  plain: BufferGeometry;
}

export function buildCollectible(spec: Pick<CollectibleSpec, "kind" | "seed" | "rotationY">): CollectibleGeometry {
  const wood = new PartList();
  const plain = new PartList();
  const rot = RY(spec.rotationY);
  switch (spec.kind) {
    case "shell":
      buildDecor([{ kind: "shell", position: [0, 0, 0], rotationY: spec.rotationY, scale: SCALE.shell, seed: spec.seed }], wood, plain);
      break;
    case "starfish":
      buildDecor([{ kind: "starfish", position: [0, 0, 0], rotationY: spec.rotationY, scale: SCALE.starfish, seed: spec.seed }], wood, plain);
      break;
    case "chest":
      buildDecor([{ kind: "treasure", position: [0, 0, 0], rotationY: spec.rotationY, scale: 1, seed: spec.seed }], wood, plain);
      break;
    case "bottle":
      buildDecor([{ kind: "bottle", position: [0, 0, 0], rotationY: spec.rotationY, scale: SCALE.bottle, seed: spec.seed }], wood, plain);
      break;
    case "sanddollar": {
      // A flat white disc with a five-petalled star pressed into it.
      plain.add(new CylinderGeometry(0.1, 0.1, 0.02, 16), "#f4ecdc", rot.clone().multiply(T(0, 0.012, 0)));
      for (let k = 0; k < 5; k++) plain.add(new CylinderGeometry(0.012, 0.012, 0.004, 6), "#cdbf9e", rot.clone().multiply(RY((k / 5) * Math.PI * 2)).multiply(T(0.045, 0.024, 0)).multiply(S(1.6, 1, 4)));
      break;
    }
    case "seaglass": {
      // A frosted, rounded chip, pale green, with a brighter middle.
      plain.add(new CylinderGeometry(0.075, 0.085, 0.03, 7), "#8fcdb0", rot.clone().multiply(T(0, 0.018, 0)));
      plain.add(new CylinderGeometry(0.04, 0.05, 0.034, 7), "#bfe8d0", rot.clone().multiply(T(0.005, 0.02, 0)));
      break;
    }
    case "pearl": {
      // Two halves of a clam, open, with a pearl between them.
      plain.add(new SphereGeometry(0.12, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#d9c8b8", rot.clone().multiply(T(0, 0.01, 0)).multiply(S(1, 0.35, 0.85)));
      plain.add(new SphereGeometry(0.06, 12, 10), "#fbfaf6", rot.clone().multiply(T(0, 0.06, 0)));
      plain.add(new SphereGeometry(0.014, 6, 5), "#ffffff", rot.clone().multiply(T(-0.02, 0.085, 0.02)));
      break;
    }
  }
  return { wood: wood.merge(), plain: plain.merge() };
}
