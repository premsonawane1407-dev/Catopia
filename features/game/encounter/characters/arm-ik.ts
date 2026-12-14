// Puts the sword where a move wants it. A slash is designed as the path of the blade (where the grip is, where the blade points, how it is rolled) and this
// finds the arm that holds it there: a two-bone solve for the shoulder, elbow and wrist that places the hand so the sword's grip and blade land exactly on the
// target. One freedom is left, the swivel (the elbow can sit anywhere on a circle round the line from shoulder to wrist), and it is used to keep the wrist
// within what a wrist does and the elbow near where an elbow is, moving smoothly from frame to frame. The answer is written back as ordinary pose channels,
// so the blender, masks and layers treat the result like any hand-keyed arm. It runs while the clips are baked, not while the game plays.
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { CHANNELS, DEG, RX, RY, RZ, type Pose } from "./pose";
import type { Rig } from "./rig";
import { swordSocket } from "./sword-model";

export interface SwordTarget {
  /** Where the middle of the grip is, in the fighter's frame (x to his left, y up, z forward). */
  grip: Vector3;
  /** How the sword is turned: its own X (guard), Y (blade) and Z (flat) axes, as a rotation into the fighter's frame. */
  rot: Quaternion;
  /** Which way the elbow bulges, if it must be a particular way (the swivel is then not searched for). */
  pole?: Vector3;
}

export interface ArmSolution {
  /** How much of the arm's full length the reach used: 1 is a fully straight arm (anything more is clamped and the grip falls short). */
  stretch: number;
  /** How far the grip missed its target, in world units (zero unless the target was out of reach). */
  miss: number;
  /** The channel values written (degrees): upper arm (x, y, z), elbow, wrist (flex, twist, deviation). */
  upperArm: [number, number, number];
  elbow: number;
  wrist: [number, number, number];
  /** The swivel chosen, radians (NaN when the pole was fixed). */
  swivel: number;
}

/** The default elbow direction for each side: out to the side, down, and a little behind. */
export const ELBOW_POLE = {
  R: new Vector3(-0.5, -0.8, -0.35),
  L: new Vector3(0.5, -0.8, -0.35),
} as const;

/**
 * The direction the swivel is measured from when nothing better is known. The reference is projected square to the shoulder-to-wrist line, and where the line
 * runs along it (or exactly against it) that projection spins wildly and takes the whole arm with it, so a move picks its own with `chooseReference`.
 */
const HOME_REF = {
  R: new Vector3(-0.15, 0, -1).normalize(),
  L: new Vector3(0.15, 0, -1).normalize(),
} as const;

/** The directions a reference is chosen from: every way of pointing along the cube's axes, edges and corners. */
const CANDIDATES: Vector3[] = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) CANDIDATES.push(new Vector3(x, y, z).normalize());

/** How far each wrist angle may go (degrees) before it counts as strained, and how heavily the elbow's departure from its natural place is weighed. */
const WRIST_SOFT = { flex: 75, twist: 70, deviation: 30 };
const ELBOW_WEIGHT = 1.0;
/** How strongly a change of swivel from the previous frame is resisted: turning the elbow a quarter turn in a frame costs as much as a badly strained wrist. */
const CONTINUITY = 1.2;

interface Candidate {
  upper: [number, number, number];
  bend: number;
  wrist: [number, number, number];
  cost: number;
}

const T = {
  euler: new Euler(),
  m: new Matrix4(),
  shoulder: new Vector3(),
  wristWanted: new Vector3(),
  wrist: new Vector3(),
  line: new Vector3(),
  home: new Vector3(),
  natural: new Vector3(),
  side: new Vector3(),
  pole: new Vector3(),
  elbow: new Vector3(),
  bone1: new Vector3(),
  bone2: new Vector3(),
  bend: new Vector3(),
  across: new Vector3(),
  down: new Vector3(),
  qParent: new Quaternion(),
  qHand: new Quaternion(),
  qUpper: new Quaternion(),
  qLocal: new Quaternion(),
  qFore: new Quaternion(),
  qHinge: new Quaternion(),
  axisX: new Vector3(1, 0, 0),
};

export class ArmIK {
  private readonly upperArm: number;
  private readonly forearm: number;
  private readonly hand: number;
  private readonly shoulder: number;
  readonly upperLength: number;
  readonly foreLength: number;
  private readonly socket: Matrix4;
  private readonly socketRotInv: Quaternion;
  private readonly socketPos: Vector3;
  // The geometry of the current solve, shared by every swivel tried.
  private along = 0;
  private out = 0;
  private reach = 0;
  private distance = 0;
  private miss = 0;
  private fixedPole = false;
  private naturalWeight = 1;
  /** What the swivel is measured from (see `chooseReference`); null until one is chosen. */
  private reference: Vector3 | null = null;

  constructor(
    private readonly rig: Rig,
    readonly side: "L" | "R",
  ) {
    this.shoulder = rig.id(`shoulder${side}`);
    this.upperArm = rig.id(`upperArm${side}`);
    this.forearm = rig.id(`forearm${side}`);
    this.hand = rig.id(`hand${side}`);
    const rest = rig.rest;
    this.upperLength = Math.hypot(rest[this.forearm * 3], rest[this.forearm * 3 + 1], rest[this.forearm * 3 + 2]);
    this.foreLength = Math.hypot(rest[this.hand * 3], rest[this.hand * 3 + 1], rest[this.hand * 3 + 2]);
    this.socket = swordSocket();
    this.socketPos = new Vector3().setFromMatrixPosition(this.socket);
    this.socketRotInv = new Quaternion().setFromRotationMatrix(this.socket).invert();
  }

  /**
   * Poses the arm. Everything but the arm's own channels must already be in `pose`; they are read from it (the torso decides where the shoulder is) and the
   * arm's are overwritten. `previousSwivel` (the swivel of the frame before) keeps the elbow from jumping; without it the whole circle is searched.
   */
  solve(pose: Pose, target: SwordTarget, previousSwivel?: number): ArmSolution {
    this.prepare(pose, target);
    return this.solveWith(pose, target.pole ? Number.NaN : this.search(previousSwivel));
  }

  /** The strain of the arm at `n` evenly spaced swivels round the circle, for the current target (after `prepare`). */
  costs(n: number): number[] {
    return Array.from({ length: n }, (_, k) => this.candidate(-Math.PI + (k / n) * Math.PI * 2).cost);
  }

  /** Works out where the shoulder is and how far the wrist has to reach for this target; the swivel is chosen next. */
  prepare(pose: Pose, target: SwordTarget): void {
    this.fixedPole = target.pole !== undefined;
    const rig = this.rig;
    // The shoulder's frame does not depend on the arm, so one pass with the arm at rest gives it.
    for (const j of [this.upperArm, this.forearm, this.hand]) for (let c = 0; c < CHANNELS; c++) pose[j * CHANNELS + c] = 0;
    rig.apply(pose);
    rig.nodes[this.upperArm].getWorldPosition(T.shoulder);
    rig.nodes[this.shoulder].getWorldQuaternion(T.qParent);

    // The hand that holds the sword where it is wanted: the grip is the hand plus the socket's offset, turned with the hand.
    T.qHand.copy(target.rot).multiply(this.socketRotInv);
    T.wristWanted.copy(this.socketPos).applyQuaternion(T.qHand).negate().add(target.grip);

    const L1 = this.upperLength;
    const L2 = this.foreLength;
    T.line.subVectors(T.wristWanted, T.shoulder);
    this.distance = T.line.length();
    this.reach = Math.min(Math.max(this.distance, Math.abs(L1 - L2) + 1e-3), (L1 + L2) * 0.9995);
    T.line.multiplyScalar(1 / Math.max(this.distance, 1e-6));
    this.along = (L1 * L1 - L2 * L2 + this.reach * this.reach) / (2 * this.reach);
    this.out = Math.sqrt(Math.max(0, L1 * L1 - this.along * this.along));
    T.wrist.copy(T.shoulder).addScaledVector(T.line, this.reach);
    this.miss = T.wrist.distanceTo(T.wristWanted);
    this.pickHome(target.pole ?? this.reference ?? HOME_REF[this.side]);
    // Where the elbow would rest, as a direction square to the line and how much to trust it (it fades where the line runs along the rest direction).
    if (this.fixedPole) {
      T.natural.copy(T.home);
      this.naturalWeight = 1;
    } else {
      const p = ELBOW_POLE[this.side];
      T.natural.copy(p).addScaledVector(T.line, -p.dot(T.line));
      const len = T.natural.length();
      this.naturalWeight = Math.min(1, len / (p.length() * 0.6));
      if (len > 1e-6) T.natural.multiplyScalar(1 / len);
      else T.natural.copy(T.home);
    }
  }

  /** The direction from the shoulder to the wrist for the current target (after `prepare`), in the fighter's frame. */
  lineDirection(out: Vector3): Vector3 {
    return out.copy(T.line);
  }

  /**
   * Picks the direction the swivel is measured from for a whole move: the one that the shoulder-to-wrist line, over all `lines`, comes nearest to running
   * along or against the least. Within one move the swivel is then a smooth thing, with no frame where its zero spins round.
   */
  chooseReference(lines: readonly Vector3[]): void {
    let best = HOME_REF[this.side];
    let bestGap = -1;
    for (const c of CANDIDATES) {
      let worst = 0;
      for (const l of lines) worst = Math.max(worst, Math.abs(c.dot(l)));
      const gap = 1 - worst;
      if (gap > bestGap + 1e-9) {
        bestGap = gap;
        best = c;
      }
    }
    this.reference = best.clone();
  }

  /** The swivel at which the elbow sits where it naturally would for the current target (after `prepare`); a move starts and ends near this. */
  naturalSwivel(): number {
    return Math.atan2(T.natural.dot(T.side) / Math.max(T.side.length(), 1e-6), T.natural.dot(T.home));
  }

  /** Writes the arm for a swivel (NaN: the pole given in the target, unturned). */
  solveWith(pose: Pose, swivel: number): ArmSolution {
    const L1 = this.upperLength;
    const L2 = this.foreLength;
    const best = this.candidate(Number.isNaN(swivel) ? 0 : swivel);
    this.write(pose, this.upperArm, best.upper);
    pose[this.forearm * CHANNELS + RX] = best.bend;
    this.write(pose, this.hand, best.wrist);
    return {
      stretch: Math.min(this.distance, L1 + L2) / (L1 + L2),
      miss: this.miss,
      upperArm: [best.upper[0] / DEG, best.upper[1] / DEG, best.upper[2] / DEG],
      elbow: best.bend / DEG,
      wrist: [best.wrist[0] / DEG, best.wrist[1] / DEG, best.wrist[2] / DEG],
      swivel,
    };
  }

  /** Sets `T.home` to the elbow direction nearest `wanted` that is square to the line from the shoulder to the wrist, and `T.side` to the way a swivel turns it. */
  private pickHome(wanted: Vector3): void {
    const outward = this.side === "R" ? -1 : 1;
    const candidates = [wanted, T.across.set(outward, 0, 0), T.down.set(0, -1, 0), T.bend.set(0, 0, -1)];
    T.home.set(0, -1, 0);
    for (const c of candidates) {
      T.pole.copy(c).addScaledVector(T.line, -c.dot(T.line));
      if (T.pole.lengthSq() > 1e-4) {
        T.home.copy(T.pole).normalize();
        break;
      }
    }
    T.side.crossVectors(T.line, T.home);
  }

  /** The swivel with the least strain: a coarse sweep round the circle, then a fine search near the best. */
  private search(previous: number | undefined): number {
    const cost = (phi: number) => {
      const c = this.candidate(phi).cost;
      if (previous === undefined || Number.isNaN(previous)) return c;
      let d = phi - previous;
      d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
      return c + CONTINUITY * (d / (Math.PI / 2)) ** 2;
    };
    let best = 0;
    let bestCost = Infinity;
    const steps = 48;
    for (let i = 0; i < steps; i++) {
      let phi = -Math.PI + (i / steps) * Math.PI * 2;
      if (previous !== undefined && !Number.isNaN(previous)) phi = previous + (i / steps) * Math.PI * 2 - Math.PI;
      const c = cost(phi);
      if (c < bestCost) {
        bestCost = c;
        best = phi;
      }
    }
    // Ternary search in the bracket around the best coarse step (the cost is smooth there).
    let lo = best - (Math.PI * 2) / steps;
    let hi = best + (Math.PI * 2) / steps;
    for (let i = 0; i < 14; i++) {
      const a = lo + (hi - lo) / 3;
      const b = hi - (hi - lo) / 3;
      if (cost(a) < cost(b)) hi = b;
      else lo = a;
    }
    return (lo + hi) / 2;
  }

  /** The arm for a given swivel: the channels and how strained it is. */
  private candidate(swivel: number): Candidate {
    const L1 = this.upperLength;
    const L2 = this.foreLength;
    // The elbow's direction: `home` turned about the shoulder-to-wrist line.
    T.pole.copy(T.home).multiplyScalar(Math.cos(swivel)).addScaledVector(T.side, Math.sin(swivel));
    T.elbow.copy(T.shoulder).addScaledVector(T.line, this.along).addScaledVector(T.pole, this.out);
    T.bone1.subVectors(T.elbow, T.shoulder).multiplyScalar(1 / L1);
    T.bone2.subVectors(T.wrist, T.elbow).multiplyScalar(1 / L2);
    // The bend plane. The forearm leaves the upper arm's line toward `bend` (away from the elbow's pole); the hinge's axis is the plane's normal.
    T.bend.copy(T.bone2).addScaledVector(T.bone1, -T.bone1.dot(T.bone2));
    if (T.bend.lengthSq() < 1e-8) T.bend.copy(T.pole).negate();
    T.bend.normalize();
    T.across.crossVectors(T.bend, T.bone1);
    // The upper arm's own axes: X across the bend plane, Y back up the bone, Z toward the way the forearm bends.
    T.down.copy(T.bone1).negate();
    T.m.makeBasis(T.across, T.down, T.bend);
    T.qUpper.setFromRotationMatrix(T.m);
    const bend = Math.acos(Math.min(1, Math.max(-1, T.bone1.dot(T.bone2))));

    // To the channels the rig reads. The upper arm is relative to the shoulder; the forearm is a hinge; the hand takes whatever is left to hold the blade.
    T.qLocal.copy(T.qParent).invert().multiply(T.qUpper);
    const upper = this.channels(this.upperArm, T.qLocal);
    T.qHinge.setFromAxisAngle(T.axisX, -bend);
    T.qFore.copy(T.qUpper).multiply(T.qHinge);
    T.qLocal.copy(T.qFore).invert().multiply(T.qHand);
    const wrist = this.channels(this.hand, T.qLocal);

    const strain =
      (wrist[0] / DEG / WRIST_SOFT.flex) ** 2 + (wrist[1] / DEG / WRIST_SOFT.twist) ** 2 + (wrist[2] / DEG / WRIST_SOFT.deviation) ** 2;
    // A wrist bent nearly a quarter turn is close to the joint's gimbal lock, where twist and deviation swap places violently from one frame to the next.
    const flex = Math.abs(wrist[0]) / DEG;
    const gimbal = flex > 52 ? ((flex - 52) / 22) ** 2 : 0;
    // The same near the shoulder's own lock (its middle angle at a quarter turn), which would make the whole arm flip from one frame to the next.
    const shoulderY = Math.abs(upper[1]) / DEG;
    const shoulderGimbal = shoulderY > 48 ? ((shoulderY - 48) / 16) ** 2 * 2 : 0;
    const elbowOff = 1 - T.pole.dot(T.natural);
    return { upper, bend, wrist, cost: strain + gimbal + shoulderGimbal + this.naturalWeight * ELBOW_WEIGHT * elbowOff * elbowOff * 4 };
  }

  /** The authored channels (radians) for a local rotation of one of the arm's joints. */
  private channels(joint: number, q: Quaternion): [number, number, number] {
    const euler = T.euler.setFromQuaternion(q, this.rig.orders[joint]);
    const s = joint * 3;
    return [euler.x * this.rig.signs[s], euler.y * this.rig.signs[s + 1], euler.z * this.rig.signs[s + 2]];
  }

  private write(pose: Pose, joint: number, v: [number, number, number]): void {
    const o = joint * CHANNELS;
    pose[o + RX] = v[0];
    pose[o + RY] = v[1];
    pose[o + RZ] = v[2];
  }

  /** Where the sword's grip and orientation are for the pose as the rig has it now (call after `rig.apply`), in the fighter's frame. */
  swordFrame(grip: Vector3, rot: Quaternion): void {
    const node = this.rig.nodes[this.hand];
    node.updateWorldMatrix(true, false);
    T.m.copy(node.matrixWorld).multiply(this.socket);
    grip.setFromMatrixPosition(T.m);
    rot.setFromRotationMatrix(T.m).normalize();
  }
}
