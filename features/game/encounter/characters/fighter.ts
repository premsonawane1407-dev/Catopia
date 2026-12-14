// Turns a fighter's rig and modelled parts into something the scene can hold: one Group (placed and turned by whoever owns the fighter) containing the joint
// hierarchy with each joint's merged meshes attached, a blender to drive the joints, the materials, and any simulated cloth it wears. Plain three.js, no
// React, so the combat code and the lab use it the same way.
import { Group, Mesh, Vector3, type BufferGeometry, type Object3D } from "three";
import { Rig, type RigSpec } from "./rig";
import { PoseBlender } from "./blender";
import { createFighterMaterials, type FighterMaterials } from "./materials";
import { partsStats, type BuiltParts } from "./parts";
import type { ClothMesh } from "./cloak-mesh";
import type { Sphere } from "./cloak-sim";

/** A piece of simulated cloth the fighter wears (a cloak, a scarf tail) and how it is attached to the body. */
export interface ClothItem {
  mesh: ClothMesh;
  /** Writes the world positions of the cloth's top row (cols + 1 points, xyz each) into `out`. */
  anchors: (out: Float32Array, rig: Rig) => void;
  /** Adds the spheres, in world space, that this cloth must drape over. */
  spheres: (rig: Rig, out: Sphere[]) => void;
  /** How much of the fighter's own speed it feels as wind (a long cloak streams; a short scarf barely). */
  windScale: number;
}

export interface Fighter {
  name: string;
  rig: Rig;
  blender: PoseBlender;
  /** The fighter's own place in the world: put this where the fighter stands and turn it to face. */
  group: Group;
  materials: FighterMaterials;
  cloth: ClothItem[];
  stats: { meshes: number; triangles: number };
  /** Applies the blender's current pose to the joints and brings every world matrix up to date. Call after `blender.update` and after placing the group. */
  pose(): void;
  /** Steps the cloth. `velocity` is how the fighter is moving (world units a second), `breeze` an ambient wind. */
  updateCloth(dt: number, velocity: readonly [number, number, number], breeze?: readonly [number, number, number]): void;
  /** Hangs the cloth straight from the body again, with no lag: after placing a fighter, a teleport or a respawn. */
  resetCloth(): void;
  dispose(): void;
}

/** Meshes for a set of built parts, with the solid ones lit and the glow ones unlit. Returns the meshes added so the owner can toggle them. */
export function attachParts(parent: (joint: string) => Object3D, built: BuiltParts, materials: FighterMaterials, shadows = true): Mesh[] {
  const meshes: Mesh[] = [];
  const add = (geometry: BufferGeometry, joint: string, glow: boolean) => {
    const mesh = new Mesh(geometry, glow ? materials.glow : materials.solid);
    mesh.name = `${joint}${glow ? ".glow" : ""}`;
    mesh.castShadow = shadows && !glow;
    mesh.receiveShadow = shadows && !glow;
    mesh.frustumCulled = false;
    parent(joint).add(mesh);
    meshes.push(mesh);
  };
  for (const [joint, g] of built.solid) add(g, joint, false);
  for (const [joint, g] of built.glow) add(g, joint, true);
  return meshes;
}

export function createFighter(spec: RigSpec, built: BuiltParts, rim?: { color: string; strength?: number }): Fighter {
  const rig = new Rig(spec);
  const materials = createFighterMaterials(rim);
  const group = new Group();
  group.name = spec.name;
  group.add(rig.root);
  const meshes = attachParts((joint) => rig.node(joint), built, materials);
  const blender = new PoseBlender(rig);
  const cloth: ClothItem[] = [];
  const anchorBuffers = new Map<ClothItem, Float32Array>();
  const spheres: Sphere[] = [];
  const bufferOf = (item: ClothItem) => {
    let b = anchorBuffers.get(item);
    if (!b) {
      b = new Float32Array((item.mesh.sim.cols + 1) * 3);
      anchorBuffers.set(item, b);
    }
    return b;
  };
  const wind = new Vector3();
  return {
    name: spec.name,
    rig,
    blender,
    group,
    materials,
    cloth,
    stats: partsStats(built),
    pose() {
      rig.apply(blender.pose);
      group.updateMatrixWorld(true);
    },
    updateCloth(dt, velocity, breeze = [0, 0, 0]) {
      for (const item of cloth) {
        const anchors = bufferOf(item);
        item.anchors(anchors, rig);
        spheres.length = 0;
        item.spheres(rig, spheres);
        wind.set(breeze[0] - velocity[0] * item.windScale, breeze[1] - velocity[1] * item.windScale, breeze[2] - velocity[2] * item.windScale);
        item.mesh.sim.step(dt, anchors, [wind.x, wind.y, wind.z], spheres);
        item.mesh.update(group);
      }
    },
    resetCloth() {
      for (const item of cloth) {
        const anchors = bufferOf(item);
        item.anchors(anchors, rig);
        item.mesh.sim.reset(anchors);
        item.mesh.update(group);
      }
    },
    dispose() {
      for (const m of meshes) m.geometry.dispose();
      for (const c of cloth) c.mesh.dispose();
      for (const m of materials.all) m.dispose();
      group.removeFromParent();
    },
  };
}

/** A loose object (the sword, a scepter): its own Group of meshes, not part of any rig. */
export function createProp(name: string, built: BuiltParts, materials: FighterMaterials): { group: Group; dispose: () => void } {
  const group = new Group();
  group.name = name;
  const meshes = attachParts(() => group, built, materials);
  return {
    group,
    dispose() {
      for (const m of meshes) m.geometry.dispose();
      group.removeFromParent();
    },
  };
}
