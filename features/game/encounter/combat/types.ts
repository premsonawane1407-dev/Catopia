// The shared vocabulary of the combat simulation: what can be hit, what a hit carries, what a move is made of, and the events the simulation reports so that
// the drawing, the sound and the camera can answer to it without the simulation knowing they exist.
import type { Button } from "./input";
import type { V3 } from "./vec";

/** How a hit feels and how its reaction plays; also what the camera, sound and effects key off. */
export type HitKind = "light" | "heavy" | "launch" | "slam" | "magic" | "finisher" | "projectile";

export interface HitInfo {
  attackerId: string;
  moveId: string;
  damage: number;
  kind: HitKind;
  /** Horizontal unit vector from the attacker toward the victim (knockback goes along it). */
  dirX: number;
  dirZ: number;
  /** Horizontal speed given to the victim (negative pulls it toward the attacker), and vertical speed (a launch). */
  push: number;
  lift: number;
  /** Frames the victim is stunned, and frames both fighters freeze for. */
  stun: number;
  hitstop: number;
  /** Where the blow landed. */
  point: V3;
  /** 0 to 1: how hard the camera shakes. */
  shake: number;
  /** Energy the attacker gains. */
  gain: number;
}

export interface Combatant {
  id: string;
  team: "player" | "enemy";
  /** Where the feet are. */
  pos: V3;
  vel: V3;
  yaw: number;
  radius: number;
  height: number;
  hp: number;
  hpMax: number;
  /** Frames left during which a hit does nothing. */
  invuln: number;
  /** Frames left frozen by hit-stop. */
  hitstop: number;
  dead: boolean;
  /** Takes a hit. Returns false if it did nothing (invulnerable). */
  receive(hit: HitInfo): boolean;
}

export type SimEvent =
  | { type: "hit"; attackerId: string; victimId: string; moveId: string; kind: HitKind; point: V3; damage: number; strength: number; dirX: number; dirZ: number }
  | { type: "whiff"; id: string; moveId: string }
  | { type: "jump"; id: string; pos: V3 }
  | { type: "doubleJump"; id: string; pos: V3 }
  | { type: "land"; id: string; pos: V3; hard: boolean }
  | { type: "dash"; id: string; pos: V3; air: boolean; dirX: number; dirZ: number }
  | { type: "footstep"; id: string; side: "L" | "R"; pos: V3 }
  | { type: "moveStart"; id: string; moveId: string }
  | { type: "moveEnd"; id: string; moveId: string }
  | { type: "moveEvent"; id: string; moveId: string; name: string; pos: V3 }
  | { type: "hurt"; id: string; damage: number }
  | { type: "death"; id: string }
  | { type: "spawn"; id: string; kind: string; pos: V3 }
  | { type: "phase"; id: string; phase: number }
  | { type: "stagger"; id: string };

/** A part of the attacker that can hurt: a segment (a blade from hilt to tip, or a point when a = b) with a thickness, in the attacker's own frame. */
export interface HitSegment {
  a: V3;
  b: V3;
  r: number;
}

export interface HitProps {
  damage: number;
  kind: HitKind;
  push: number;
  lift: number;
  stun: number;
  hitstop: number;
  shake: number;
  gain: number;
}

/** A stretch of a move during which it carries the fighter somewhere, in the fighter's own frame (forward, to the left, up), as a total over the stretch. */
export interface Motion {
  from: number;
  to: number;
  forward?: number;
  side?: number;
  up?: number;
  /** How the distance is spread over the frames: even, fast at first, slow at first, or both. */
  curve?: "linear" | "out" | "in" | "inOut";
  /** A move that closes a gap: the forward distance stretches (up to this factor) to reach a target in range, and shrinks if it is close. */
  adapt?: number;
}

/** A way out of a move into the next: a button pressed during a window of frames. */
export interface Cancel {
  from: number;
  /** Last frame of the window (inclusive). */
  to: number;
  button: Button;
  /** Only available after the move has hit something. */
  onHit?: boolean;
  /** A move that may be started from any state straight out of this window (a jump or dash cancel) instead of asking the move set to choose. */
  into?: "dash" | "jump";
}

export interface MoveDef {
  id: string;
  /** The clip that animates it. Its length is the move's total length. */
  clip: string;
  startup: number;
  active: number;
  recovery: number;
  /** Frame at which the hit properties apply (every active frame, but once per target). */
  hit: HitProps;
  /** Available on the ground, and in the air. */
  ground: boolean;
  air: boolean;
  motion: Motion[];
  /** Gravity during an air move: 1 normal, 0 hangs in place. */
  gravityScale: number;
  /** Zero the vertical speed when the move begins (an air move that stops the fall). */
  stopFall?: boolean;
  /** A held button (a charge) can lengthen the startup: the move waits at this frame while the button is held, up to `maxHold` frames. */
  charge?: { atFrame: number; maxHold: number; button: Button };
  cancels: Cancel[];
  /** Named frames the animation, sound and effects care about (a trail starting, a footstep, a flash), relative to the move's start. */
  events: { frame: number; name: string }[];
  /** The hit segments for each frame of the move (baked from the animation so hits follow the real blade); null where nothing is dangerous. */
  segments: (HitSegment[] | null)[];
  /** Roughly how far it reaches, for aiming and for the enemy's reading of the player. */
  reach: number;
  /** Energy it costs. */
  cost?: number;
  /** The fighter can be hit out of it (false for a heavy committal move with armour... never used for the Knight's normals). */
  armor?: boolean;
}

export const moveTotal = (m: MoveDef): number => m.startup + m.active + m.recovery;
