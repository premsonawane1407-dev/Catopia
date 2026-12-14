// Who gets hurt. The blade of a move in its active frames is a segment (hilt to tip) read from the animation; each simulation step it is swept from where it
// was last frame to where it is now, in a few sub-steps so a fast cut cannot pass through someone between frames, and tested against each enemy's body (a
// capsule). A swing hurts each body once. What happens to the victim is decided here once, as a `HitInfo`, and handed to the victim to react to.
import type { Combatant, HitInfo, MoveDef, SimEvent } from "./types";
import { lerp3, localToWorld, segmentSegmentDistSq, v3, type V3 } from "./vec";

const SUBSTEPS = 4;

/** Anything that swings: the Knight, the Sovereign. It has a move in progress (or none), can be frozen by a hit, and is told when a swing lands. */
export interface Attacker {
  id: string;
  team: Combatant["team"];
  pos: V3;
  yaw: number;
  hitstop: number;
  move: { def: MoveDef; frame: number; hit: Set<string> } | null;
  noteConnected(victimId: string, gain: number): void;
}

const a0 = v3();
const b0 = v3();
const aw = v3();
const bw = v3();
const feet = v3();
const head = v3();

/** Tests an attacker's current swing against `targets`; returns the hits it made this step (already applied to the victims). */
export function resolveHits(attacker: Attacker, targets: readonly Combatant[], events: SimEvent[]): HitInfo[] {
  const run = attacker.move;
  if (!run) return [];
  const def = run.def;
  const f = run.frame;
  if (attacker.hitstop > 0 || f <= def.startup || f > def.startup + def.active) return [];
  const now = def.segments[f];
  const before = def.segments[f - 1] ?? now;
  if (!now || !before) return [];
  const made: HitInfo[] = [];
  for (const target of targets) {
    if (target.dead || target.team === attacker.team || run.hit.has(target.id)) continue;
    let touched = false;
    let point: V3 | null = null;
    for (let i = 0; i < now.length && !touched; i++) {
      const seg = now[i];
      const prev = before[i] ?? seg;
      for (let s = 1; s <= SUBSTEPS && !touched; s++) {
        const u = s / SUBSTEPS;
        lerp3(prev.a, seg.a, u, a0);
        lerp3(prev.b, seg.b, u, b0);
        localToWorld(attacker.pos, attacker.yaw, a0, aw);
        localToWorld(attacker.pos, attacker.yaw, b0, bw);
        feet.x = target.pos.x;
        feet.y = target.pos.y + target.radius;
        feet.z = target.pos.z;
        head.x = target.pos.x;
        head.y = target.pos.y + Math.max(target.radius, target.height - target.radius);
        head.z = target.pos.z;
        const reach = seg.r + target.radius;
        const d2 = segmentSegmentDistSq(aw, bw, feet, head);
        if (d2 <= reach * reach) {
          touched = true;
          // where along the blade it landed: its nearest point to the body's middle, a good enough place for a spark
          const mid = lerp3(aw, bw, 0.75, v3());
          point = mid;
        }
      }
      if (touched) break;
    }
    if (!touched || !point) continue;
    const dx = target.pos.x - attacker.pos.x;
    const dz = target.pos.z - attacker.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    const p = def.hit;
    const info: HitInfo = {
      attackerId: attacker.id,
      moveId: def.id,
      damage: p.damage,
      kind: p.kind,
      dirX: dx / len,
      dirZ: dz / len,
      push: p.push,
      lift: p.lift,
      stun: p.stun,
      hitstop: p.hitstop,
      point,
      shake: p.shake,
      gain: p.gain,
    };
    if (target.receive(info)) {
      attacker.noteConnected(target.id, p.gain);
      attacker.hitstop = Math.max(attacker.hitstop, p.hitstop);
      made.push(info);
      events.push({ type: "hit", attackerId: attacker.id, victimId: target.id, moveId: def.id, kind: p.kind, point, damage: p.damage, strength: p.shake, dirX: info.dirX, dirZ: info.dirZ });
    }
  }
  return made;
}

/** The Knight's name for it, kept for the callers that grew up with it. */
export const resolveKnightHits = resolveHits;
