// The combat world: the Knight, whoever he fights (training dummies, the Sovereign), what the Sovereign leaves lying about, the flat ground, and the order things
// happen in each 1/60 s step. It owns no drawing; the lab and, later, the encounter read its state and its events.
import { TrainingDummy } from "./dummy";
import type { Hazard } from "./hazards";
import { stepHazards } from "./hazards";
import { resolveHits } from "./hits";
import type { InputFrame } from "./input";
import { KnightSim, type ArenaView, type MoveSet } from "./knight-sim";
import type { BossArena, SovereignSim } from "./sovereign-sim";
import type { Combatant, HitInfo, SimEvent } from "./types";

export class CombatArena implements ArenaView, BossArena {
  readonly knight: KnightSim;
  readonly dummies: TrainingDummy[] = [];
  /** Whoever else he fights; set with `setBoss`. */
  boss: SovereignSim | null = null;
  readonly hazards: Hazard[] = [];
  /** Everything that happened in the last step, in order. */
  events: SimEvent[] = [];
  /** Hits landed on enemies in the last step, and on the Knight. */
  hits: HitInfo[] = [];
  hurts: HitInfo[] = [];
  frame = 0;
  private readonly foes: Combatant[] = [];

  constructor(moves: MoveSet) {
    this.knight = new KnightSim(moves);
  }

  /** BossArena: the fighter the Sovereign is fighting. */
  get player(): Combatant {
    return this.knight;
  }

  groundAt(): number {
    return 0;
  }

  spawn(h: Hazard): void {
    this.hazards.push(h);
  }

  enemies(): readonly Combatant[] {
    return this.foes;
  }

  addDummy(x: number, z: number, hp?: number): TrainingDummy {
    const d = new TrainingDummy(`dummy${this.dummies.length}`, x, z, hp);
    this.dummies.push(d);
    this.foes.push(d);
    return d;
  }

  setBoss(boss: SovereignSim): void {
    this.boss = boss;
    this.foes.push(boss);
  }

  step(input: InputFrame): void {
    this.frame++;
    this.events = [];
    this.knight.events = [];
    this.knight.step(input, this);
    // Everyone moves first, then blows are judged against where they ended up, so a hit's freeze starts whole on the next frame for both sides.
    if (this.boss) {
      this.boss.events = [];
      this.boss.step(this);
      this.events.push(...this.boss.events);
    }
    for (const d of this.dummies) {
      d.events = [];
      d.step(this);
      this.events.push(...d.events);
    }
    const hurt = stepHazards(this.hazards, this.knight, this.events);
    this.hits = resolveHits(this.knight, this.foes, this.events);
    const struck = this.boss ? resolveHits(this.boss, [this.knight], this.events) : [];
    this.hurts = [...hurt, ...struck];
    this.separate();
    this.events.unshift(...this.knight.events);
  }

  /** Bodies do not overlap: the Knight and each foe are pushed apart along the line between them. */
  private separate(): void {
    const k = this.knight;
    for (const d of [...this.dummies, ...(this.boss ? [this.boss] : [])]) {
      if (k.dead || d.dead) continue;
      if (Math.abs(k.pos.y - d.pos.y) > 1.2) continue;
      const dx = d.pos.x - k.pos.x;
      const dz = d.pos.z - k.pos.z;
      const dist = Math.hypot(dx, dz);
      const min = k.radius + d.radius;
      if (dist >= min || dist === 0) continue;
      const push = (min - dist) * (k.action === "attack" ? 0.9 : 0.5);
      const nx = dx / dist;
      const nz = dz / dist;
      k.pos.x -= nx * push;
      k.pos.z -= nz * push;
      d.pos.x += nx * (min - dist - push);
      d.pos.z += nz * (min - dist - push);
    }
  }
}
