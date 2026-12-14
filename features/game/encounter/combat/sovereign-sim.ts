// The Fallen Sovereign's mind and body, advanced in fixed 1/60 s steps like the Knight's. Pure arithmetic with a seeded random source, so a fight with the same
// inputs is the same fight and the tests can play whole ones. She waits and watches, closes or keeps her distance, then chooses an attack the way a person would:
// by how far away the Knight is, never the same attack twice running, with her appetite for the dangerous ones growing as her health falls. Every attack begins
// with a telegraph (the move's startup) in which nothing can hurt; what hurts after it is either her staff (judged by the same swept-blade test as his sword) or
// something she spawns (an orb, a line of crystals, a ring). Her health crosses two thresholds into three phases; each is a real change in what she does.
import { nova, orb, spike, type Hazard } from "./hazards";
import { BOSS_MOVES, BOSS_STATES } from "./sovereign-data";
import { FRAME } from "./tuning";
import type { Combatant, HitInfo, MoveDef, Motion, SimEvent } from "./types";
import { approach, approachAngle, clamp, copy, flatDistance, v3, yawOf, type V3 } from "./vec";

export interface BossArena {
  /** The fighter she is fighting. */
  player: Combatant;
  spawn(h: Hazard): void;
  groundAt(x: number, z: number): number;
}

export type BossState = "idle" | "attack" | "stagger" | "phase" | "dead";

interface Attack {
  id: string;
  /** The moves it plays, one after another. */
  moves: string[];
  /** The distances (to the Knight) at which she will choose it. */
  band: [number, number];
  /** How much she wants it in phase 1, 2 and 3 (0 means she does not have it yet). */
  weight: [number, number, number];
}

export const ATTACKS: Attack[] = [
  { id: "sweep", moves: ["sweep1"], band: [0, 2.9], weight: [3, 2, 1] },
  { id: "combo", moves: ["sweep1", "sweep2"], band: [0, 2.9], weight: [1, 3, 3] },
  { id: "slam", moves: ["slam"], band: [1.2, 6.5], weight: [2, 2, 2] },
  { id: "orb", moves: ["orb"], band: [2.2, 13], weight: [3, 2, 2] },
  { id: "blink", moves: ["blinkOut", "blinkStrike"], band: [2.4, 14], weight: [0, 3, 3] },
  { id: "nova", moves: ["nova"], band: [0, 7.5], weight: [0, 0, 4] },
];

interface PhaseConfig {
  /** Frames she waits between attacks (a range). */
  think: [number, number];
  /** How far she likes to stand from him, and how fast she moves. */
  distance: number;
  speed: number;
  /** Orbs thrown at once, and lines of crystals. */
  orbs: number;
  lines: number;
  orbSpeed: number;
  poise: number;
}

export const PHASES: PhaseConfig[] = [
  { think: [60, 96], distance: 3.2, speed: 2.4, orbs: 1, lines: 1, orbSpeed: 7.5, poise: 70 },
  { think: [34, 60], distance: 2.8, speed: 2.9, orbs: 2, lines: 3, orbSpeed: 8.5, poise: 60 },
  { think: [18, 36], distance: 2.4, speed: 3.4, orbs: 3, lines: 3, orbSpeed: 9.5, poise: 50 },
];

export const BOSS_HP = 480;
/** The health at or below which she moves to phase 2 and phase 3. */
export const PHASE_AT = [BOSS_HP * (2 / 3), BOSS_HP / 3];

export interface BossRun {
  def: MoveDef;
  frame: number;
  connected: boolean;
  hit: Set<string>;
}

const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export class SovereignSim implements Combatant {
  readonly id = "sovereign";
  readonly team = "enemy" as const;
  pos = v3(0, 0, 4);
  vel = v3();
  yaw = Math.PI;
  readonly radius = 0.55;
  readonly height = 2.2;
  hp = BOSS_HP;
  readonly hpMax = BOSS_HP;
  invuln = 0;
  hitstop = 0;
  dead = false;

  state: BossState = "idle";
  phase = 1;
  move: BossRun | null = null;
  attackId = "";
  lastAttack = "";
  /** The moves still to play in the attack she is in. */
  queue: string[] = [];
  think = 70;
  stateFrame = 0;
  poise: number;
  sinceHit = 999;
  /** 0 (gone) to 1 (fully there): she fades out and in when she blinks. */
  alpha = 1;
  frame = 0;
  events: SimEvent[] = [];
  private rng: () => number;
  private blinkInvuln = false;

  constructor(
    private readonly moves: Record<string, MoveDef>,
    private readonly seed = 1,
  ) {
    this.rng = mulberry32(seed);
    this.poise = PHASES[0].poise;
  }

  /** Back to the start of the fight. */
  reset(x = 0, z = 4): void {
    this.rng = mulberry32(this.seed);
    this.pos = v3(x, 0, z);
    this.vel = v3();
    this.yaw = Math.PI;
    this.hp = this.hpMax;
    this.invuln = 0;
    this.hitstop = 0;
    this.dead = false;
    this.state = "idle";
    this.phase = 1;
    this.move = null;
    this.queue = [];
    this.attackId = "";
    this.lastAttack = "";
    this.think = 70;
    this.stateFrame = 0;
    this.poise = PHASES[0].poise;
    this.alpha = 1;
    this.blinkInvuln = false;
  }

  get config(): PhaseConfig {
    return PHASES[this.phase - 1];
  }

  private emit(e: SimEvent): void {
    this.events.push(e);
  }

  private rand(a: number, b: number): number {
    return a + this.rng() * (b - a);
  }

  // ----------------------------------------------------------------------------------------------------------------------------------- stepping

  step(arena: BossArena): void {
    this.frame++;
    this.sinceHit++;
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    if (this.invuln > 0) this.invuln--;
    if (this.sinceHit > 120) this.poise = Math.min(this.config.poise, this.poise + 0.25);
    const player = arena.player;
    switch (this.state) {
      case "idle":
        this.idleStep(arena, player);
        break;
      case "attack":
        this.attackStep(arena, player);
        break;
      case "stagger":
        this.stateFrame++;
        this.vel.x = approach(this.vel.x, 0, 14 * FRAME);
        this.vel.z = approach(this.vel.z, 0, 14 * FRAME);
        if (this.stateFrame >= BOSS_STATES.stagger) this.toIdle(26);
        break;
      case "phase":
        this.stateFrame++;
        this.vel.x = approach(this.vel.x, 0, 20 * FRAME);
        this.vel.z = approach(this.vel.z, 0, 20 * FRAME);
        if (this.stateFrame >= BOSS_STATES.phase) this.toIdle(30);
        break;
      case "dead":
        this.stateFrame++;
        this.vel.x = approach(this.vel.x, 0, 14 * FRAME);
        this.vel.z = approach(this.vel.z, 0, 14 * FRAME);
        break;
    }
    this.pos.x += this.vel.x * FRAME;
    this.pos.z += this.vel.z * FRAME;
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > 23) {
      this.pos.x *= 23 / r;
      this.pos.z *= 23 / r;
    }
    this.pos.y = arena.groundAt(this.pos.x, this.pos.z);
  }

  private face(player: Combatant, rate: number): void {
    this.yaw = approachAngle(this.yaw, yawOf(player.pos.x - this.pos.x, player.pos.z - this.pos.z), rate * FRAME);
  }

  private toIdle(think: number): void {
    this.state = "idle";
    this.move = null;
    this.queue = [];
    this.think = think;
    this.alpha = 1;
    this.blinkInvuln = false;
  }

  private idleStep(arena: BossArena, player: Combatant): void {
    const cfg = this.config;
    this.face(player, 6);
    const dist = flatDistance(this.pos, player.pos);
    // keep her distance: close in when he is far, back off when he is on top of her
    let want = 0;
    if (dist > cfg.distance + 0.8) want = cfg.speed;
    else if (dist < 1.5) want = -cfg.speed * 0.7;
    const f = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
    this.vel.x = approach(this.vel.x, f.x * want, 12 * FRAME);
    this.vel.z = approach(this.vel.z, f.z * want, 12 * FRAME);
    this.think--;
    if (this.think <= 0) this.choose(arena, player, dist);
  }

  /** Picks her next attack: those in range for the distance, by her appetite for them in this phase, never the one she just used. */
  private choose(arena: BossArena, player: Combatant, dist: number): void {
    const pool = ATTACKS.filter((a) => dist >= a.band[0] && dist <= a.band[1] && a.weight[this.phase - 1] > 0 && a.id !== this.lastAttack);
    if (pool.length === 0) {
      // nothing fits from here: she moves on and thinks again shortly
      this.think = 12;
      return;
    }
    let total = 0;
    for (const a of pool) total += a.weight[this.phase - 1];
    let roll = this.rng() * total;
    let pick = pool[pool.length - 1];
    for (const a of pool) {
      roll -= a.weight[this.phase - 1];
      if (roll <= 0) {
        pick = a;
        break;
      }
    }
    this.lastAttack = pick.id;
    this.attackId = pick.id;
    this.queue = [...pick.moves];
    void arena;
    void player;
    this.nextMove();
  }

  /** Starts the named attack at once, from wherever she is (for the tests and the lab; her own choosing goes through `choose`). */
  force(attackId: string): void {
    const a = ATTACKS.find((x) => x.id === attackId);
    if (!a) throw new Error(`The Sovereign has no attack ${attackId}`);
    this.lastAttack = a.id;
    this.attackId = a.id;
    this.queue = [...a.moves];
    this.move = null;
    this.nextMove();
  }

  private nextMove(): void {
    const id = this.queue.shift();
    if (!id) return this.toIdle(Math.round(this.rand(...this.config.think)));
    const def = this.moves[id];
    if (!def) throw new Error(`The Sovereign has no move ${id}`);
    this.state = "attack";
    this.move = { def, frame: 0, connected: false, hit: new Set() };
    this.vel.x = 0;
    this.vel.z = 0;
    this.emit({ type: "moveStart", id: this.id, moveId: id });
  }

  private attackStep(arena: BossArena, player: Combatant): void {
    const run = this.move;
    if (!run) return this.toIdle(30);
    const def = run.def;
    // she tracks him through the first part of the telegraph, then commits to where she is facing
    if (run.frame < def.startup - 8) this.face(player, def.id === "blinkStrike" ? 20 : 4);
    run.frame++;
    for (const e of def.events) if (e.frame === run.frame) this.handleEvent(e.name, arena, player);
    this.fade(run);
    this.applyMotion(run);
    if (run.frame >= def.startup + def.active + def.recovery) {
      this.emit({ type: "moveEnd", id: this.id, moveId: def.id });
      this.move = null;
      if (this.queue.length > 0) this.nextMove();
      else this.toIdle(Math.round(this.rand(...this.config.think)));
    }
  }

  /** She fades out as she blinks and back in as the strike begins. */
  private fade(run: BossRun): void {
    if (run.def.id === "blinkOut") this.alpha = Math.max(0, 1 - run.frame / 16);
    else if (run.def.id === "blinkStrike") this.alpha = Math.min(1, run.frame / 8);
    this.blinkInvuln = this.alpha < 0.6;
  }

  private applyMotion(run: BossRun): void {
    const f = run.frame;
    run.def.motion.forEach((m: Motion) => {
      if (f <= m.from || f > m.to) return;
      const span = Math.max(1, m.to - m.from);
      const curve = (u: number) => (m.curve === "out" ? 1 - (1 - clamp(u, 0, 1)) ** 2 : clamp(u, 0, 1));
      const delta = curve((f - m.from) / span) - curve((f - 1 - m.from) / span);
      this.pos.x += Math.sin(this.yaw) * (m.forward ?? 0) * delta;
      this.pos.z += Math.cos(this.yaw) * (m.forward ?? 0) * delta;
    });
  }

  // ---------------------------------------------------------------------------------------------------------------------------------- what moves do

  private handleEvent(name: string, arena: BossArena, player: Combatant): void {
    const cfg = this.config;
    const dx = player.pos.x - this.pos.x;
    const dz = player.pos.z - this.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    const toX = dx / len;
    const toZ = dz / len;
    const run = this.move;
    if (run) this.emit({ type: "moveEvent", id: this.id, moveId: run.def.id, name, pos: copy(this.pos) });
    switch (name) {
      case "spikes": {
        // a line (or a fan of them) of crystals toward where he stands now; each glows for a beat and then erupts, the line running out in a wave
        const fan = cfg.lines === 1 ? [0] : [-0.38, 0, 0.38];
        for (const a of fan) {
          const c = Math.cos(a);
          const s = Math.sin(a);
          const dirX = toX * c - toZ * s;
          const dirZ = toX * s + toZ * c;
          for (let i = 0; i < (this.phase === 3 ? 8 : 6); i++) {
            const d = 1.3 + 0.95 * i;
            const h = spike(this.pos.x + dirX * d, this.pos.z + dirZ * d, 30 + 3 * i, 16);
            arena.spawn(h);
            this.emit({ type: "spawn", id: this.id, kind: "spike", pos: v3(h.x, 0, h.z) });
          }
        }
        break;
      }
      case "cast": {
        const spread = cfg.orbs === 1 ? [0] : cfg.orbs === 2 ? [-0.14, 0.14] : [-0.26, 0, 0.26];
        for (const a of spread) {
          const c = Math.cos(a);
          const s = Math.sin(a);
          const h = orb(this.pos.x + Math.sin(this.yaw) * 1.3, this.pos.z + Math.cos(this.yaw) * 1.3, toX * c - toZ * s, toX * s + toZ * c, cfg.orbSpeed, 12);
          arena.spawn(h);
          this.emit({ type: "spawn", id: this.id, kind: "orb", pos: v3(h.x, 1.2, h.z) });
        }
        break;
      }
      case "blink": {
        // out of sight and back in behind him
        const behind = { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) };
        this.pos.x = player.pos.x + behind.x * 1.9;
        this.pos.z = player.pos.z + behind.z * 1.9;
        this.yaw = yawOf(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
        break;
      }
      case "nova": {
        const h = nova(this.pos.x, this.pos.z, 0, 7.5, 16);
        arena.spawn(h);
        this.emit({ type: "spawn", id: this.id, kind: "nova", pos: v3(h.x, 0, h.z) });
        break;
      }
      default:
        break;
    }
  }

  // ------------------------------------------------------------------------------------------------------------------------------------- being hit

  receive(hit: HitInfo): boolean {
    if (this.dead || this.invuln > 0 || this.blinkInvuln || this.state === "phase") return false;
    const vulnerable = this.state === "stagger" ? 1.3 : 1;
    this.hp = Math.max(0, this.hp - hit.damage * vulnerable);
    this.hitstop = Math.max(this.hitstop, hit.hitstop);
    this.sinceHit = 0;
    this.poise -= hit.damage * (hit.kind === "heavy" ? 1.6 : 1);
    // a hit is felt: a small shove, which does not interrupt what she is doing
    if (this.state !== "attack") {
      this.vel.x += hit.dirX * hit.push * 0.25;
      this.vel.z += hit.dirZ * hit.push * 0.25;
    }
    // the end of the fight, or the crossing into a new phase (she cannot be carried across a threshold by one big blow)
    if (this.hp <= 0 && this.phase === 3) {
      this.die();
      return true;
    }
    const threshold = PHASE_AT[this.phase - 1];
    if (this.phase < 3 && (this.hp <= threshold || this.hp <= 0)) {
      this.hp = Math.max(this.hp, threshold - 1);
      this.beginPhase();
      return true;
    }
    if (this.poise <= 0 && (this.state === "idle" || this.state === "attack")) this.beginStagger();
    return true;
  }

  private beginStagger(): void {
    this.state = "stagger";
    this.stateFrame = 0;
    this.move = null;
    this.queue = [];
    this.poise = this.config.poise;
    this.alpha = 1;
    this.blinkInvuln = false;
    this.emit({ type: "stagger", id: this.id });
  }

  private beginPhase(): void {
    this.phase++;
    this.state = "phase";
    this.stateFrame = 0;
    this.move = null;
    this.queue = [];
    this.invuln = BOSS_STATES.phase;
    this.poise = this.config.poise;
    this.alpha = 1;
    this.blinkInvuln = false;
    this.emit({ type: "phase", id: this.id, phase: this.phase });
  }

  private die(): void {
    this.dead = true;
    this.state = "dead";
    this.move = null;
    this.queue = [];
    this.alpha = 1;
    this.emit({ type: "death", id: this.id });
  }

  /** Called by the hit resolution when one of her swings lands. */
  noteConnected(victimId: string): void {
    if (!this.move) return;
    this.move.connected = true;
    this.move.hit.add(victimId);
  }

  /** Everything the animator and the readout need. */
  view() {
    return {
      state: this.state,
      moveId: this.move?.def.id ?? null,
      moveFrame: this.move?.frame ?? 0,
      stateFrame: this.stateFrame,
      hitstop: this.hitstop,
      speed: Math.hypot(this.vel.x, this.vel.z),
      alpha: this.alpha,
      phase: this.phase,
      /** Whether she is in the telegraph of an attack (a warning the player can read). */
      telegraph: !!this.move && this.move.frame <= this.move.def.startup,
    };
  }
}

/** The frame data as MoveDefs with no hit volumes (the sprite layer fills those in from the baked clips). */
export const bossMoveData = BOSS_MOVES;
export type { V3 };
