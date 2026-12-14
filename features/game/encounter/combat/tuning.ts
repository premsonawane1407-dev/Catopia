// Every number that decides how the Knight feels, in one place, with what it means. Units are the game's world units and seconds; frames are 1/60 s. These are
// starting values tuned to the Knight's size (1.7 high) and are meant to be changed while playing in the lab.
export const FRAME = 1 / 60;

export interface Tuning {
  // ---- ground ----
  /** Top speed running, units a second. */
  runSpeed: number;
  /** How quickly he reaches it, and how quickly he stops (units a second squared): a heavy character gets going over about a tenth of a second. */
  runAccel: number;
  runDecel: number;
  /** How fast he turns to face where he is going, radians a second; reversing at speed takes a visible skid. */
  turnRate: number;
  // ---- air ----
  gravity: number;
  /** The first jump's launch speed and the double jump's. */
  jumpSpeed: number;
  doubleJumpSpeed: number;
  /** Letting go of jump early cuts the rise: the upward speed is multiplied by this. */
  jumpCut: number;
  /** Control in the air: acceleration, and the speed it tops out at. */
  airAccel: number;
  airSpeed: number;
  /** The fastest he may fall. */
  terminalSpeed: number;
  /** Frames after walking off a ledge in which a jump still counts as a ground jump, and frames a jump pressed just before landing is remembered. */
  coyoteFrames: number;
  jumpBufferFrames: number;
  /** Frames of recovery on a normal landing, and on a hard one (after a plunge or a long fall). */
  landFrames: number;
  hardLandFrames: number;
  // ---- dash ----
  dashSpeed: number;
  dashFrames: number;
  dashRecovery: number;
  /** Frames at the start of a dash during which he cannot be hit. */
  dashInvuln: number;
  airDashSpeed: number;
  airDashFrames: number;
  // ---- combat ----
  /** How long a button press is remembered, in frames (about 0.18 s). */
  bufferFrames: number;
  /** The most he will turn toward a target at the start of an attack (radians), and how far away a target can pull his attack toward it. */
  aimCone: number;
  magnetRange: number;
  /** How close he stops to a target when an attack moves him forward. */
  stopDistance: number;
  /** A body is this wide for pushing others apart. */
  bodyRadius: number;
  bodyHeight: number;
  maxHealth: number;
  maxEnergy: number;
  /** Frames of invulnerability after taking a hit that did not knock him down. */
  hurtInvuln: number;
  /** The arena is a disc of this radius; he is held back softly at its edge. */
  arenaRadius: number;
}

export const KNIGHT_TUNING: Tuning = {
  runSpeed: 6.2,
  runAccel: 52,
  runDecel: 64,
  turnRate: 15,
  gravity: 26,
  jumpSpeed: 9.2,
  doubleJumpSpeed: 8.2,
  jumpCut: 0.5,
  airAccel: 24,
  airSpeed: 6.4,
  terminalSpeed: 22,
  coyoteFrames: 6,
  jumpBufferFrames: 7,
  landFrames: 5,
  hardLandFrames: 16,
  dashSpeed: 15.5,
  dashFrames: 11,
  dashRecovery: 8,
  dashInvuln: 9,
  airDashSpeed: 12.5,
  airDashFrames: 10,
  bufferFrames: 11,
  aimCone: (75 * Math.PI) / 180,
  magnetRange: 5.5,
  stopDistance: 1.15,
  bodyRadius: 0.38,
  bodyHeight: 1.7,
  maxHealth: 100,
  maxEnergy: 100,
  hurtInvuln: 40,
  arenaRadius: 24,
};
