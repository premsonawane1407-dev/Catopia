// The Knight's body and what he is doing, advanced in fixed 1/60 s steps. Pure arithmetic: no three.js, no clock, no randomness, so the same inputs always
// produce the same fight and the tests can play whole combos. It owns movement (run, jump, double jump, air control, dash, landing), the attack state
// machine (startup, active, recovery, buffered cancels, charge, motion, aim), and what he does when he is hit. The animator and the effects only read it.
import { BUTTONS, InputBuffer, type Button, type InputFrame } from "./input";
import { FRAME, KNIGHT_TUNING, type Tuning } from "./tuning";
import { moveTotal, type Combatant, type HitInfo, type MoveDef, type Motion, type SimEvent } from "./types";
import { add, angleDiff, approach, approachAngle, clamp, copy, facingVector, flatDistance, flatLength, v3, yawOf, type V3 } from "./vec";

export type KnightAction = "ground" | "air" | "dash" | "attack" | "land" | "hurt" | "dead";

export interface MoveContext {
  grounded: boolean;
  /** Horizontal speed as a fraction of running speed. */
  speed: number;
  hasInput: boolean;
  /** The held direction relative to where he faces: how far forward (-1 back to 1 forward) and to the left. */
  inputForward: number;
  inputSide: number;
  vy: number;
  /** Frames since he left the ground. */
  airtime: number;
  /** The move being cancelled out of (null if none) and whether it had connected. */
  prev: MoveDef | null;
  prevConnected: boolean;
  /** The nearest enemy, if there is one. */
  target: { dist: number; dy: number; angle: number } | null;
  energy: number;
  /** How many frames the button has been held (for a charge). */
  frame: number;
}

export interface MoveSet {
  /** The move a button starts in this context, or null for none. */
  choose(button: Button, ctx: MoveContext): MoveDef | null;
}

export interface ArenaView {
  groundAt(x: number, z: number): number;
  enemies(): readonly Combatant[];
}

export interface MoveRun {
  def: MoveDef;
  /** Frames into the move (0 at its first frame). */
  frame: number;
  connected: boolean;
  /** Ids of the combatants this swing has already hit (one hit per target per move). */
  hit: Set<string>;
  heldFrames: number;
  /** Per-motion stretch factors, from reading the target at the start (a lunge that closes a gap). */
  stretch: number[];
  aimYaw: number;
  aimFrames: number;
  /** Where he was when the move began. */
  from: V3;
}

export class KnightSim implements Combatant {
  readonly id: string;
  readonly team = "player" as const;
  readonly tuning: Tuning;
  pos = v3();
  vel = v3();
  yaw = 0;
  readonly radius: number;
  readonly height: number;
  hp: number;
  readonly hpMax: number;
  energy: number;
  readonly energyMax: number;
  invuln = 0;
  hitstop = 0;
  dead = false;

  action: KnightAction = "ground";
  grounded = true;
  move: MoveRun | null = null;
  /** The move that just ended (for the animator to blend out of and for chains to read). */
  lastMove: MoveDef | null = null;
  jumpsUsed = 0;
  airDashUsed = false;
  coyote = 0;
  airtime = 0;
  /** Frames into the current dash / landing / hurt state. */
  stateFrame = 0;
  stateLength = 0;
  stun = 0;
  frame = 0;
  readonly buffer = new InputBuffer();
  /** Events raised since the owner last cleared them. */
  events: SimEvent[] = [];
  /** The fastest fall since the last landing, to tell a hard landing from a soft one. */
  private fallSpeed = 0;
  private dashDir = v3();
  private jumpHeld = false;
  /** Set by the hit resolution when a move connects, so cancels that need a hit open. */
  lastInput: InputFrame | null = null;

  constructor(private readonly moves: MoveSet, id = "knight", tuning: Tuning = KNIGHT_TUNING) {
    this.id = id;
    this.tuning = tuning;
    this.radius = tuning.bodyRadius;
    this.height = tuning.bodyHeight;
    this.hp = this.hpMax = tuning.maxHealth;
    this.energy = this.energyMax = tuning.maxEnergy;
  }

  /** Puts him at a place facing a way, standing. */
  place(x: number, z: number, yaw = 0, y = 0): void {
    this.pos.x = x;
    this.pos.y = y;
    this.pos.z = z;
    this.vel = v3();
    this.yaw = yaw;
    this.action = "ground";
    this.grounded = true;
    this.move = null;
    this.dead = false;
  }

  private emit(e: SimEvent): void {
    this.events.push(e);
  }

  /** The nearest living enemy: how far, how much higher, and how far off his facing it is. */
  private readTarget(arena: ArenaView): MoveContext["target"] {
    let best: Combatant | null = null;
    let bestD = Infinity;
    for (const e of arena.enemies()) {
      if (e.dead) continue;
      const d = flatDistance(this.pos, e.pos);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) return null;
    const toTarget = yawOf(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
    return { dist: bestD, dy: best.pos.y - this.pos.y, angle: angleDiff(this.yaw, toTarget) };
  }

  private context(input: InputFrame, arena: ArenaView, prev: MoveDef | null, prevConnected: boolean): MoveContext {
    const len = Math.hypot(input.moveX, input.moveZ);
    const f = facingVector(this.yaw);
    const forward = len > 0.1 ? (input.moveX * f.x + input.moveZ * f.z) / len : 0;
    const side = len > 0.1 ? (input.moveX * f.z - input.moveZ * f.x) / len : 0;
    return {
      grounded: this.grounded,
      speed: flatLength(this.vel) / this.tuning.runSpeed,
      hasInput: len > 0.1,
      inputForward: forward,
      inputSide: side,
      vy: this.vel.y,
      airtime: this.airtime,
      prev,
      prevConnected,
      target: this.readTarget(arena),
      energy: this.energy,
      frame: this.frame,
    };
  }

  step(input: InputFrame, arena: ArenaView): void {
    this.frame++;
    this.lastInput = input;
    this.buffer.record(this.frame, input);
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    if (this.invuln > 0) this.invuln--;
    switch (this.action) {
      case "ground":
      case "air":
        this.freeMovement(input, arena);
        break;
      case "dash":
        this.dashStep(input, arena);
        break;
      case "attack":
        this.attackStep(input, arena);
        break;
      case "land":
        this.landStep(input, arena);
        break;
      case "hurt":
        this.hurtStep(arena);
        break;
      case "dead":
        this.vel.x = approach(this.vel.x, 0, 30 * FRAME);
        this.vel.z = approach(this.vel.z, 0, 30 * FRAME);
        break;
    }
    this.integrate(arena, this.gravityScale());
  }

  private gravityScale(): number {
    if (this.action === "dash") return this.grounded ? 1 : 0;
    if (this.action === "attack" && this.move) return this.move.def.gravityScale;
    return 1;
  }

  // ---------------------------------------------------------------- free movement (ground and air)

  private freeMovement(input: InputFrame, arena: ArenaView): void {
    const t = this.tuning;
    const grounded = this.grounded;
    const len = Math.hypot(input.moveX, input.moveZ);
    const wantX = len > 0.05 ? (input.moveX / Math.max(1, len)) * (grounded ? t.runSpeed : t.airSpeed) : 0;
    const wantZ = len > 0.05 ? (input.moveZ / Math.max(1, len)) * (grounded ? t.runSpeed : t.airSpeed) : 0;
    const accel = grounded ? (len > 0.05 ? t.runAccel : t.runDecel) : t.airAccel;
    // A change of direction brakes harder than a speed-up, so reversing reads as a skid instead of a slide.
    const reversing = len > 0.05 && this.vel.x * wantX + this.vel.z * wantZ < 0;
    const step = accel * FRAME * (reversing && grounded ? 1.4 : 1);
    const dx = wantX - this.vel.x;
    const dz = wantZ - this.vel.z;
    const dl = Math.hypot(dx, dz);
    if (dl > 1e-6) {
      const k = Math.min(1, step / dl);
      this.vel.x += dx * k;
      this.vel.z += dz * k;
    }
    // Facing follows the motion (or the stick), at a rate that gives him weight.
    if (len > 0.2) this.yaw = approachAngle(this.yaw, yawOf(input.moveX, input.moveZ), t.turnRate * FRAME);

    if (grounded) {
      this.airtime = 0;
      this.coyote = t.coyoteFrames;
      this.jumpsUsed = 0;
      this.airDashUsed = false;
      this.action = "ground";
    } else {
      this.airtime++;
      if (this.coyote > 0) this.coyote--;
      this.action = "air";
    }

    // jump: a ground jump (or just off a ledge), then a double jump in the air
    if (this.buffer.has("jump", this.frame, t.jumpBufferFrames)) {
      if (grounded || this.coyote > 0) {
        this.buffer.consume("jump", this.frame, t.jumpBufferFrames);
        this.jump(false);
      } else if (this.jumpsUsed < 2) {
        this.buffer.consume("jump", this.frame, t.jumpBufferFrames);
        this.jump(true);
      }
    }
    // letting go of jump early cuts the rise short (once)
    if (!grounded && this.vel.y > 0 && this.jumpHeld && !input.held.jump) {
      this.vel.y *= t.jumpCut;
      this.jumpHeld = false;
    }
    if (input.held.jump === false) this.jumpHeld = false;

    // dash
    if (this.buffer.has("dash", this.frame, t.bufferFrames) && (grounded || !this.airDashUsed)) {
      this.buffer.consume("dash", this.frame, t.bufferFrames);
      this.startDash(input);
      return;
    }
    // attacks
    for (const b of ["light", "heavy", "throw", "magic"] as const) {
      if (!this.buffer.has(b, this.frame, t.bufferFrames)) continue;
      const def = this.moves.choose(b, this.context(input, arena, null, false));
      if (def && this.energy >= (def.cost ?? 0)) {
        this.buffer.consume(b, this.frame, t.bufferFrames);
        this.startMove(def, input, arena);
        return;
      }
    }
  }

  private jump(double: boolean): void {
    const t = this.tuning;
    this.vel.y = double ? t.doubleJumpSpeed : t.jumpSpeed;
    this.grounded = false;
    this.jumpsUsed = double ? 2 : Math.max(this.jumpsUsed, 1);
    this.coyote = 0;
    this.jumpHeld = true;
    this.action = "air";
    this.emit({ type: double ? "doubleJump" : "jump", id: this.id, pos: copy(this.pos) });
  }

  // ---------------------------------------------------------------- dash

  private startDash(input: InputFrame): void {
    const t = this.tuning;
    const len = Math.hypot(input.moveX, input.moveZ);
    // toward the stick, or straight ahead if it is neutral
    const d = len > 0.2 ? { x: input.moveX / len, z: input.moveZ / len } : { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
    this.dashDir = v3(d.x, 0, d.z);
    const air = !this.grounded;
    if (air) this.airDashUsed = true;
    this.action = "dash";
    this.stateFrame = 0;
    this.stateLength = air ? t.airDashFrames : t.dashFrames + t.dashRecovery;
    if (air) this.vel.y = 0;
    if (!air) this.invuln = Math.max(this.invuln, t.dashInvuln);
    this.yaw = yawOf(d.x, d.z);
    this.emit({ type: "dash", id: this.id, pos: copy(this.pos), air, dirX: d.x, dirZ: d.z });
  }

  private dashStep(input: InputFrame, arena: ArenaView): void {
    const t = this.tuning;
    const air = !this.grounded && this.stateLength === t.airDashFrames;
    const moveFrames = air ? t.airDashFrames : t.dashFrames;
    this.stateFrame++;
    if (this.stateFrame <= moveFrames) {
      // fast at the start, easing out, so the dash has a punch and a settle
      const k = 1 - Math.pow(this.stateFrame / moveFrames, 2) * 0.6;
      const speed = (air ? t.airDashSpeed : t.dashSpeed) * k;
      this.vel.x = this.dashDir.x * speed;
      this.vel.z = this.dashDir.z * speed;
      if (air) this.vel.y = 0;
    } else {
      // the recovery: he skids to a stop
      this.vel.x = approach(this.vel.x, 0, t.runDecel * 1.2 * FRAME);
      this.vel.z = approach(this.vel.z, 0, t.runDecel * 1.2 * FRAME);
    }
    // a dash can be cut short into an attack or a jump once the burst is over, and into a jump almost at once
    const earliest = Math.floor(moveFrames * 0.45);
    if (this.stateFrame >= earliest) {
      if (this.buffer.has("jump", this.frame, t.jumpBufferFrames)) {
        this.buffer.consume("jump", this.frame, t.jumpBufferFrames);
        this.endDash();
        this.jump(false);
        return;
      }
      for (const b of ["light", "heavy", "throw", "magic"] as const) {
        if (!this.buffer.has(b, this.frame, t.bufferFrames)) continue;
        const def = this.moves.choose(b, this.context(input, arena, null, false));
        if (def && this.energy >= (def.cost ?? 0)) {
          this.buffer.consume(b, this.frame, t.bufferFrames);
          this.endDash();
          this.startMove(def, input, arena);
          return;
        }
      }
    }
    if (this.stateFrame >= this.stateLength) this.endDash();
  }

  private endDash(): void {
    this.action = this.grounded ? "ground" : "air";
    this.stateFrame = 0;
  }

  // ---------------------------------------------------------------- landing

  private landStep(input: InputFrame, arena: ArenaView): void {
    this.stateFrame++;
    this.vel.x = approach(this.vel.x, 0, this.tuning.runDecel * FRAME);
    this.vel.z = approach(this.vel.z, 0, this.tuning.runDecel * FRAME);
    // everything can interrupt a landing except being slow: jump and attack straight out of it (a soft landing is no commitment)
    const t = this.tuning;
    if (this.buffer.has("jump", this.frame, t.jumpBufferFrames)) {
      this.buffer.consume("jump", this.frame, t.jumpBufferFrames);
      this.action = "ground";
      this.jump(false);
      return;
    }
    if (this.stateFrame >= this.stateLength) {
      this.action = "ground";
      this.freeMovement(input, arena);
    }
  }

  private land(hard: boolean): void {
    const t = this.tuning;
    this.action = "land";
    this.stateFrame = 0;
    this.stateLength = hard ? t.hardLandFrames : t.landFrames;
    this.airtime = 0;
    this.jumpsUsed = 0;
    this.airDashUsed = false;
    this.emit({ type: "land", id: this.id, pos: copy(this.pos), hard });
  }

  // ---------------------------------------------------------------- attacking

  startMove(def: MoveDef, input: InputFrame, arena: ArenaView): void {
    if (this.move) this.endMove(false);
    const target = this.readTarget(arena);
    const len = Math.hypot(input.moveX, input.moveZ);
    // Aim: toward the stick if it is held, pulled toward an enemy near that direction; with no stick, toward an enemy near where he faces.
    let aim = this.yaw;
    const stickYaw = len > 0.3 ? yawOf(input.moveX, input.moveZ) : this.yaw;
    if (target && target.dist < this.tuning.magnetRange * 1.6) {
      const toTarget = this.yaw + target.angle;
      if (Math.abs(angleDiff(stickYaw, toTarget)) < this.tuning.aimCone) aim = toTarget;
      else aim = len > 0.3 ? stickYaw : this.yaw;
    } else if (len > 0.3) aim = stickYaw;
    const stretch = def.motion.map((m) => {
      if (!m.adapt || !target || !m.forward) return 1;
      const wanted = Math.max(0, target.dist - this.tuning.stopDistance);
      return clamp(wanted / m.forward, 0.35, m.adapt);
    });
    this.move = { def, frame: 0, connected: false, hit: new Set(), heldFrames: 0, stretch, aimYaw: aim, aimFrames: 5, from: copy(this.pos) };
    this.action = "attack";
    if (def.stopFall && !this.grounded) this.vel.y = 0;
    if (!this.grounded) this.airtime = Math.max(this.airtime, 1);
    this.energy -= def.cost ?? 0;
    this.emit({ type: "moveStart", id: this.id, moveId: def.id });
  }

  private endMove(natural: boolean): void {
    if (!this.move) return;
    this.lastMove = this.move.def;
    this.emit({ type: "moveEnd", id: this.id, moveId: this.move.def.id });
    if (natural && !this.move.connected) this.emit({ type: "whiff", id: this.id, moveId: this.move.def.id });
    this.move = null;
    this.action = this.grounded ? "ground" : "air";
  }

  private attackStep(input: InputFrame, arena: ArenaView): void {
    const run = this.move;
    if (!run) {
      this.action = this.grounded ? "ground" : "air";
      return;
    }
    const def = run.def;
    const t = this.tuning;
    // turn toward the aim over the first few frames
    if (run.aimFrames > 0) {
      run.aimFrames--;
      this.yaw = approachAngle(this.yaw, run.aimYaw, (28 * FRAME) * 1.0);
    }
    // a charge waits at its frame while the button is held
    if (def.charge && run.frame === def.charge.atFrame && input.held[def.charge.button] && run.heldFrames < def.charge.maxHold) {
      run.heldFrames++;
      this.vel.x = approach(this.vel.x, 0, t.runDecel * FRAME);
      this.vel.z = approach(this.vel.z, 0, t.runDecel * FRAME);
      return;
    }
    run.frame++;
    for (const e of def.events) {
      if (e.frame === run.frame) this.emit({ type: "moveEvent", id: this.id, moveId: def.id, name: e.name, pos: copy(this.pos) });
    }
    this.applyMotion(run);
    // friction on whatever is left of his running speed while he is committed on the ground
    if (this.grounded) {
      this.vel.x = approach(this.vel.x, 0, t.runDecel * 0.6 * FRAME);
      this.vel.z = approach(this.vel.z, 0, t.runDecel * 0.6 * FRAME);
    }
    // cancels: a button pressed (or buffered) while a window is open starts the next thing
    for (const c of def.cancels) {
      if (run.frame < c.from || run.frame > c.to) continue;
      if (c.onHit && !run.connected) continue;
      if (!this.buffer.has(c.button, this.frame, t.bufferFrames)) continue;
      if (c.into === "dash") {
        if (!this.grounded && this.airDashUsed) continue;
        this.buffer.consume(c.button, this.frame, t.bufferFrames);
        this.endMove(false);
        this.startDash(input);
        return;
      }
      if (c.into === "jump") {
        if (!this.grounded && this.jumpsUsed >= 2) continue;
        this.buffer.consume(c.button, this.frame, t.bufferFrames);
        this.endMove(false);
        this.jump(!this.grounded);
        return;
      }
      const next = this.moves.choose(c.button, this.context(input, arena, def, run.connected));
      if (next && this.energy >= (next.cost ?? 0)) {
        this.buffer.consume(c.button, this.frame, t.bufferFrames);
        this.startMove(next, input, arena);
        return;
      }
    }
    if (run.frame >= moveTotal(def)) this.endMove(true);
  }

  /** Carries him along the move's motion curves, in his own frame, as the change since the last frame. */
  private applyMotion(run: MoveRun): void {
    const f = run.frame;
    run.def.motion.forEach((m: Motion, i) => {
      if (f <= m.from || f > m.to) return;
      const span = Math.max(1, m.to - m.from);
      const curve = (u: number) => ease(m.curve ?? "linear", clamp(u, 0, 1));
      const delta = curve((f - m.from) / span) - curve((f - 1 - m.from) / span);
      const fwd = (m.forward ?? 0) * run.stretch[i] * delta;
      const side = (m.side ?? 0) * delta;
      const up = (m.up ?? 0) * delta;
      const s = Math.sin(this.yaw);
      const c = Math.cos(this.yaw);
      // forward is (sin, cos), left is (cos, -sin)
      this.pos.x += fwd * s + side * c;
      this.pos.z += fwd * c - side * s;
      this.pos.y += up;
      if (up !== 0) this.grounded = false;
    });
  }

  // ---------------------------------------------------------------- being hit

  receive(hit: HitInfo): boolean {
    if (this.dead || this.invuln > 0) return false;
    this.hp = Math.max(0, this.hp - hit.damage);
    this.emit({ type: "hurt", id: this.id, damage: hit.damage });
    if (this.move) this.endMove(false);
    this.hitstop = Math.max(this.hitstop, hit.hitstop);
    if (this.hp <= 0) {
      this.dead = true;
      this.action = "dead";
      this.vel.x = hit.dirX * Math.max(2, hit.push);
      this.vel.z = hit.dirZ * Math.max(2, hit.push);
      this.vel.y = Math.max(hit.lift, 3);
      this.grounded = false;
      this.emit({ type: "death", id: this.id });
      return true;
    }
    this.action = "hurt";
    this.stateFrame = 0;
    this.stateLength = hit.stun;
    this.vel.x = hit.dirX * hit.push;
    this.vel.z = hit.dirZ * hit.push;
    if (hit.lift > 0) {
      this.vel.y = hit.lift;
      this.grounded = false;
    }
    this.invuln = hit.stun + this.tuning.hurtInvuln;
    return true;
  }

  private hurtStep(arena: ArenaView): void {
    void arena;
    this.stateFrame++;
    if (this.grounded) {
      this.vel.x = approach(this.vel.x, 0, this.tuning.runDecel * 0.8 * FRAME);
      this.vel.z = approach(this.vel.z, 0, this.tuning.runDecel * 0.8 * FRAME);
    }
    if (this.stateFrame >= this.stateLength && this.grounded) this.action = "ground";
    else if (this.stateFrame >= this.stateLength) this.action = "air";
  }

  /** Called by the hit resolution: the current move has hit someone. */
  noteConnected(victimId: string, gain: number): void {
    if (!this.move) return;
    this.move.connected = true;
    this.move.hit.add(victimId);
    this.energy = Math.min(this.energyMax, this.energy + gain);
  }

  // ---------------------------------------------------------------- physics

  private integrate(arena: ArenaView, gravityScale: number): void {
    const t = this.tuning;
    // gravity
    if (!this.grounded) {
      this.vel.y = Math.max(-t.terminalSpeed, this.vel.y - t.gravity * gravityScale * FRAME);
      this.fallSpeed = Math.min(this.fallSpeed, this.vel.y);
    }
    add(this.pos, { x: this.vel.x * FRAME, y: this.vel.y * FRAME, z: this.vel.z * FRAME }, this.pos);
    // the floor
    const ground = arena.groundAt(this.pos.x, this.pos.z);
    if (this.pos.y <= ground + 1e-4 && this.vel.y <= 0) {
      const wasAir = !this.grounded;
      this.pos.y = ground;
      this.vel.y = 0;
      this.grounded = true;
      if (wasAir && this.action !== "dead") {
        const hard = this.fallSpeed < -16;
        this.fallSpeed = 0;
        if (this.action === "air" || this.action === "hurt") this.land(hard);
        else if (this.action === "attack") {
          // an air move that reaches the floor ends there; a plunge lands hard, any other lands softly
          const id = this.move?.def.id ?? "";
          this.emit({ type: "land", id: this.id, pos: copy(this.pos), hard: id === "plunge" || hard });
          this.airtime = 0;
          this.jumpsUsed = 0;
          this.airDashUsed = false;
        } else if (this.action === "dash") {
          this.airtime = 0;
        }
      }
    } else if (this.pos.y > ground + 1e-3) {
      this.grounded = false;
    }
    // the arena's edge holds him in
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > t.arenaRadius) {
      const k = t.arenaRadius / r;
      this.pos.x *= k;
      this.pos.z *= k;
      const outward = (this.vel.x * this.pos.x + this.vel.z * this.pos.z) / t.arenaRadius;
      if (outward > 0) {
        this.vel.x -= (this.pos.x / t.arenaRadius) * outward;
        this.vel.z -= (this.pos.z / t.arenaRadius) * outward;
      }
    }
  }

  /** Everything the animator needs to pose him. */
  view() {
    return {
      action: this.action,
      grounded: this.grounded,
      speed: flatLength(this.vel),
      vy: this.vel.y,
      yaw: this.yaw,
      moveId: this.move?.def.id ?? null,
      moveFrame: this.move?.frame ?? 0,
      moveTotal: this.move ? moveTotal(this.move.def) : 0,
      jumpsUsed: this.jumpsUsed,
      stateFrame: this.stateFrame,
      stateLength: this.stateLength,
      hitstop: this.hitstop,
      airtime: this.airtime,
    };
  }
}

function ease(kind: NonNullable<Motion["curve"]>, u: number): number {
  switch (kind) {
    case "out":
      return 1 - (1 - u) * (1 - u);
    case "in":
      return u * u;
    case "inOut":
      return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    default:
      return u;
  }
}

/** The buttons the simulation reads, for the shell to map keys onto. */
export const COMBAT_BUTTONS = BUTTONS;
