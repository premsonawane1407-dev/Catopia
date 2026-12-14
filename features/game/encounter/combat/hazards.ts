// Things the Sovereign leaves in the arena that hurt on their own: an orb that flies, crystal spikes that glow on the floor and then erupt, and a ring of force
// that runs out from her feet. Each has a telegraph (`delay`, frames in which it is visible and harmless) before it can hurt, and each hurts a given fighter at
// most once. Pure arithmetic over the fixed step, like everything else here.
import { FRAME } from "./tuning";
import type { Combatant, HitInfo, SimEvent } from "./types";

export type HazardKind = "orb" | "spike" | "nova";

export interface Hazard {
  id: number;
  kind: HazardKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Frames since it appeared. */
  age: number;
  /** Frames during which it is only a warning. */
  delay: number;
  /** Frames until it is gone. */
  life: number;
  radius: number;
  damage: number;
  /** A nova's speed (units a second); unused otherwise. */
  speed: number;
  hit: boolean;
}

let nextId = 1;
const base = (kind: HazardKind, x: number, z: number): Hazard => ({ id: nextId++, kind, x, z, vx: 0, vz: 0, age: 0, delay: 0, life: 120, radius: 0.4, damage: 10, speed: 0, hit: false });

export const orb = (x: number, z: number, dirX: number, dirZ: number, speed: number, damage: number): Hazard => ({ ...base("orb", x, z), vx: dirX * speed, vz: dirZ * speed, life: 160, radius: 0.34, damage });
export const spike = (x: number, z: number, delay: number, damage: number): Hazard => ({ ...base("spike", x, z), delay, life: delay + 26, radius: 0.5, damage });
export const nova = (x: number, z: number, delay: number, speed: number, damage: number): Hazard => ({ ...base("nova", x, z), delay, speed, life: delay + Math.ceil((11 / speed) * 60), radius: 0.5, damage });

/** How far a nova's ring has run (zero while it is still a warning). */
export const novaRadius = (h: Hazard): number => Math.max(0, h.age - h.delay) * FRAME * h.speed;

/** Whether the hazard can hurt right now. */
export function armed(h: Hazard): boolean {
  if (h.hit || h.age < h.delay) return false;
  if (h.kind === "spike") return h.age < h.delay + 10;
  return true;
}

/** Moves every hazard on one step, hurts `target` with those that touch it, and drops the spent ones. Returns the hits made. */
export function stepHazards(list: Hazard[], target: Combatant, events: SimEvent[]): HitInfo[] {
  const made: HitInfo[] = [];
  for (const h of list) {
    h.age++;
    if (h.kind === "orb") {
      h.x += h.vx * FRAME;
      h.z += h.vz * FRAME;
    }
    if (!armed(h) || target.dead) continue;
    const dx = target.pos.x - h.x;
    const dz = target.pos.z - h.z;
    const dist = Math.hypot(dx, dz);
    let touching = false;
    if (h.kind === "orb") touching = dist < h.radius + target.radius && target.pos.y < 1.35;
    else if (h.kind === "spike") touching = dist < h.radius + target.radius * 0.8 && target.pos.y < 0.9;
    else touching = Math.abs(dist - novaRadius(h)) < h.radius + 0.15 && target.pos.y < 0.7;
    if (!touching) continue;
    const len = h.kind === "orb" ? Math.hypot(h.vx, h.vz) || 1 : dist || 1;
    const dirX = h.kind === "orb" ? h.vx / len : -dx / len;
    const dirZ = h.kind === "orb" ? h.vz / len : -dz / len;
    const info: HitInfo = { attackerId: "sovereign", moveId: h.kind, damage: h.damage, kind: h.kind === "orb" ? "projectile" : "magic", dirX, dirZ, push: 5, lift: 0, stun: 22, hitstop: 6, point: { x: target.pos.x, y: target.pos.y + 1, z: target.pos.z }, shake: 0.4, gain: 0 };
    if (target.receive(info)) {
      h.hit = true;
      made.push(info);
      events.push({ type: "hit", attackerId: "sovereign", victimId: target.id, moveId: h.kind, kind: info.kind, point: info.point, damage: h.damage, strength: info.shake, dirX, dirZ });
      // an orb is spent by what it hits; spikes and rings go on
      if (h.kind === "orb") h.life = h.age;
    }
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].age >= list[i].life) list.splice(i, 1);
  return made;
}
