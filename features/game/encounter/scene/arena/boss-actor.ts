// What the arena draws the Sovereign with: her painted picture on a billboard that faces the camera (flipped to look the way she faces on the screen), with a
// shadow. She fades out and in when she blinks. Like the Knight's actor it only poses and places; the simulation decides everything.
import { CircleGeometry, DataTexture, DoubleSide, Group, LinearFilter, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, RGBAFormat, SRGBColorSpace, TextureLoader, UnsignedByteType } from "three";
import type { SovereignSim } from "@/features/game/encounter/combat/sovereign-sim";
import { PPU, SOVEREIGN_SPRITE } from "@/features/game/encounter/sprite/sovereign-draw";
import { BOSS_MOVES } from "@/features/game/encounter/combat/sovereign-data";
import { artWeaponSegment } from "@/features/game/encounter/sprite/art";
import { ArtSovereign, buildSovereignArtMoves, SOVEREIGN_ART } from "@/features/game/encounter/sprite/sovereign-art";
import { Aura } from "./aura";
import { makeRevealable } from "./reveal";
import { SlashTrail } from "./trail";
import { buildSovereignMoves, SovereignSprite } from "@/features/game/encounter/sprite/sovereign-sprite";

export interface BossActor {
  object: Group;
  /** Shows only this fraction (0 to 1) of her, a pixel at a time with a glowing edge: she materialises as it rises and comes apart as it falls. Painted bosses only. */
  setVisible?: (fraction: number) => void;
  current: () => { base: string; action: string };
  place: (x: number, y: number, z: number, yaw: number, camYaw: number) => void;
  update: (boss: SovereignSim, alpha: number, dt: number) => void;
  reset: () => void;
  dispose: () => void;
}

export const bossMoves = (art = false) => (art ? buildSovereignArtMoves().moves : buildSovereignMoves().moves);

export function createBossActor(): BossActor {
  const sprite = new SovereignSprite();
  const dim = SOVEREIGN_SPRITE;
  const texture = new DataTexture(new Uint8Array(sprite.painter.buffer.data.buffer), dim.w, dim.h, RGBAFormat, UnsignedByteType);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.flipY = true;
  texture.needsUpdate = true;
  const material = new MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.04, side: DoubleSide, toneMapped: false });
  const quad = new Mesh(new PlaneGeometry(dim.w / PPU, dim.h / PPU), material);
  // the quad is centred on the picture; her feet are lower and a little to the left of that centre
  quad.position.set((dim.w / 2 - dim.footX) / PPU, (dim.footY - dim.h / 2) / PPU, 0);
  const pivot = new Group();
  pivot.add(quad);
  const shadowMaterial = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  const shadow = new Mesh(new CircleGeometry(0.75, 24), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  shadow.scale.set(1, 0.7, 1);
  const group = new Group();
  group.add(shadow, pivot);
  let facingRight = true;
  return {
    object: group,
    current: () => sprite.current,
    place(x, y, z, yaw, camYaw) {
      group.position.set(x, y, z);
      pivot.rotation.y = camYaw + Math.PI;
      const across = Math.sin(camYaw - yaw);
      if (across > 0.15) facingRight = true;
      else if (across < -0.15) facingRight = false;
      pivot.scale.x = facingRight ? 1 : -1;
      shadow.position.y = 0.01 - y;
    },
    update(boss, alpha, dt) {
      const v = boss.view();
      const forward = boss.vel.x * Math.sin(boss.yaw) + boss.vel.z * Math.cos(boss.yaw);
      sprite.update(v, alpha, dt, forward);
      texture.needsUpdate = true;
      material.opacity = v.alpha;
      shadowMaterial.opacity = 0.5 * v.alpha;
    },
    reset: () => sprite.reset(),
    dispose() {
      texture.dispose();
      material.dispose();
      quad.geometry.dispose();
      shadow.geometry.dispose();
      shadowMaterial.dispose();
    },
  };
}

/** The Sovereign made from the user's concept painting, hung on a billboard like the Knight. Her fade (when she blinks) is applied to every part's shared material. */
export function createBossActorArt(): BossActor {
  const texture = new TextureLoader().load(`/game/encounter/art/${SOVEREIGN_ART.atlas.file}`);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  const sovereign = new ArtSovereign(texture);
  // a fade needs the shared material to blend rather than cut out
  sovereign.view.material.transparent = true;
  sovereign.view.material.alphaTest = 0.02;
  // and a way to show only some of her, a pixel at a time, with a glowing edge
  const reveal = makeRevealable(sovereign.view.material, 0xff5cb4);
  const pivot = new Group();
  pivot.add(sovereign.view.rig.root);
  // the dark energy round her and the trail her blade of light leaves
  const aura = new Aura(4.4, 4.6, { core: 0x2c0a34, mid: 0x8a1666, edge: 0xff5cb4 });
  aura.mesh.position.set(0, 1.25, -0.12);
  pivot.add(aura.mesh);
  const trail = new SlashTrail(0.2, [0xffffff, 0xffa6d8, 0xf0327e, 0x40081e]);
  sovereign.view.rig.root.add(trail.mesh);
  const segment = artWeaponSegment(SOVEREIGN_ART);
  let clock = 0;
  const shadowMaterial = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  const shadow = new Mesh(new CircleGeometry(0.8, 24), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  shadow.scale.set(1, 0.7, 1);
  const group = new Group();
  group.add(shadow, pivot);
  let facingRight = true;
  return {
    object: group,
    setVisible: (f) => {
      reveal.amount.value = f;
      group.visible = f > 0.002;
    },
    current: () => sovereign.animator.current,
    place(x, y, z, yaw, camYaw) {
      group.position.set(x, y, z);
      pivot.rotation.y = camYaw + Math.PI;
      const across = Math.sin(camYaw - yaw);
      if (across > 0.15) facingRight = true;
      else if (across < -0.15) facingRight = false;
      pivot.scale.x = facingRight ? 1 : -1;
      shadow.position.y = 0.01 - y;
      pivot.updateMatrixWorld(true);
    },
    update(boss, alpha, dt) {
      const v = boss.view();
      sovereign.update(v, alpha, dt, boss.vel.x * Math.sin(boss.yaw) + boss.vel.z * Math.cos(boss.yaw));
      sovereign.view.material.opacity = v.alpha;
      shadowMaterial.opacity = 0.5 * v.alpha;
      const frozen = v.hitstop > 0;
      if (!frozen) clock += dt;
      const move = v.state === "attack" ? BOSS_MOVES.find((m) => m.id === v.moveId) : undefined;
      const swinging = !!move?.melee && v.moveFrame >= move.startup - 2 && v.moveFrame <= move.startup + move.active + 4;
      const seg = segment(sovereign.view.rig);
      trail.update(clock, swinging && !frozen, seg.a, seg.b);
      // she burns brighter in each phase, and brightest while she gathers a blow or roars
      aura.setPower(0.5 + 0.25 * v.phase + (v.state === "phase" ? 0.7 : 0) + (v.telegraph ? 0.35 : 0));
      aura.update(dt, clock);
    },
    reset: () => {
      sovereign.reset();
      trail.clear();
    },
    dispose() {
      texture.dispose();
      aura.dispose();
      trail.dispose();
      sovereign.dispose();
      shadow.geometry.dispose();
      shadowMaterial.dispose();
    },
  };
}
