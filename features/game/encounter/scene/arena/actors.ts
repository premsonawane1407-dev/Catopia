// What the arena draws the Knight with. The simulation is the same either way; an actor only knows how to put him somewhere, pose him from the simulation's view
// of him, and dispose of what it made. The pixel sprite is the real one; the 3D Knight stays available (?mode=3d) as the reference the sprite is judged against.
import { CircleGeometry, DataTexture, DoubleSide, Group, LinearFilter, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, RGBAFormat, SRGBColorSpace, TextureLoader, UnsignedByteType, type Object3D } from "three";
import { createKnight } from "@/features/game/encounter/characters/knight";
import { buildKnightClips } from "@/features/game/encounter/characters/knight-clips";
import { KnightAnimator } from "@/features/game/encounter/combat/knight-animator";
import type { KnightSim } from "@/features/game/encounter/combat/knight-sim";
import { buildKnightMoves } from "@/features/game/encounter/combat/knight-moves";
import { buildKnightStates } from "@/features/game/encounter/combat/knight-states";
import type { MoveSet } from "@/features/game/encounter/combat/knight-sim";
import type { MoveDef } from "@/features/game/encounter/combat/types";
import { PPU, SPRITE } from "@/features/game/encounter/sprite/knight-draw";
import { artBladeSegment } from "@/features/game/encounter/sprite/art";
import { buildKnightArtMoves, ArtKnight, KNIGHT_ART } from "@/features/game/encounter/sprite/knight-art";
import { Aura } from "./aura";
import { makeRevealable } from "./reveal";
import { SlashTrail } from "./trail";
import { buildSpriteMoves, SpriteKnight } from "@/features/game/encounter/sprite/knight-sprite";

export type View = ReturnType<KnightSim["view"]>;

export interface Actor {
  /** Put this in the scene. */
  object: Object3D;
  moves: { set: MoveSet; moves: Record<string, MoveDef> };
  /** What the animator is playing, for the readout and the tests. */
  current: () => { base: string; action: string };
  /** Where he is and which way he faces (world yaw), and where the camera looks from (its yaw). */
  place: (x: number, y: number, z: number, yaw: number, camYaw: number) => void;
  update: (view: View, alpha: number, dt: number, vel: { x: number; y: number; z: number }, yaw: number) => void;
  /** Shows only this fraction (0 to 1) of him, a pixel at a time (the painted Knight only). */
  setVisible?: (fraction: number) => void;
  /** Sits him down on a seat: 0 standing to 1 seated (the painted Knight only). */
  setSit?: (amount: number) => void;
  reset: () => void;
  dispose: () => void;
}

const BREEZE: [number, number, number] = [0.4, 0, 0.2];

export function createActor3D(): Actor {
  const knight = createKnight();
  const moves = buildKnightMoves();
  const states = buildKnightStates();
  const animator = new KnightAnimator(knight.blender, { ...buildKnightClips(knight.rig), ...moves.clips, ...states.clips }, states.holds);
  return {
    object: knight.group,
    moves,
    current: () => animator.current,
    place(x, y, z, yaw) {
      knight.group.position.set(x, y, z);
      knight.group.rotation.y = yaw;
      knight.group.updateMatrixWorld(true);
    },
    update(view, alpha, dt, vel) {
      animator.update(view, alpha);
      knight.blender.update(dt);
      knight.pose();
      knight.updateCloth(view.hitstop > 0 ? 0 : dt, [vel.x, vel.y, vel.z], BREEZE);
    },
    reset: () => animator.reset(),
    dispose: () => knight.dispose(),
  };
}

export function createActorSprite(): Actor {
  const moves = buildSpriteMoves();
  const knight = new SpriteKnight();
  const buffer = knight.painter.buffer;
  const texture = new DataTexture(new Uint8Array(buffer.data.buffer), SPRITE.w, SPRITE.h, RGBAFormat, UnsignedByteType);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.flipY = true;
  texture.needsUpdate = true;
  const material = new MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.5, side: DoubleSide, toneMapped: false });
  const quad = new Mesh(new PlaneGeometry(SPRITE.w / PPU, SPRITE.h / PPU), material);
  // the picture's feet are 66 pixels below its middle
  quad.position.y = (SPRITE.footY - SPRITE.h / 2) / PPU;
  const shadowMaterial = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });
  const shadow = new Mesh(new CircleGeometry(0.5, 20), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  shadow.scale.set(1, 0.7, 1);
  const group = new Group();
  group.add(shadow, quad);
  let facingRight = true;
  return {
    object: group,
    moves,
    current: () => knight.animator.current,
    place(x, y, z, yaw, camYaw) {
      group.position.set(x, y, z);
      // face the camera; flip the picture so he looks the way he is facing on the screen (with a dead zone, so one pointing at or away from the camera does not flicker)
      quad.rotation.y = camYaw + Math.PI;
      const across = Math.sin(camYaw - yaw);
      if (across > 0.15) facingRight = true;
      else if (across < -0.15) facingRight = false;
      quad.scale.x = facingRight ? 1 : -1;
      // the shadow stays on the floor under him, smaller when he is in the air
      shadow.position.y = 0.01 - y;
      shadowMaterial.opacity = Math.max(0.15, 0.45 - y * 0.12);
    },
    update(view, alpha, dt, vel, yaw) {
      const forward = vel.x * Math.sin(yaw) + vel.z * Math.cos(yaw);
      // the cloth is dragged by the way he moves relative to where the picture faces, which the flip has not changed: forward is forward
      knight.update(view, alpha, view.hitstop > 0 ? 0 : dt, forward, vel.y);
      texture.needsUpdate = true;
    },
    reset: () => knight.reset(),
    dispose() {
      texture.dispose();
      material.dispose();
      quad.geometry.dispose();
      shadow.geometry.dispose();
      shadowMaterial.dispose();
    },
  };
}

/** The Knight made from the user's concept painting: its parts hung on the skeleton, on a billboard like the others. */
export function createActorArt(): Actor {
  const moves = buildKnightArtMoves();
  const texture = new TextureLoader().load(`/game/encounter/art/${KNIGHT_ART.atlas.file}`);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  const knight = new ArtKnight(texture);
  const reveal = makeRevealable(knight.view.material, 0x9ae8ff);
  // the skeleton's origin is the middle of the feet, so it hangs straight from the billboard's pivot
  const pivot = new Group();
  pivot.add(knight.view.rig.root);
  // the dark energy round him (behind), and the trail his blade leaves (in his own space)
  const aura = new Aura(3.0, 3.2, { core: 0x04051a, mid: 0x142a78, edge: 0x6fd0ff });
  aura.mesh.position.set(0, 0.95, -0.12);
  pivot.add(aura.mesh);
  const trail = new SlashTrail(0.17, [0xffffff, 0xa8ecff, 0x3a7aff, 0x101a70]);
  knight.view.rig.root.add(trail.mesh);
  const segment = artBladeSegment(KNIGHT_ART);
  let clock = 0;
  const shadowMaterial = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });
  const shadow = new Mesh(new CircleGeometry(0.5, 20), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  shadow.scale.set(1.1, 0.75, 1);
  const group = new Group();
  group.add(shadow, pivot);
  let facingRight = true;
  return {
    object: group,
    moves,
    current: () => knight.animator.current,
    setVisible(f) {
      reveal.amount.value = f;
      group.visible = f > 0.002;
    },
    setSit: (a) => knight.setSit(a),
    place(x, y, z, yaw, camYaw) {
      group.position.set(x, y, z);
      pivot.rotation.y = camYaw + Math.PI;
      const across = Math.sin(camYaw - yaw);
      if (across > 0.15) facingRight = true;
      else if (across < -0.15) facingRight = false;
      pivot.scale.x = facingRight ? 1 : -1;
      shadow.position.y = 0.01 - y;
      shadowMaterial.opacity = Math.max(0.15, 0.45 - y * 0.12);
      pivot.updateMatrixWorld(true);
    },
    update(view, alpha, dt, vel, yaw) {
      const forward = vel.x * Math.sin(yaw) + vel.z * Math.cos(yaw);
      const frozen = view.hitstop > 0;
      knight.update(view, alpha, frozen ? 0 : dt, forward, vel.y);
      if (!frozen) clock += dt;
      // the trail records the blade from just before it can hurt until just after
      const def = view.moveId ? moves.moves[view.moveId] : null;
      const swinging = !!def && view.action === "attack" && view.moveFrame >= def.startup - 2 && view.moveFrame <= def.startup + def.active + 4;
      const seg = segment(knight.view.rig);
      trail.update(clock, swinging && !frozen, seg.a, seg.b);
      aura.setPower(view.action === "attack" ? 1.1 : view.action === "dash" ? 0.9 : 0.5);
      aura.update(dt, clock);
    },
    reset: () => {
      knight.reset();
      trail.clear();
    },
    dispose() {
      texture.dispose();
      aura.dispose();
      trail.dispose();
      knight.dispose();
      shadow.geometry.dispose();
      shadowMaterial.dispose();
    },
  };
}
