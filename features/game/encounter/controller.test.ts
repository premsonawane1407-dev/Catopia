import { describe, expect, it } from "vitest";
import { EncounterController, FIXED_DT, type ControllerEvent } from "./controller";
import { ENCOUNTER_STATES, FIRST_STATE, LAST_STATE, NEXT_STATE, isKnightForm, isVoid, playerHasControl, stateIndex, type EncounterState } from "./states";
import { Timeline, ease } from "./timeline";

describe("the encounter's states", () => {
  it("are the sixteen of the brief, in order, and each leads to exactly the next", () => {
    expect(ENCOUNTER_STATES).toHaveLength(16);
    expect(new Set(ENCOUNTER_STATES).size).toBe(16);
    for (let i = 0; i < ENCOUNTER_STATES.length - 1; i++) expect(NEXT_STATE[ENCOUNTER_STATES[i]]).toBe(ENCOUNTER_STATES[i + 1]);
    expect(NEXT_STATE[LAST_STATE]).toBe(FIRST_STATE);
  });

  it("walking NEXT_STATE from the first state visits every state once and comes back", () => {
    const seen: EncounterState[] = [];
    let s: EncounterState = FIRST_STATE;
    do {
      seen.push(s);
      s = NEXT_STATE[s];
    } while (s !== FIRST_STATE);
    expect(seen).toEqual([...ENCOUNTER_STATES]);
  });

  it("says when the player has control, is a knight, and is in the void", () => {
    expect(ENCOUNTER_STATES.filter(playerHasControl)).toEqual(["EXPLORATION", "BOSS_COMBAT"]);
    expect(stateIndex("PLAYER_REVIVAL")).toBeLessThan(stateIndex("CHARACTER_TRANSFORMATION"));
    expect(isKnightForm("PLAYER_REVIVAL")).toBe(false);
    expect(isKnightForm("CHARACTER_TRANSFORMATION")).toBe(true);
    expect(isKnightForm("THRONE_INTERACTION_AFTER_VICTORY")).toBe(true);
    expect(isKnightForm("EXPLORATION")).toBe(false);
    expect(isVoid("WORLD_COLLAPSE")).toBe(false);
    expect(isVoid("VOID_REVEAL")).toBe(true);
    expect(isVoid("BOSS_COMBAT")).toBe(true);
    expect(isVoid("VOID_COLLAPSE")).toBe(true);
    expect(isVoid("CASTLE_RETURN")).toBe(false);
  });
});

/** Feeds the controller `seconds` of ordinary 60 fps frames. */
function run(c: EncounterController, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) c.update(1 / 60);
}

function playThrough(c: EncounterController): void {
  expect(c.begin()).toBe(true);
  for (let i = 1; i < ENCOUNTER_STATES.length; i++) expect(c.advanceFrom(ENCOUNTER_STATES[i])).toBe(true);
}

describe("the encounter controller", () => {
  it("starts exploring, and begins only once", () => {
    const c = new EncounterController();
    expect(c.state).toBe("EXPLORATION");
    expect(c.begin()).toBe(true);
    expect(c.state).toBe("THRONE_INTERACTION");
    expect(c.begin()).toBe(false);
    expect(c.state).toBe("THRONE_INTERACTION");
    expect(c.blocked).toBe(1);
  });

  it("enters every state exactly once, in order, and ends where it began", () => {
    const c = new EncounterController();
    const entered: EncounterState[] = [];
    const exited: EncounterState[] = [];
    c.subscribe((e) => {
      if (e.type === "enter") entered.push(e.state);
      if (e.type === "exit") exited.push(e.state);
    });
    playThrough(c);
    expect(entered).toEqual(ENCOUNTER_STATES.slice(1));
    expect(exited).toEqual([...ENCOUNTER_STATES]);
    expect(c.finished).toBe(true);
    expect(c.state).toBe("EXPLORATION");
    expect(c.history.map((h) => h.to)).toEqual([...ENCOUNTER_STATES.slice(1), "EXPLORATION"]);
  });

  it("ignores a trigger that comes from the wrong state, so nothing is skipped", () => {
    const c = new EncounterController();
    c.begin();
    expect(c.advanceFrom("BOSS_COMBAT")).toBe(false);
    expect(c.advanceFrom("EXPLORATION")).toBe(false);
    expect(c.state).toBe("THRONE_INTERACTION");
  });

  it("does not trigger twice when a key is mashed: one advance, the rest are refused", () => {
    const c = new EncounterController();
    c.begin();
    let ok = 0;
    for (let i = 0; i < 200; i++) if (c.advanceFrom("THRONE_INTERACTION")) ok++;
    expect(ok).toBe(1);
    expect(c.state).toBe("AWAKENING");
    expect(c.blocked).toBe(199);
  });

  it("runs each state's handlers once, and tick every fixed step until it ends", () => {
    const c = new EncounterController();
    const log: string[] = [];
    let ticks = 0;
    c.on("AWAKENING", {
      enter: (from) => log.push(`enter from ${from}`),
      tick: () => ticks++,
      exit: (to) => log.push(`exit to ${to}`),
    });
    c.begin();
    c.advanceFrom("THRONE_INTERACTION");
    run(c, 0.5);
    c.advanceFrom("AWAKENING");
    c.advanceFrom("AWAKENING");
    expect(log).toEqual(["enter from THRONE_INTERACTION", "exit to BOSS_TRANSFORMATION"]);
    expect(ticks).toBe(30);
  });

  it("stops a state's remaining handlers once one of them has ended the state", () => {
    const c = new EncounterController();
    const later: number[] = [];
    c.on("AWAKENING", { tick: () => void c.advanceFrom("AWAKENING") });
    c.on("AWAKENING", { tick: () => later.push(1) });
    c.begin();
    c.advanceFrom("THRONE_INTERACTION");
    c.update(0.1);
    expect(later).toHaveLength(0);
    expect(c.state).toBe("BOSS_TRANSFORMATION");
  });

  it("an enter handler may end its own state at once without breaking the order", () => {
    const c = new EncounterController();
    const entered: EncounterState[] = [];
    c.subscribe((e) => e.type === "enter" && entered.push(e.state));
    c.on("THRONE_INTERACTION", { enter: () => void c.advanceFrom("THRONE_INTERACTION") });
    c.begin();
    expect(entered).toEqual(["THRONE_INTERACTION", "AWAKENING"]);
    expect(c.state).toBe("AWAKENING");
  });

  it("steps in fixed 1/60 s pieces whatever the frame length", () => {
    const slow = new EncounterController();
    const fast = new EncounterController();
    for (const c of [slow, fast]) {
      c.begin();
      c.advanceFrom("THRONE_INTERACTION");
    }
    slow.update(0.2);
    for (let i = 0; i < 24; i++) fast.update(1 / 120);
    expect(slow.stateTime).toBeCloseTo(0.2, 1);
    expect(Math.abs(slow.stateTime - fast.stateTime)).toBeLessThan(FIXED_DT * 1.5);
    expect(slow.stateTime / FIXED_DT).toBeCloseTo(Math.round(slow.stateTime / FIXED_DT), 6);
  });

  it("does not replay a very long frame in a burst", () => {
    const c = new EncounterController();
    let ticks = 0;
    c.on("AWAKENING", { tick: () => ticks++ });
    c.begin();
    c.advanceFrom("THRONE_INTERACTION");
    c.update(60);
    expect(ticks).toBeLessThanOrEqual(15);
  });

  it("does not move while paused, and runs faster or slower with a time scale", () => {
    const c = new EncounterController();
    c.begin();
    c.paused = true;
    c.update(1);
    expect(c.stateTime).toBe(0);
    c.paused = false;
    c.timeScale = 0.5;
    c.update(0.2);
    expect(c.stateTime).toBeCloseTo(0.1, 1);
  });

  it("counts a lost boss fight as a retry inside BOSS_COMBAT, never as a second entry", () => {
    const c = new EncounterController();
    const events: ControllerEvent[] = [];
    c.subscribe((e) => events.push(e));
    expect(c.retryCombat()).toBe(0);
    c.jumpTo("BOSS_COMBAT");
    expect(c.retryCombat()).toBe(1);
    expect(c.retryCombat()).toBe(2);
    expect(events.filter((e) => e.type === "enter" && e.state === "BOSS_COMBAT")).toHaveLength(1);
    expect(events.filter((e) => e.type === "retry")).toHaveLength(2);
    expect(c.state).toBe("BOSS_COMBAT");
  });

  it("a dev jump marks the run as jumped and counts the earlier states as passed", () => {
    const c = new EncounterController();
    expect(c.jumpTo("VOID_REVEAL")).toBe(true);
    expect(c.jumped).toBe(true);
    expect(c.state).toBe("VOID_REVEAL");
    expect(c.history[0].kind).toBe("jump");
    expect(c.advanceFrom("AWAKENING")).toBe(false);
    expect(c.advanceFrom("VOID_REVEAL")).toBe(true);
    expect(c.state).toBe("BOSS_COMBAT");
  });

  it("is played once: after the act ends it will not begin again until it is reset", () => {
    const c = new EncounterController();
    playThrough(c);
    expect(c.begin()).toBe(false);
    expect(c.advanceFrom("AWAKENING")).toBe(false);
    c.reset();
    expect(c.finished).toBe(false);
    expect(c.begin()).toBe(true);
  });

  it("says so once when the act finishes", () => {
    const c = new EncounterController();
    let finishes = 0;
    c.subscribe((e) => e.type === "finish" && finishes++);
    playThrough(c);
    c.advanceFrom(LAST_STATE);
    expect(finishes).toBe(1);
  });

  it("can hand its whole story to a snapshot for the test hooks", () => {
    const c = new EncounterController();
    c.begin();
    const s = c.snapshot();
    expect(s.state).toBe("THRONE_INTERACTION");
    expect(s.entered).toEqual(["EXPLORATION", "THRONE_INTERACTION"]);
    expect(s.started).toBe(true);
  });

  it("drives a timeline from its state so the cinematic and the state change together", () => {
    const c = new EncounterController();
    const t = new Timeline();
    let cue = 0;
    t.at(0.25, () => cue++).span(0, 0.5, () => {}).at(0.5, () => void c.advanceFrom("AWAKENING"));
    c.on("AWAKENING", { tick: (dt) => t.update(dt) });
    c.begin();
    c.advanceFrom("THRONE_INTERACTION");
    run(c, 1);
    expect(cue).toBe(1);
    expect(c.state).toBe("BOSS_TRANSFORMATION");
  });
});

describe("the timeline", () => {
  it("fires moments in time order, once, even when a long step passes several", () => {
    const t = new Timeline();
    const log: string[] = [];
    t.at(0.3, () => log.push("c")).at(0.1, () => log.push("a")).at(0.2, () => log.push("b"));
    t.update(1);
    t.update(1);
    expect(log).toEqual(["a", "b", "c"]);
  });

  it("brings a span to exactly 1, never stopping short, and does not call it after", () => {
    const t = new Timeline();
    const seen: number[] = [];
    t.span(0, 1, (p) => seen.push(p));
    for (let i = 0; i < 7; i++) t.update(0.17);
    expect(seen[seen.length - 1]).toBe(1);
    expect(seen.filter((p) => p === 1)).toHaveLength(1);
    const n = seen.length;
    t.update(1);
    expect(seen).toHaveLength(n);
  });

  it("does not touch a span before it begins", () => {
    const t = new Timeline();
    const seen: number[] = [];
    t.span(1, 2, (p) => seen.push(p));
    t.update(0.5);
    expect(seen).toHaveLength(0);
    t.update(1);
    expect(seen.length).toBeGreaterThan(0);
  });

  it("applies the easing", () => {
    const t = new Timeline();
    let v = -1;
    t.span(0, 1, (p) => (v = p), ease.in);
    t.update(0.5);
    expect(v).toBeCloseTo(0.25, 5);
  });

  it("stands still while paused and plays again after a reset", () => {
    const t = new Timeline();
    let n = 0;
    t.at(0.1, () => n++);
    t.paused = true;
    t.update(1);
    expect(n).toBe(0);
    t.paused = false;
    t.update(1);
    expect(n).toBe(1);
    expect(t.done).toBe(true);
    t.reset();
    expect(t.done).toBe(false);
    t.update(1);
    expect(n).toBe(2);
  });

  it("knows how long it lasts", () => {
    const t = new Timeline();
    t.at(0.5, () => {}).span(0.2, 3.5, () => {});
    expect(t.duration).toBe(3.5);
  });
});
