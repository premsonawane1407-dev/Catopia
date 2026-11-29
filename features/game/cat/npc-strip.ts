// A few frames of one pose of one cat, drawn side by side as a small strip: what a character who stays in one place needs
// (a cat sitting on a pier, say) instead of the player's whole sheet of every pose and direction. Drawn in the browser from the
// coat's settings, like the player's cat, so there are no image files.
import { DataTexture, NearestFilter, NoColorSpace, RGBAFormat, SRGBColorSpace, UnsignedByteType } from "three";
import { BLINK_SEQUENCE, CAT_FRAME_H, CAT_FRAME_W, CLIPS, directionHeading } from "./clips";
import { buildPalette, coatById } from "./coat";
import { DEFAULT_LOOK, type CatLook } from "./model";
import { poseFor } from "./poses";
import { renderCat } from "./render";

export type NpcPose = "sit" | "idle";

export interface NpcStrip {
  color: DataTexture;
  normal: DataTexture;
  /** How many frames the strip holds, side by side. */
  frames: number;
}

/** The raw pixels of a strip: colour and normal, `frames` pictures wide and one tall (rows top to bottom). */
export function drawStripPixels(coatId: string, direction: number, pose: NpcPose, look: CatLook = DEFAULT_LOOK): { color: Uint8ClampedArray; normal: Uint8ClampedArray; frames: number } {
  const coat = coatById(coatId);
  const palette = buildPalette(coat);
  const frames = CLIPS[pose].frames;
  const width = frames * CAT_FRAME_W;
  const color = new Uint8ClampedArray(width * CAT_FRAME_H * 4);
  const normal = new Uint8ClampedArray(width * CAT_FRAME_H * 4);
  for (let f = 0; f < frames; f++) {
    const frame = renderCat({ pose: poseFor(pose, f, look), heading: directionHeading(direction), coat, palette, look });
    for (let y = 0; y < CAT_FRAME_H; y++) {
      const src = y * CAT_FRAME_W * 4;
      const dst = (y * width + f * CAT_FRAME_W) * 4;
      color.set(frame.rgba.subarray(src, src + CAT_FRAME_W * 4), dst);
      normal.set(frame.normal.subarray(src, src + CAT_FRAME_W * 4), dst);
    }
  }
  return { color, normal, frames };
}

/** The strip as GPU textures. */
export function drawNpcStrip(coatId: string, direction: number, pose: NpcPose, look: CatLook = DEFAULT_LOOK): NpcStrip {
  const { color, normal, frames } = drawStripPixels(coatId, direction, pose, look);
  const width = frames * CAT_FRAME_W;
  const make = (data: Uint8ClampedArray, srgb: boolean) => {
    // Texture rows run bottom to top.
    const flipped = new Uint8Array(data.length);
    const row = width * 4;
    for (let y = 0; y < CAT_FRAME_H; y++) flipped.set(data.subarray(y * row, (y + 1) * row), (CAT_FRAME_H - 1 - y) * row);
    const t = new DataTexture(flipped, width, CAT_FRAME_H, RGBAFormat, UnsignedByteType);
    t.magFilter = NearestFilter;
    t.minFilter = NearestFilter;
    t.generateMipmaps = false;
    t.flipY = false;
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { color: make(color, true), normal: make(normal, false), frames };
}

/** Which frame of a strip shows at a time: the breathing loop with a blink now and then, the same one the player's cat uses. */
export function stripFrame(seconds: number, phase: number, frames: number): number {
  const step = Math.floor((seconds + phase) * CLIPS.sit.fps) % BLINK_SEQUENCE.length;
  return Math.min(frames - 1, BLINK_SEQUENCE[step]);
}
