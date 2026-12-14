// A pose is every joint's channels in one flat array: for each joint, three rotations (flex, turn, tilt) and three offsets (left, up, forward). Authoring
// is in degrees through the clip builder; everything stored and blended here is radians and world units. All blending is per channel, so a layer that only
// touches the sword arm leaves the legs exactly as they were.
export const CHANNELS = 6;
export const RX = 0;
export const RY = 1;
export const RZ = 2;
export const PX = 3;
export const PY = 4;
export const PZ = 5;

export type Pose = Float32Array;
/** Per joint 0 to 1 (how much a layer acts on that joint). */
export type JointMask = Float32Array;
/** Per channel 0 or 1 (which channels a clip actually has keys for). */
export type Coverage = Uint8Array;

export const DEG = Math.PI / 180;

export const newPose = (joints: number): Pose => new Float32Array(joints * CHANNELS);
export const newCoverage = (joints: number): Coverage => new Uint8Array(joints * CHANNELS);

export function copyPose(dst: Pose, src: Pose): void {
  dst.set(src);
}

export function clearPose(p: Pose): void {
  p.fill(0);
}

/** dst = a + (b - a) * t for every channel; with a mask, per joint; with coverage, only where b has something to say. */
export function lerpPose(dst: Pose, a: Pose, b: Pose, t: number, mask?: JointMask, coverage?: Coverage): void {
  for (let i = 0; i < dst.length; i++) {
    const j = (i / CHANNELS) | 0;
    let w = t;
    if (mask) w *= mask[j];
    if (coverage && !coverage[i]) w = 0;
    dst[i] = a[i] + (b[i] - a[i]) * w;
  }
}

/** dst += delta * weight, per joint with a mask and only over the channels covered. */
export function addPose(dst: Pose, delta: Pose, weight: number, mask?: JointMask, coverage?: Coverage): void {
  for (let i = 0; i < dst.length; i++) {
    const j = (i / CHANNELS) | 0;
    let w = weight;
    if (mask) w *= mask[j];
    if (coverage && !coverage[i]) w = 0;
    dst[i] += delta[i] * w;
  }
}

/** Largest absolute difference between two poses, in the pose's own units; the tests use it to prove a transition has no pop. */
export function poseDistance(a: Pose, b: Pose): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
  return d;
}

export const smoothstep = (t: number) => {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
};
