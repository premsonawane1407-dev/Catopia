// The third-person camera: inside the castle the diorama's high, narrow view gives way to one that stands low behind the cat, with a wide lens, so a long hall
// runs away ahead of it in perspective. It is built so the cat's pixels stay crisp: the cat is a pixel-art sprite whose size in the world never changes (the
// world is built around it), so how far behind it the camera stands is worked out from the lens and the window so that one sprite pixel is a whole number of
// screen pixels. Pure arithmetic here; the player rig applies it (world/player-rig.tsx).
import type { Bounds, Collider } from "./colliders";

export type Vec3 = [number, number, number];

/** A part of the world seen from the third-person camera (the same as the map's `camera.chase` entries). */
export interface ChaseZone {
  id: string;
  rect: Bounds;
  /** How far inside the edge the zone reaches full strength, in world units. */
  margin?: number;
  /** The lens, in degrees (vertical). */
  fov: number;
  /** About how much of the window height a 48-pixel-tall slice of the cat covers (the pixel grid's measure: see quality/pixel-grid.ts). */
  catScreen: number;
  /** Degrees the camera looks down. */
  pitch: number;
  /** Where the cat stands on the screen, from -1 (the bottom edge) to 1 (the top). */
  catY: number;
  /** How far the place's own light replaces the day's, 0 to 1. */
  interior: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth01 = (t: number) => t * t * (3 - 2 * t);

/** How strongly a zone applies at a spot: 0 outside, rising smoothly to 1 a `margin` inside its edge. */
export function chaseWeight(zone: Pick<ChaseZone, "rect" | "margin">, x: number, z: number): number {
  const r = zone.rect;
  const inside = Math.min(x - r.minX, r.maxX - x, z - r.minZ, r.maxZ - z);
  if (inside <= 0) return 0;
  return smooth01(clamp(inside / (zone.margin ?? 3), 0, 1));
}

/** The zone that holds the cat most firmly, and how firmly (0 to 1); a spot in no zone gives zero. */
export function chaseAt(zones: readonly ChaseZone[], x: number, z: number): { zone: ChaseZone | null; weight: number } {
  let best: ChaseZone | null = null;
  let weight = 0;
  for (const zone of zones) {
    const w = chaseWeight(zone, x, z);
    if (w > weight) {
      weight = w;
      best = zone;
    }
  }
  return { zone: best, weight };
}

export interface ChasePose {
  position: Vec3;
  /** The direction the camera looks (unit, level with the hall's axis: toward -z). */
  forward: Vec3;
  /** The distance from the camera to the cat along the view direction (this is what sets the cat's size on the screen). */
  depth: number;
  /** The whole number of screen pixels one sprite pixel covers at that depth. */
  scale: number;
  /** World size of one screen pixel at the cat's depth. */
  deviceUnit: number;
  pitchDeg: number;
  fov: number;
}

export interface ChaseInput {
  /** The point on the cat the camera frames (the middle of its body). */
  focus: Vec3;
  zone: Pick<ChaseZone, "fov" | "catScreen" | "pitch" | "catY">;
  /** World size of one sprite pixel (fixed by the map's own camera: see quality/pixel-grid.ts). */
  unitsPerPx: number;
  /** Height of the drawing buffer in pixels at the density the sprite grid is worked out for. */
  deviceHeight: number;
  /** The height of a sprite pixel slice the pixel grid is measured by (CAT_FRAME_PX). */
  spritePx: number;
}

/**
 * Where the camera stands to frame `focus`: looking level with the hall's axis (north), tipped down by the zone's pitch; at the depth that makes one sprite
 * pixel a whole number of screen pixels; moved along its own up axis so the cat stands at `catY` on the screen.
 */
export function chasePose({ focus, zone, unitsPerPx, deviceHeight, spritePx }: ChaseInput): ChasePose {
  const pitch = (zone.pitch * Math.PI) / 180;
  const tanHalf = Math.tan((zone.fov * Math.PI) / 360);
  const scale = Math.max(1, Math.round((deviceHeight * zone.catScreen) / Math.max(spritePx, 1)));
  // One sprite pixel (unitsPerPx world units) covers `scale` screen pixels at depth D: unitsPerPx = scale * 2 D tan(fov/2) / deviceHeight.
  const depth = (unitsPerPx * deviceHeight) / (2 * scale * tanHalf);
  const deviceUnit = (2 * depth * tanHalf) / deviceHeight;
  const forward: Vec3 = [0, -Math.sin(pitch), -Math.cos(pitch)];
  const up: Vec3 = [0, Math.cos(pitch), -Math.sin(pitch)];
  // The cat is at (0, yc, depth) in the camera's own frame; yc puts it at `catY` of the half-height.
  const yc = zone.catY * depth * tanHalf;
  const position: Vec3 = [focus[0] - depth * forward[0] - yc * up[0], focus[1] - depth * forward[1] - yc * up[1], focus[2] - depth * forward[2] - yc * up[2]];
  return { position, forward, depth, scale, deviceUnit, pitchDeg: zone.pitch, fov: zone.fov };
}

/** The distance, in the ground plane, from the cat to where the camera stands. */
export function runOf(pose: Pick<ChasePose, "position">, focus: Vec3): number {
  return Math.hypot(pose.position[0] - focus[0], pose.position[2] - focus[2]);
}

/** The steepest the camera will look down when a wall stands close behind the cat, in degrees. */
export const MAX_PITCH_AGAINST_WALL = 42;

/**
 * The pose when only `free` of the usual run behind the cat is clear of walls. The camera does not squash in against the cat (which would make the cat enormous):
 * it rises and looks down more steeply, keeping its distance (so the cat keeps its size), until its run behind the cat fits; if even the steepest look does not fit,
 * it comes in the rest of the way.
 */
export function chasePoseWithin(input: ChaseInput, free: number): ChasePose {
  const usual = chasePose(input);
  if (runOf(usual, input.focus) <= free) return usual;
  let pose = usual;
  // steeper two degrees at a time, the last step landing exactly on the limit (so the steepest look is always tried, whatever the zone's own pitch)
  for (let pitch = input.zone.pitch; pitch < MAX_PITCH_AGAINST_WALL; ) {
    pitch = Math.min(MAX_PITCH_AGAINST_WALL, pitch + 2);
    pose = chasePose({ ...input, zone: { ...input.zone, pitch } });
    if (runOf(pose, input.focus) <= free) return pose;
  }
  // the steepest look still stands too far back: come in toward the cat along the line
  const run = runOf(pose, input.focus);
  const k = run > 1e-6 ? Math.max(0.35, free / run) : 1;
  const f = input.focus;
  return { ...pose, position: [f[0] + (pose.position[0] - f[0]) * k, f[1] + (pose.position[1] - f[1]) * k, f[2] + (pose.position[2] - f[2]) * k], depth: pose.depth * k, deviceUnit: pose.deviceUnit * k };
}

/**
 * How much of the way from `from` (the cat) to `to` (where the camera wants to stand) is clear of walls: 1 when nothing is in the way, less when a wall stands
 * between them (the camera then stops a `margin` in front of it). Only things taller than the camera count (a wall, a pier, the throne, not an urn or a bench).
 * Everything is in the ground plane (x and z); `cameraY` is the camera's height above the world's floor.
 */
export function clearAlong(from: { x: number; z: number }, to: { x: number; z: number }, colliders: readonly Collider[], cameraY: number, margin = 0.45): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return 1;
  let nearest = 1;
  const minX = Math.min(from.x, to.x) - 6;
  const maxX = Math.max(from.x, to.x) + 6;
  const minZ = Math.min(from.z, to.z) - 6;
  const maxZ = Math.max(from.z, to.z) + 6;
  for (const c of colliders) {
    if (c.height !== undefined && c.height < cameraY + 0.2) continue;
    if (c.x < minX || c.x > maxX || c.z < minZ || c.z > maxZ) continue;
    let t: number | null;
    if (c.kind === "circle") t = rayCircle(from.x, from.z, dx, dz, c.x, c.z, c.r);
    else t = rayBox(from.x, from.z, dx, dz, c.x - c.hx, c.x + c.hx, c.z - c.hz, c.z + c.hz);
    if (t !== null && t < nearest) nearest = t;
  }
  // stop a margin short of the wall
  return nearest >= 1 ? 1 : Math.max(0, nearest - margin / len);
}

/** The first parameter t in [0, 1] along from + t * d at which the ray enters the circle, or null. A start inside the circle counts as no hit (the cat stands next to things). */
function rayCircle(px: number, pz: number, dx: number, dz: number, cx: number, cz: number, r: number): number | null {
  const fx = px - cx;
  const fz = pz - cz;
  if (fx * fx + fz * fz < r * r) return null;
  const a = dx * dx + dz * dz;
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}

/** The slab method; a start inside the box counts as no hit. */
function rayBox(px: number, pz: number, dx: number, dz: number, x0: number, x1: number, z0: number, z1: number): number | null {
  if (px > x0 && px < x1 && pz > z0 && pz < z1) return null;
  let tmin = 0;
  let tmax = 1;
  for (const [p, d, lo, hi] of [[px, dx, x0, x1], [pz, dz, z0, z1]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return null;
    } else {
      let t1 = (lo - p) / d;
      let t2 = (hi - p) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}
