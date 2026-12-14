// A pet (the player's cat, the throne's kitten) as a billboard: the painter's picture on a quad that faces the camera and flips to look the way the pet faces on the
// screen. The picture is repainted only when the pose, the animation step, the glow or the rim changes (about fourteen times a second while it moves), so a still pet costs
// nothing. Size is `scale` times the painter's natural size (the story makes them a little larger than life so they read next to the Knight).
import { CircleGeometry, DataTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, NearestFilter, PlaneGeometry, RGBAFormat, SRGBColorSpace, UnsignedByteType } from "three";
import { PET_PPU, PET_SPRITE, PetPainter, type PetOptions } from "@/features/game/encounter/sprite/pets";

export class PetBillboard {
  readonly object = new Group();
  private readonly painter = new PetPainter();
  private readonly texture: DataTexture;
  private readonly material: MeshBasicMaterial;
  private readonly quad: Mesh;
  private readonly pivot = new Group();
  private readonly shadow: Mesh;
  private readonly shadowMaterial: MeshBasicMaterial;
  private facingRight = true;
  private key = "";

  constructor(scale = 2.4) {
    const b = this.painter.buffer;
    this.texture = new DataTexture(new Uint8Array(b.data.buffer), b.w, b.h, RGBAFormat, UnsignedByteType);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.magFilter = NearestFilter;
    this.texture.minFilter = NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.flipY = true;
    this.material = new MeshBasicMaterial({ map: this.texture, transparent: true, alphaTest: 0.5, side: DoubleSide, toneMapped: false });
    this.quad = new Mesh(new PlaneGeometry((PET_SPRITE.w / PET_PPU) * scale, (PET_SPRITE.h / PET_PPU) * scale), this.material);
    this.quad.position.set(((PET_SPRITE.w / 2 - PET_SPRITE.footX) / PET_PPU) * scale, ((PET_SPRITE.footY - PET_SPRITE.h / 2) / PET_PPU) * scale, 0);
    this.pivot.add(this.quad);
    this.shadowMaterial = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false });
    this.shadow = new Mesh(new CircleGeometry(0.55 * (scale / 2.4), 20), this.shadowMaterial);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.scale.set(1, 0.7, 1);
    this.object.add(this.shadow, this.pivot);
  }

  /** `yaw` is the way the pet faces in the world (0 toward +z); `camYaw` the way the camera looks. `visible` false hides it without repainting. */
  update(o: PetOptions, x: number, y: number, z: number, yaw: number, camYaw: number, visible: boolean): void {
    this.object.visible = visible;
    if (!visible) return;
    this.object.position.set(x, y, z);
    this.pivot.rotation.y = camYaw + Math.PI;
    const across = Math.sin(camYaw - yaw);
    if (across > 0.15) this.facingRight = true;
    else if (across < -0.15) this.facingRight = false;
    this.pivot.scale.x = this.facingRight ? 1 : -1;
    this.shadow.position.y = 0.012 - y + Math.floor(y * 100) * 0;
    const key = `${o.kind}|${o.pose}|${Math.floor(o.t * 14)}|${(o.glow ?? 0).toFixed(1)}|${(o.rim ?? 0).toFixed(1)}`;
    if (key !== this.key) {
      this.key = key;
      this.painter.paint(o);
      this.texture.needsUpdate = true;
    }
  }

  dispose(): void {
    this.texture.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
    this.shadow.geometry.dispose();
    this.shadowMaterial.dispose();
  }
}
