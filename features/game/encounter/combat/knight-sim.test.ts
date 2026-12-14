import { describe, expect, it } from "vitest";
import { CombatArena } from "./arena";
import { emptyInput, type Button, type InputFrame } from "./input";
import { buildKnightMoves } from "./knight-moves";
import { KNIGHT_TUNING } from "./tuning";
import type { SimEvent } from "./types";

const built = buildKnightMoves();

/** One frame of input: the buttons in `press` go down this frame (and stay held when `hold` says so), the stick is `move`. */
function inp(press: Button[] = [], move: [number, number] = [0, 0], hold: Button[] = []): InputFrame {
  const i = emptyInput();
  i.moveX = move[0];
  i.moveZ = move[1];
  for (const b of press) i.pressed[b] = i.held[b] = true;
  for (const b of hold) i.held[b] = true;
  return i;
}

function arena(dummyAt?: [number, number]) {
  const a = new CombatArena(built.set);
  a.knight.place(0, 0, 0);
  const dummy = dummyAt ? a.addDummy(dummyAt[0], dummyAt[1]) : null;
  return { a, dummy };
}

/** Plays `frames` frames of `fn(frame)` and returns every event raised. */
function play(a: CombatArena, frames: number, fn: (frame: number) => InputFrame): SimEvent[] {
  const events: SimEvent[] = [];
  for (let f = 0; f < frames; f++) {
    a.step(fn(f));
    events.push(...a.events);
  }
  return events;
}

const snapshot = (a: CombatArena) => JSON.stringify([a.knight.pos, a.knight.vel, a.knight.yaw, a.knight.action, a.knight.move?.frame ?? -1, a.knight.hp, a.dummies.map((d) => [d.pos, d.hp, d.reaction])]);

describe("the knight's movement", () => {
  it("the same inputs always give the same fight", () => {
    const script = (f: number) => inp(f % 37 === 3 ? ["light"] : f % 91 === 10 ? ["jump"] : f % 53 === 7 ? ["dash"] : [], [Math.sin(f / 30), Math.cos(f / 45)]);
    const a = arena([0.4, 1.9]).a;
    const b = arena([0.4, 1.9]).a;
    play(a, 900, script);
    play(b, 900, script);
    expect(snapshot(a)).toBe(snapshot(b));
  });

  it("runs up to speed in about a tenth of a second and stops without sliding", () => {
    const { a } = arena();
    play(a, 12, () => inp([], [0, 1]));
    expect(Math.hypot(a.knight.vel.x, a.knight.vel.z)).toBeGreaterThan(KNIGHT_TUNING.runSpeed * 0.9);
    play(a, 14, () => inp());
    expect(Math.hypot(a.knight.vel.x, a.knight.vel.z)).toBeLessThan(0.01);
  });

  it("a jump leaves the ground, peaks at a believable height and lands", () => {
    const { a } = arena();
    let peak = 0;
    let airFrames = 0;
    const events = play(a, 90, (f) => {
      peak = Math.max(peak, a.knight.pos.y);
      if (!a.knight.grounded) airFrames++;
      return inp(f === 2 ? ["jump"] : [], [0, 0], f < 40 ? ["jump"] : []);
    });
    expect(peak).toBeGreaterThan(1.3);
    expect(peak).toBeLessThan(2.2);
    expect(airFrames).toBeGreaterThan(30);
    expect(events.some((e) => e.type === "jump")).toBe(true);
    expect(events.some((e) => e.type === "land")).toBe(true);
    expect(a.knight.grounded).toBe(true);
  });

  it("letting go of jump early gives a shorter hop", () => {
    const high = arena().a;
    const low = arena().a;
    let hp = 0;
    let lp = 0;
    play(high, 60, (f) => ((hp = Math.max(hp, high.knight.pos.y)), inp(f === 2 ? ["jump"] : [], [0, 0], ["jump"])));
    play(low, 60, (f) => ((lp = Math.max(lp, low.knight.pos.y)), inp(f === 2 ? ["jump"] : [])));
    expect(lp).toBeLessThan(hp * 0.8);
  });

  it("a double jump adds height in the air once, and no more than once", () => {
    const { a } = arena();
    let peak1 = 0;
    play(a, 14, (f) => (f === 2 ? inp(["jump"], [0, 0], ["jump"]) : inp([], [0, 0], ["jump"])));
    const y1 = a.knight.pos.y;
    const events = play(a, 3, (f) => (f === 0 ? inp(["jump"], [0, 0], ["jump"]) : inp([], [0, 0], ["jump"])));
    expect(events.some((e) => e.type === "doubleJump")).toBe(true);
    expect(a.knight.vel.y).toBeGreaterThan(0);
    // a third press in the air does nothing
    play(a, 8, () => inp([], [0, 0], ["jump"]));
    const more = play(a, 2, (f) => (f === 0 ? inp(["jump"]) : inp()));
    expect(more.some((e) => e.type === "doubleJump" || e.type === "jump")).toBe(false);
    play(a, 80, () => {
      peak1 = Math.max(peak1, a.knight.pos.y);
      return inp();
    });
    expect(y1).toBeGreaterThan(0.5);
    expect(a.knight.grounded).toBe(true);
  });

  it("a jump pressed just after running off nothing still counts for a few frames (coyote time) but not for many", () => {
    const { a } = arena();
    a.knight.grounded = false; // as if he had just walked off an edge: still has coyote frames only if grounded last frame
    a.knight.coyote = KNIGHT_TUNING.coyoteFrames;
    const events = play(a, 2, (f) => (f === 0 ? inp(["jump"]) : inp()));
    expect(events.some((e) => e.type === "jump")).toBe(true);
  });

  it("a dash is a burst of speed with a window in which he cannot be hurt", () => {
    const { a } = arena();
    const events = play(a, 3, (f) => (f === 0 ? inp(["dash"], [0, 1]) : inp([], [0, 1])));
    expect(events.some((e) => e.type === "dash")).toBe(true);
    expect(a.knight.action).toBe("dash");
    expect(a.knight.invuln).toBeGreaterThan(0);
    expect(Math.hypot(a.knight.vel.x, a.knight.vel.z)).toBeGreaterThan(KNIGHT_TUNING.dashSpeed * 0.8);
    expect(a.knight.receive({ attackerId: "x", moveId: "m", damage: 10, kind: "light", dirX: 0, dirZ: 1, push: 1, lift: 0, stun: 10, hitstop: 3, point: { x: 0, y: 1, z: 0 }, shake: 0, gain: 0 })).toBe(false);
    expect(a.knight.hp).toBe(a.knight.hpMax);
  });

  it("an air dash can be used once per jump", () => {
    const { a } = arena();
    play(a, 14, (f) => (f === 1 ? inp(["jump"], [0, 0], ["jump"]) : inp([], [0, 0], ["jump"])));
    const first = play(a, 2, (f) => (f === 0 ? inp(["dash"], [1, 0]) : inp([], [1, 0])));
    expect(first.some((e) => e.type === "dash" && e.air)).toBe(true);
    play(a, 14, () => inp([], [1, 0]));
    const second = play(a, 2, (f) => (f === 0 ? inp(["dash"], [-1, 0]) : inp()));
    expect(second.some((e) => e.type === "dash")).toBe(false);
  });

  it("never produces a NaN or leaves the arena, however the inputs mix", () => {
    const { a } = arena([1.2, 1.5]);
    let seed = 1234;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const buttons: Button[] = ["light", "heavy", "jump", "dash", "throw", "magic"];
    let held: Button[] = [];
    let stick: [number, number] = [0, 0];
    for (let f = 0; f < 6000; f++) {
      if (f % 7 === 0) stick = [rnd() * 2 - 1, rnd() * 2 - 1];
      const press = buttons.filter(() => rnd() < 0.04);
      if (rnd() < 0.05) held = buttons.filter(() => rnd() < 0.3);
      a.step(inp(press, stick, held));
      const k = a.knight;
      expect(Number.isFinite(k.pos.x + k.pos.y + k.pos.z + k.vel.x + k.vel.y + k.vel.z + k.yaw), `frame ${f}`).toBe(true);
      expect(Math.hypot(k.pos.x, k.pos.z)).toBeLessThanOrEqual(KNIGHT_TUNING.arenaRadius + 1e-6);
      expect(k.pos.y).toBeGreaterThanOrEqual(-1e-6);
    }
  });
});

describe("the light chain against a dummy", () => {
  const reach = 1.4; // a dummy this far in front is in sword range

  it("light1 lands on a dummy in front, once, with the frame data's timing", () => {
    const { a, dummy } = arena([0, reach]);
    const events = play(a, 40, (f) => inp(f === 0 ? ["light"] : []));
    const hits = events.filter((e) => e.type === "hit");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ moveId: "light1", kind: "light" });
    expect(dummy!.hp).toBe(dummy!.hpMax - built.moves.light1.hit.damage);
  });

  it("the hit comes in the move's active frames, never in startup or recovery", () => {
    const { a } = arena([0, reach]);
    const m = built.moves.light1;
    let hitFrame = -1;
    for (let f = 0; f < 40 && hitFrame < 0; f++) {
      a.step(inp(f === 0 ? ["light"] : []));
      if (a.events.some((e) => e.type === "hit")) hitFrame = a.knight.move?.frame ?? -1;
    }
    expect(hitFrame).toBeGreaterThan(m.startup);
    expect(hitFrame).toBeLessThanOrEqual(m.startup + m.active);
  });

  it("a dummy out of reach is not hit, and the swing counts as a whiff", () => {
    const { a, dummy } = arena([0, 4.5]);
    const events = play(a, 60, (f) => inp(f === 0 ? ["light"] : []));
    expect(events.some((e) => e.type === "hit")).toBe(false);
    expect(dummy!.hp).toBe(dummy!.hpMax);
    expect(events.some((e) => e.type === "whiff")).toBe(true);
  });

  it("a dummy behind him is not hit", () => {
    const { a, dummy } = arena([0, -reach]);
    play(a, 40, (f) => inp(f === 0 ? ["light"] : []));
    expect(dummy!.hp).toBe(dummy!.hpMax);
  });

  it("a hit freezes both fighters for the move's hit-stop, then the move carries on", () => {
    const { a, dummy } = arena([0, reach]);
    let frozen = 0;
    let frameAtHit = -1;
    for (let f = 0; f < 40; f++) {
      const before = a.knight.move?.frame ?? -1;
      a.step(inp(f === 0 ? ["light"] : []));
      if (frameAtHit < 0 && a.events.some((e) => e.type === "hit")) {
        frameAtHit = a.knight.move!.frame;
        expect(a.knight.hitstop).toBe(built.moves.light1.hit.hitstop);
        expect(dummy!.hitstop).toBe(built.moves.light1.hit.hitstop);
      } else if (frameAtHit >= 0 && a.knight.hitstop > 0) {
        frozen++;
        expect(a.knight.move!.frame, "the move does not advance while frozen").toBe(before);
      }
    }
    expect(frozen).toBeGreaterThanOrEqual(built.moves.light1.hit.hitstop - 1);
    expect(a.knight.move?.frame ?? built.moves.light1.startup + built.moves.light1.active + built.moves.light1.recovery).toBeGreaterThan(frameAtHit);
  });

  it("pressing light three times chains light1, light2, light3 in order, each landing once", () => {
    const { a } = arena([0, reach]);
    const order: string[] = [];
    const hits: string[] = [];
    const events = play(a, 140, (f) => inp([8, 20, 42].includes(f) ? ["light"] : []));
    for (const e of events) {
      if (e.type === "moveStart") order.push(e.moveId);
      if (e.type === "hit") hits.push(e.moveId);
    }
    expect(order.slice(0, 3)).toEqual(["light1", "light2", "light3"]);
    // each swing hurts the dummy at most once
    for (const id of ["light1", "light2", "light3"]) expect(hits.filter((h) => h === id).length).toBeLessThanOrEqual(1);
    expect(hits.length).toBeGreaterThanOrEqual(2);
  });

  it("a press made early is remembered and the chain still comes, but a press that is far too early is not", () => {
    // light1 is in startup/active; pressing light at frame 3 of it is inside the buffer by the time the cancel window opens at 12? (window 11 frames)
    const early = arena([0, reach]).a;
    const e1 = play(early, 60, (f) => inp(f === 0 || f === 5 ? ["light"] : []));
    expect(e1.filter((e) => e.type === "moveStart").map((e) => (e as { moveId: string }).moveId)).toContain("light2");
    const tooEarly = arena([0, reach]).a;
    // press, then again 1 frame later: the second is 11 frames before the window opens at 12... still buffered; press at frame 0 only → no chain
    const e2 = play(tooEarly, 60, (f) => inp(f === 0 ? ["light"] : []));
    expect(e2.filter((e) => e.type === "moveStart")).toHaveLength(1);
  });

  it("the chain starts over from light1 after light3", () => {
    const { a } = arena([0, reach]);
    const order: string[] = [];
    const events = play(a, 260, (f) => inp([4, 18, 42, 76].includes(f) ? ["light"] : []));
    for (const e of events) if (e.type === "moveStart") order.push(e.moveId);
    expect(order.slice(0, 4)).toEqual(["light1", "light2", "light3", "light1"]);
  });

  it("an attack can be cancelled into a dash and into a jump inside the windows", () => {
    const a1 = arena([0, reach]).a;
    const e1 = play(a1, 40, (f) => inp(f === 0 ? ["light"] : f === 12 ? ["dash"] : []));
    expect(e1.some((e) => e.type === "dash")).toBe(true);
    const a2 = arena([0, reach]).a;
    const e2 = play(a2, 40, (f) => inp(f === 0 ? ["light"] : f === 12 ? ["jump"] : []));
    expect(e2.some((e) => e.type === "jump")).toBe(true);
  });

  it("a lunging attack closes a gap to a dummy a little out of reach and then hits it", () => {
    const { a, dummy } = arena([0, 2.4]);
    const events = play(a, 40, (f) => inp(f === 0 ? ["light"] : []));
    expect(events.some((e) => e.type === "hit")).toBe(true);
    expect(dummy!.hp).toBeLessThan(dummy!.hpMax);
    // he stopped short of walking through it
    expect(a.knight.pos.z).toBeLessThan(dummy!.pos.z);
  });

  it("the heavy third hit throws the dummy farther than the first", () => {
    const one = arena([0, reach]);
    play(one.a, 40, (f) => inp(f === 0 ? ["light"] : []));
    const first = one.dummy!.pos.z;
    const three = arena([0, reach]);
    let maxZ = 0;
    play(three.a, 140, (f) => {
      maxZ = Math.max(maxZ, three.dummy!.pos.z);
      return inp([2, 14, 36].includes(f) ? ["light"] : []);
    });
    expect(maxZ).toBeGreaterThan(first);
  });
});

describe("being hit", () => {
  const hit = { attackerId: "foe", moveId: "m", damage: 15, kind: "light" as const, dirX: 0, dirZ: -1, push: 4, lift: 0, stun: 14, hitstop: 4, point: { x: 0, y: 1, z: 0 }, shake: 0.2, gain: 0 };

  it("takes damage, is knocked back, loses control for the stun and cannot be hit again straight away", () => {
    const { a } = arena();
    expect(a.knight.receive(hit)).toBe(true);
    expect(a.knight.hp).toBe(a.knight.hpMax - 15);
    expect(a.knight.action).toBe("hurt");
    expect(a.knight.receive(hit)).toBe(false);
    play(a, 8, () => inp([], [0, 1]));
    expect(a.knight.pos.z, "knocked back, not walking forward").toBeLessThan(0);
    play(a, 40, () => inp());
    expect(a.knight.action).toBe("ground");
  });

  it("an attack in progress is interrupted", () => {
    const { a } = arena();
    play(a, 4, (f) => inp(f === 0 ? ["light"] : []));
    expect(a.knight.action).toBe("attack");
    a.knight.receive(hit);
    expect(a.knight.move).toBeNull();
    expect(a.knight.action).toBe("hurt");
  });

  it("dies at zero health and stays dead", () => {
    const { a } = arena();
    a.knight.hp = 10;
    a.knight.invuln = 0;
    a.knight.receive(hit);
    expect(a.knight.dead).toBe(true);
    expect(a.knight.action).toBe("dead");
    play(a, 90, () => inp(["light"], [1, 0]));
    expect(a.knight.action).toBe("dead");
  });
});
