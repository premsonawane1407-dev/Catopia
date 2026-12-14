import { describe, expect, it } from "vitest";
import { buildSovereignMoves } from "../sprite/sovereign-sprite";
import { buildSpriteMoves } from "../sprite/knight-sprite";
import { CombatArena } from "./arena";
import { armed, nova, novaRadius, orb, spike } from "./hazards";
import { emptyInput, type Button, type InputFrame } from "./input";
import { BOSS_MOVES } from "./sovereign-data";
import { ATTACKS, BOSS_HP, PHASE_AT, SovereignSim } from "./sovereign-sim";
import type { HitInfo, SimEvent } from "./types";

const knightMoves = buildSpriteMoves();
const bossMoves = buildSovereignMoves();

function inp(press: Button[] = [], move: [number, number] = [0, 0], hold: Button[] = []): InputFrame {
  const i = emptyInput();
  i.moveX = move[0];
  i.moveZ = move[1];
  for (const b of press) i.pressed[b] = i.held[b] = true;
  for (const b of hold) i.held[b] = true;
  return i;
}

function fight(seed = 1) {
  const arena = new CombatArena(knightMoves.set);
  const boss = new SovereignSim(bossMoves.moves, seed);
  arena.setBoss(boss);
  arena.knight.place(0, 0, 0);
  boss.reset(0, 4);
  return { arena, boss };
}

const blow = (damage: number, kind: HitInfo["kind"] = "light"): HitInfo => ({ attackerId: "knight", moveId: "test", damage, kind, dirX: 0, dirZ: 1, push: 2, lift: 0, stun: 10, hitstop: 3, point: { x: 0, y: 1, z: 0 }, shake: 0, gain: 0 });

describe("the sovereign's moves", () => {
  it("every move's clip is as long as its frame data and every melee move has a staff volume in its active frames", () => {
    for (const m of BOSS_MOVES) {
      const def = bossMoves.moves[m.id];
      const total = m.startup + m.active + m.recovery;
      expect(bossMoves.lib.clips[m.id].duration).toBeCloseTo(total / 60, 6);
      expect(def.segments).toHaveLength(total + 1);
      if (m.melee) for (let f = m.startup + 1; f <= m.startup + m.active; f++) expect(def.segments[f], `${m.id} f${f}`).not.toBeNull();
      else expect(def.segments.every((s) => s === null)).toBe(true);
    }
  });

  it("each attack names moves that exist, and has a telegraph of at least ten frames before anything can hurt", () => {
    for (const a of ATTACKS) {
      for (const id of a.moves) {
        const m = BOSS_MOVES.find((x) => x.id === id);
        expect(m, `${a.id}: ${id}`).toBeDefined();
      }
    }
    for (const m of BOSS_MOVES) if (m.id !== "blinkOut") expect(m.startup, m.id).toBeGreaterThanOrEqual(10);
  });
});

describe("the sovereign's mind", () => {
  it("the same seed gives the same fight", () => {
    const run = (seed: number) => {
      const { arena, boss } = fight(seed);
      for (let f = 0; f < 1800; f++) arena.step(inp());
      return JSON.stringify([boss.pos, boss.hp, boss.state, boss.phase, arena.knight.hp, arena.hazards.length]);
    };
    expect(run(7)).toBe(run(7));
    expect(run(7)).not.toBe(run(8));
  });

  it("nothing she does can hurt before the telegraph of a melee move has run out", () => {
    for (const seed of [1, 2, 3]) {
      const { arena, boss } = fight(seed);
      for (let f = 0; f < 6000; f++) {
        // he stands in her way, being hit, so every melee swing has a target
        arena.knight.hp = arena.knight.hpMax;
        arena.knight.invuln = 0;
        arena.step(inp([], [0, 0]));
        for (const e of arena.events) {
          if (e.type === "hit" && e.attackerId === "sovereign" && (e.moveId === "sweep1" || e.moveId === "sweep2" || e.moveId === "slam" || e.moveId === "blinkStrike")) {
            const m = boss.move;
            expect(m, `a ${e.moveId} hit with no move running`).not.toBeNull();
            expect(m!.frame, `${e.moveId} hurt at frame ${m!.frame}`).toBeGreaterThan(m!.def.startup);
            expect(m!.frame).toBeLessThanOrEqual(m!.def.startup + m!.def.active);
          }
        }
      }
    }
  });

  it("never chooses the same attack twice running", () => {
    for (const seed of [1, 5, 9]) {
      const { arena, boss } = fight(seed);
      boss.hp = BOSS_HP * 0.3; // let her have everything
      boss.phase = 3;
      const picks: string[] = [];
      let was = "";
      for (let f = 0; f < 9000; f++) {
        arena.knight.hp = arena.knight.hpMax;
        arena.step(inp());
        if (boss.attackId !== was && boss.state === "attack") picks.push(boss.attackId);
        if (boss.state === "attack") was = boss.attackId;
        else was = "";
      }
      expect(picks.length).toBeGreaterThan(8);
      for (let i = 1; i < picks.length; i++) expect(picks[i], `seed ${seed}: ${picks.join(",")}`).not.toBe(picks[i - 1]);
    }
  });

  it("chooses by distance: close attacks only when he is close, throws only when he is not", () => {
    const { arena, boss } = fight(3);
    const seen: { id: string; dist: number }[] = [];
    let wasIdle = true;
    for (let f = 0; f < 9000; f++) {
      arena.knight.hp = arena.knight.hpMax;
      const dist = Math.hypot(boss.pos.x - arena.knight.pos.x, boss.pos.z - arena.knight.pos.z);
      arena.step(inp());
      if (wasIdle && boss.state === "attack") seen.push({ id: boss.attackId, dist });
      wasIdle = boss.state !== "attack";
      // he is moved about so she meets every distance
      arena.knight.pos.x = 5 * Math.sin(f / 300);
      arena.knight.pos.z = 5 * Math.cos(f / 410) - 1;
    }
    expect(seen.length).toBeGreaterThan(8);
    for (const s of seen) {
      const a = ATTACKS.find((x) => x.id === s.id)!;
      // the distance is read a step before she commits, so allow a little for her moving in that step
      expect(s.dist, `${s.id} at ${s.dist.toFixed(2)}`).toBeGreaterThanOrEqual(a.band[0] - 0.3);
      expect(s.dist, `${s.id} at ${s.dist.toFixed(2)}`).toBeLessThanOrEqual(a.band[1] + 0.3);
    }
  });

  it("phase 1 has no blink and no nova; phase 2 adds the blink; phase 3 adds the nova", () => {
    const attacksIn = (phase: number) => {
      const out = new Set<string>();
      for (const seed of [1, 2, 3, 4]) {
        const { arena, boss } = fight(seed);
        boss.phase = phase;
        for (let f = 0; f < 7000; f++) {
          arena.knight.hp = arena.knight.hpMax;
          arena.step(inp());
          if (boss.state === "attack") out.add(boss.attackId);
          arena.knight.pos.x = 4 * Math.sin(f / 250);
          arena.knight.pos.z = 3 * Math.cos(f / 330);
        }
      }
      return out;
    };
    const p1 = attacksIn(1);
    const p2 = attacksIn(2);
    const p3 = attacksIn(3);
    expect(p1.has("blink")).toBe(false);
    expect(p1.has("nova")).toBe(false);
    expect(p2.has("blink")).toBe(true);
    expect(p2.has("nova")).toBe(false);
    expect(p3.has("nova")).toBe(true);
  });

  it("is quicker to act in later phases", () => {
    const gap = (phase: number) => {
      const { arena, boss } = fight(1);
      boss.phase = phase;
      let attacks = 0;
      let was = false;
      for (let f = 0; f < 6000; f++) {
        arena.knight.hp = arena.knight.hpMax;
        arena.step(inp());
        if (boss.state === "attack" && !was) attacks++;
        was = boss.state === "attack";
      }
      return attacks;
    };
    expect(gap(3)).toBeGreaterThan(gap(1));
  });
});

describe("forcing an attack (for the tests and the lab)", () => {
  it("starts the named attack at once, runs its moves in order and then returns to waiting", () => {
    const { arena, boss } = fight(1);
    boss.think = 1e9;
    boss.force("combo");
    expect(boss.state).toBe("attack");
    expect(boss.move!.def.id).toBe("sweep1");
    const seen: string[] = [];
    for (let f = 0; f < 200; f++) {
      arena.knight.invuln = 100;
      arena.step(inp());
      if (boss.move && seen[seen.length - 1] !== boss.move.def.id) seen.push(boss.move.def.id);
      // the combo is over when she is waiting again (she would then choose for herself)
      if (boss.state === "idle") break;
    }
    expect(seen).toEqual(["sweep1", "sweep2"]);
    expect(boss.state).toBe("idle");
  });

  it("refuses an attack she does not have", () => {
    expect(() => fight(1).boss.force("fireball")).toThrow();
  });
});

describe("the sovereign's health and phases", () => {
  it("crossing a threshold starts the next phase, with a roar in which she cannot be hurt", () => {
    const { boss } = fight();
    expect(boss.receive(blow(BOSS_HP - PHASE_AT[0] + 1))).toBe(true);
    expect(boss.phase).toBe(2);
    expect(boss.state).toBe("phase");
    expect(boss.receive(blow(50))).toBe(false);
  });

  it("one enormous blow cannot carry her past a phase", () => {
    const { boss } = fight();
    boss.receive(blow(10_000));
    expect(boss.phase).toBe(2);
    expect(boss.hp).toBeGreaterThan(0);
    expect(boss.dead).toBe(false);
    // and the next
    boss.invuln = 0;
    boss.state = "idle";
    boss.receive(blow(10_000));
    expect(boss.phase).toBe(3);
    expect(boss.dead).toBe(false);
    boss.invuln = 0;
    boss.state = "idle";
    boss.receive(blow(10_000));
    expect(boss.dead).toBe(true);
    expect(boss.state).toBe("dead");
  });

  it("the roar ends and she fights on in the new phase", () => {
    const { arena, boss } = fight();
    boss.receive(blow(BOSS_HP - PHASE_AT[0] + 1));
    for (let f = 0; f < 200; f++) arena.step(inp());
    expect(boss.state).not.toBe("phase");
    expect(boss.phase).toBe(2);
  });

  it("heavy blows break her poise and stagger her, and she is easier to hurt while it lasts", () => {
    const { arena, boss } = fight();
    for (let i = 0; i < 6 && boss.state !== "stagger"; i++) boss.receive(blow(14, "heavy"));
    expect(boss.state).toBe("stagger");
    const hp = boss.hp;
    boss.receive(blow(10));
    expect(hp - boss.hp).toBeCloseTo(13, 5);
    for (let f = 0; f < 120; f++) arena.step(inp());
    expect(boss.state).not.toBe("stagger");
  });

  it("is hurt by the Knight's sword: a chain of light attacks lands on her and her health falls", () => {
    const { arena, boss } = fight();
    boss.pos.x = 0;
    boss.pos.z = 1.4;
    boss.think = 100000;
    const events: SimEvent[] = [];
    for (let f = 0; f < 150; f++) {
      arena.step(inp([8, 20, 42].includes(f) ? ["light"] : []));
      events.push(...arena.events);
    }
    expect(events.filter((e) => e.type === "hit" && e.victimId === "sovereign").length).toBeGreaterThanOrEqual(2);
    expect(boss.hp).toBeLessThan(BOSS_HP);
  });
});

describe("what she leaves in the arena", () => {
  /** A fight in which she stands quietly, so a hazard can be tested alone. */
  const calm = (seed = 1) => {
    const f = fight(seed);
    f.boss.think = 1e9;
    return f;
  };
  const step = (arena: CombatArena, n: number, input: () => InputFrame = () => inp()) => {
    const events: SimEvent[] = [];
    for (let f = 0; f < n; f++) {
      arena.step(input());
      events.push(...arena.events);
    }
    return events;
  };

  it("an orb flies at him, hurts him once, and is gone", () => {
    const { arena } = calm();
    arena.hazards.push(orb(0, 4, 0, -1, 8, 12));
    const events = step(arena, 120);
    expect(events.filter((e) => e.type === "hit" && e.moveId === "orb")).toHaveLength(1);
    expect(arena.knight.hp).toBe(arena.knight.hpMax - 12);
    expect(arena.hazards).toHaveLength(0);
  });

  it("an orb can be dashed through, because the dash cannot be hurt", () => {
    const a = calm().arena;
    // close enough that the two pass through each other inside the dash's nine invulnerable frames
    a.hazards.push(orb(0, 1.6, 0, -1, 8, 12));
    step(a, 14, () => inp(["dash"], [0, 1]));
    expect(a.knight.hp).toBe(a.knight.hpMax);
  });

  it("a spike is a warning first and harmless, then erupts and hurts, then is gone", () => {
    const { arena } = calm();
    const h = spike(0, 0, 30, 16);
    arena.hazards.push(h);
    expect(armed(h)).toBe(false);
    step(arena, 25);
    expect(arena.knight.hp).toBe(arena.knight.hpMax);
    step(arena, 10);
    expect(arena.knight.hp).toBe(arena.knight.hpMax - 16);
    step(arena, 40);
    expect(arena.hazards).toHaveLength(0);
  });

  it("a spike misses someone who has stepped away or is in the air", () => {
    const away = calm().arena;
    away.hazards.push(spike(0, 0, 30, 16));
    away.knight.pos.x = 2;
    step(away, 50);
    expect(away.knight.hp).toBe(away.knight.hpMax);
    const high = calm().arena;
    high.hazards.push(spike(0, 0, 36, 16));
    step(high, 24, (() => {
      let f = 0;
      return () => inp(f++ === 20 ? ["jump"] : [], [0, 0], ["jump"]);
    })());
    expect(high.knight.hp).toBe(high.knight.hpMax);
  });

  it("a nova runs out as a ring: it hurts someone it reaches on the ground and not someone who jumps it", () => {
    const hit = calm().arena;
    hit.knight.place(0, 3, 0);
    hit.hazards.push(nova(0, 0, 0, 7.5, 16));
    step(hit, 90);
    expect(hit.knight.hp).toBe(hit.knight.hpMax - 16);
    const clear = calm().arena;
    clear.knight.place(0, 3, 0);
    clear.hazards.push(nova(0, 0, 0, 7.5, 16));
    // the ring reaches him at about 0.4 s: he jumps a little before and is in the air as it passes
    step(clear, 90, (() => {
      let f = 0;
      return () => inp(f++ === 10 ? ["jump"] : [], [0, 0], ["jump"]);
    })());
    expect(clear.knight.hp).toBe(clear.knight.hpMax);
    expect(novaRadius(nova(0, 0, 0, 7.5, 16))).toBe(0);
  });

  it("a blink ends with her behind him", () => {
    const { arena, boss } = fight(2);
    arena.knight.place(0, 0, 0);
    boss.phase = 2;
    boss.state = "idle";
    boss.queue = ["blinkOut", "blinkStrike"];
    boss.lastAttack = "blink";
    boss.attackId = "blink";
    // start the blink the way she does
    (boss as unknown as { nextMove(): void }).nextMove();
    for (let f = 0; f < 40; f++) {
      arena.knight.invuln = 100;
      arena.step(inp());
    }
    const behind = { x: arena.knight.pos.x - boss.pos.x, z: arena.knight.pos.z - boss.pos.z };
    const facing = { x: Math.sin(arena.knight.yaw), z: Math.cos(arena.knight.yaw) };
    // she is on the far side of him from where he faces (the vector from her to him runs the way he faces)
    expect(behind.x * facing.x + behind.z * facing.z).toBeGreaterThan(0);
    expect(Math.hypot(behind.x, behind.z)).toBeLessThan(3.2);
  });

  it("she cannot be hurt while she has vanished", () => {
    const { arena, boss } = fight(2);
    boss.queue = ["blinkOut", "blinkStrike"];
    (boss as unknown as { nextMove(): void }).nextMove();
    for (let f = 0; f < 15; f++) arena.step(inp());
    expect(boss.alpha).toBeLessThan(0.6);
    expect(boss.receive(blow(20))).toBe(false);
  });
});

describe("a whole fight", () => {
  it("a scripted player fights her for five minutes without a NaN, a breakout from the arena or health going up", () => {
    for (const seed of [1, 2]) {
      const { arena, boss } = fight(seed);
      let lastHp = boss.hp;
      let lastDead = false;
      for (let f = 0; f < 18_000; f++) {
        const k = arena.knight;
        if (k.dead) break;
        const dx = boss.pos.x - k.pos.x;
        const dz = boss.pos.z - k.pos.z;
        const dist = Math.hypot(dx, dz);
        const telegraph = boss.state === "attack" && boss.move!.frame <= boss.move!.def.startup;
        const press: Button[] = [];
        let move: [number, number] = [0, 0];
        if (telegraph && dist < 4 && f % 40 === 0) press.push("dash");
        else if (dist > 1.9) move = [dx / dist, dz / dist];
        else if (f % 17 === 0) press.push("light");
        arena.step(inp(press, move));
        expect(Number.isFinite(k.pos.x + k.pos.z + k.vel.x + boss.pos.x + boss.pos.z + boss.hp), `frame ${f}`).toBe(true);
        expect(Math.hypot(boss.pos.x, boss.pos.z)).toBeLessThanOrEqual(23.01);
        expect(boss.hp).toBeLessThanOrEqual(lastHp + 1e-9);
        lastHp = boss.hp;
        if (boss.dead && !lastDead) lastDead = true;
      }
      expect(boss.hp).toBeLessThan(BOSS_HP);
    }
  });
});
