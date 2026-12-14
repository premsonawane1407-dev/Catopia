// The Forgotten Knight as a whole: his rig, his modelled parts, the sword and where it sits in his hand, and the cloth he wears (a tattered crimson cloak and
// the tail of his scarf).
import { Vector3 } from "three";
import { CapeSim, type Sphere } from "./cloak-sim";
import { ClothMesh, makeClothTexture } from "./cloak-mesh";
import { createFighter, createProp, type ClothItem, type Fighter } from "./fighter";
import type { FighterMaterials } from "./materials";
import { humanoidSpec } from "./humanoid";
import { buildKnightParts, KNIGHT_COLORS } from "./knight-model";
import { KNIGHT } from "./proportions";
import type { Rig } from "./rig";
import { buildSwordParts, swordSocket } from "./sword-model";

const v = new Vector3();

/** World position of a point given in a joint's frame. */
function worldOf(rig: Rig, joint: string, x: number, y: number, z: number, out: Float32Array, at: number): void {
  rig.node(joint).localToWorld(v.set(x, y, z));
  out[at] = v.x;
  out[at + 1] = v.y;
  out[at + 2] = v.z;
}

function sphereAt(rig: Rig, joint: string, x: number, y: number, z: number, r: number, out: Sphere[]): void {
  rig.node(joint).localToWorld(v.set(x, y, z));
  out.push({ x: v.x, y: v.y, z: v.z, r });
}

function cloakItem(materials: FighterMaterials): ClothItem {
  const COLS = 8;
  const sim = new CapeSim(COLS, 9, 0.5, 1.15, 0.95, { gravity: 9, damping: 0.982, iterations: 4, windGain: 5.5, stiffness: 0.5 });
  const texture = makeClothTexture({ base: "#9d2040", dark: "#5c1428", light: "#c9355a", seed: 11, hem: 0.3, holes: 5, size: 64 });
  return {
    mesh: new ClothMesh(sim, materials.cloth(texture), { top: 1, bottom: 0.82 }),
    windScale: 0.7,
    anchors(out, rig) {
      for (let i = 0; i <= COLS; i++) {
        const x = (i / COLS - 0.5) * 0.5;
        const z = -0.1 + 0.075 * Math.pow((2 * x) / 0.5, 2);
        worldOf(rig, "chest", x, 0.235, z, out, i * 3);
      }
    },
    spheres(rig, out) {
      sphereAt(rig, "chest", 0, 0.11, -0.02, 0.205, out);
      sphereAt(rig, "spine", 0, 0.05, -0.01, 0.175, out);
      sphereAt(rig, "hips", 0, -0.02, -0.02, 0.2, out);
      for (const s of ["L", "R"]) {
        sphereAt(rig, `thigh${s}`, 0, -0.13, -0.01, 0.105, out);
        sphereAt(rig, `thigh${s}`, 0, -0.27, -0.01, 0.095, out);
        sphereAt(rig, `shin${s}`, 0, -0.14, -0.01, 0.085, out);
      }
    },
  };
}

function scarfTailItem(materials: FighterMaterials): ClothItem {
  const COLS = 2;
  const sim = new CapeSim(COLS, 5, 0.075, 0.09, 0.4, { gravity: 8, damping: 0.98, iterations: 4, windGain: 6, stiffness: 0.3 });
  const texture = makeClothTexture({ base: KNIGHT_COLORS.crimsonLight, dark: KNIGHT_COLORS.crimson, light: KNIGHT_COLORS.crimsonLight, seed: 23, hem: 0.22, holes: 1, size: 24 });
  return {
    mesh: new ClothMesh(sim, materials.cloth(texture), { top: 1, bottom: 0.8 }),
    windScale: 0.9,
    anchors(out, rig) {
      for (let i = 0; i <= COLS; i++) worldOf(rig, "neck", 0.07 + i * 0.0375, 0.03, 0.12, out, i * 3);
    },
    spheres(rig, out) {
      sphereAt(rig, "chest", 0, 0.12, 0.015, 0.205, out);
      sphereAt(rig, "spine", 0, 0.06, 0.0, 0.17, out);
      sphereAt(rig, "shoulderL", 0.04, 0.0, 0, 0.14, out);
      sphereAt(rig, "hips", 0, 0, 0.03, 0.19, out);
    },
  };
}

export interface Knight extends Fighter {
  sword: { group: ReturnType<typeof createProp>["group"]; dispose: () => void };
}

export function createKnight(): Knight {
  const fighter = createFighter(humanoidSpec(KNIGHT), buildKnightParts().build(), { color: "#7fb8ff", strength: 0.42 });
  const sword = createProp("sword", buildSwordParts().build(), fighter.materials);
  const socket = swordSocket();
  sword.group.matrixAutoUpdate = false;
  sword.group.matrix.copy(socket);
  fighter.rig.node("handR").add(sword.group);
  for (const item of [cloakItem(fighter.materials), scarfTailItem(fighter.materials)]) {
    fighter.cloth.push(item);
    fighter.group.add(item.mesh.mesh);
  }
  fighter.pose();
  fighter.resetCloth();
  const dispose = fighter.dispose;
  return {
    ...fighter,
    sword,
    dispose() {
      sword.dispose();
      dispose();
    },
  };
}
