// A training dummy: something that can be hit, knocked back, launched into the air and fall again, so the Knight's moves have something to land on while they are
// built and tested. It reacts to what a hit carries (a light hit rocks it, a heavy one throws it, a launcher lifts it) and recovers.
import type { ArenaView } from "./knight-sim";
import { FRAME } from "./tuning";
import type { Combatant, HitInfo, SimEvent } from "./types";
import { approach, v3, type V3 } from "./vec";

export class TrainingDummy implements Combatant {
  readonly team = "enemy" as const;
  pos: V3;
  vel = v3();
  yaw = Math.PI;
  readonly radius = 0.42;
  readonly height = 1.7;
  hp: number;
  readonly hpMax: number;
  invuln = 0;
  hitstop = 0;
  dead = false;
  /** Frames left in the current stun, and how it is reacting (for the drawing). */
  stun = 0;
  reaction: "idle" | "light" | "heavy" | "launched" = "idle";
  /** Frames since the last hit, and a direction to lean away from the blow. */
  sinceHit = 999;
  hitDir = v3();
  grounded = true;
  /** Hits taken in a row without recovering (for combo counters and juggle tests). */
  combo = 0;
  events: SimEvent[] = [];

  constructor(
    readonly id: string,
    x: number,
    z: number,
    hp = 400,
  ) {
    this.pos = v3(x, 0, z);
    this.hp = this.hpMax = hp;
  }

  receive(hit: HitInfo): boolean {
    if (this.dead) return false;
    this.hp = Math.max(0, this.hp - hit.damage);
    this.stun = hit.stun;
    this.hitstop = hit.hitstop;
    this.sinceHit = 0;
    this.combo++;
    this.hitDir.x = hit.dirX;
    this.hitDir.z = hit.dirZ;
    this.vel.x = hit.dirX * hit.push;
    this.vel.z = hit.dirZ * hit.push;
    if (hit.lift > 0) {
      this.vel.y = hit.lift;
      this.grounded = false;
      this.reaction = "launched";
    } else this.reaction = hit.kind === "heavy" || hit.kind === "finisher" || hit.kind === "slam" ? "heavy" : "light";
    // Turn to face where the blow came from.
    this.yaw = Math.atan2(-hit.dirX, -hit.dirZ);
    if (this.hp <= 0) {
      this.hp = this.hpMax; // a dummy picks itself up
      this.events.push({ type: "death", id: this.id });
    }
    return true;
  }

  step(arena: ArenaView): void {
    this.sinceHit++;
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    if (this.stun > 0) this.stun--;
    if (this.stun === 0 && this.grounded) {
      this.reaction = "idle";
      this.combo = 0;
    }
    if (!this.grounded) this.vel.y -= 26 * FRAME;
    // Friction along the floor.
    if (this.grounded) {
      this.vel.x = approach(this.vel.x, 0, 22 * FRAME);
      this.vel.z = approach(this.vel.z, 0, 22 * FRAME);
    } else {
      this.vel.x = approach(this.vel.x, 0, 2 * FRAME);
      this.vel.z = approach(this.vel.z, 0, 2 * FRAME);
    }
    this.pos.x += this.vel.x * FRAME;
    this.pos.y += this.vel.y * FRAME;
    this.pos.z += this.vel.z * FRAME;
    const ground = arena.groundAt(this.pos.x, this.pos.z);
    if (this.pos.y <= ground) {
      this.pos.y = ground;
      if (!this.grounded && this.vel.y < 0) {
        this.grounded = true;
        this.vel.y = 0;
        this.stun = Math.max(this.stun, 10);
      }
    } else if (this.pos.y > ground + 1e-3) this.grounded = false;
  }
}
