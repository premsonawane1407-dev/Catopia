import { describe, expect, it } from "vitest";
import { EncounterController } from "../controller";
import { createEncounterLive } from "../live";
import { ENCOUNTER_STATES, type EncounterState } from "../states";
import { DialogueRunner, SCRIPT, TYPE_SPEED } from "./dialogue";
import { StoryDirector } from "./director";
import { HALL } from "./layout";
import { shotEnds, shotFor, COMBAT_SHOT } from "./shots";
import { createStoryState } from "./state";

function make() {
  const controller = new EncounterController();
  const live = createEncounterLive();
  const story = createStoryState();
  const director = new StoryDirector(controller, live, story);
  return { controller, live, story, director };
}

/** Plays the act in 1/60 s frames. `until` stops it; `onState` can act (press a key) the first time a state is seen. */
function play(d: ReturnType<typeof make>, opts: { until?: (s: EncounterState) => boolean; max?: number; each?: (s: EncounterState, t: number) => void } = {}) {
  const seen: EncounterState[] = [];
  const max = opts.max ?? 60 * 400;
  for (let f = 0; f < max; f++) {
    const s = d.controller.state;
    if (seen[seen.length - 1] !== s) seen.push(s);
    if (opts.until?.(s)) break;
    opts.each?.(s, d.controller.stateTime);
    d.director.update(1 / 60);
    if (d.controller.finished) break;
  }
  return seen;
}

/** A player who does the sensible thing in each state. */
function sensible(d: ReturnType<typeof make>) {
  let lastPress = -1;
  return (s: EncounterState, t: number) => {
    if (s === "EXPLORATION") {
      d.director.nearThrone = true;
      d.director.update(0);
      d.director.interact();
    } else if (s === "DIALOGUE" && t - lastPress > 0.4) {
      lastPress = t;
      d.director.interact();
    } else if (s === "BOSS_COMBAT" && t > 2) d.director.bossDefeated();
    else if (s === "THRONE_INTERACTION_AFTER_VICTORY" && t > 1 && (d.director.sitting === "stand" || d.director.sitting === "seated") && t - lastPress > 0.4) {
      lastPress = t;
      d.director.interact();
    }
  };
}

describe("the act, played through", () => {
  it("visits every state once, in order, and ends", () => {
    const d = make();
    const seen = play(d, { each: sensible(d) });
    expect(seen).toEqual([...ENCOUNTER_STATES]);
    expect(d.controller.finished).toBe(true);
    // nothing was ever refused while a person played sensibly, except the extra presses during the cinematics
    expect(d.controller.history.map((h) => h.to).slice(0, -1)).toEqual(ENCOUNTER_STATES.slice(1));
  });

  it("the cinematic part (everything but the fight and the people's presses) is a sensible length", () => {
    const d = make();
    play(d, { each: sensible(d) });
    // the fight is skipped in this run (it ends after two seconds), and the player is quick
    expect(d.controller.runTime).toBeGreaterThan(70);
    expect(d.controller.runTime).toBeLessThan(150);
  });

  it("the throne cannot be used from far away, or twice", () => {
    const d = make();
    d.director.nearThrone = false;
    d.director.interact();
    expect(d.controller.started).toBe(false);
    d.director.nearThrone = true;
    d.director.interact();
    expect(d.controller.state).toBe("THRONE_INTERACTION");
    d.director.interact();
    d.director.interact();
    expect(d.controller.history).toHaveLength(1);
  });

  it("mashing the use key through the cinematics skips nothing", () => {
    const d = make();
    d.director.nearThrone = true;
    d.director.interact();
    const seen = play(d, {
      until: (s) => s === "DIALOGUE",
      each: () => {
        d.director.interact();
        d.director.interact();
      },
    });
    expect(seen).toEqual(ENCOUNTER_STATES.slice(1, ENCOUNTER_STATES.indexOf("DIALOGUE") + 1));
    // and each cinematic still took its full time
    const times = d.controller.history.map((h) => h.at);
    expect(times[times.length - 1]).toBeGreaterThan(40);
  });

  it("the dialogue does not end until the player presses through every line", () => {
    const d = make();
    d.director.nearThrone = true;
    d.director.interact();
    play(d, { until: (s) => s === "DIALOGUE" });
    expect(d.story.ui.dialogue?.index).toBe(0);
    // time alone does nothing
    for (let i = 0; i < 60 * 60; i++) d.director.update(1 / 60);
    expect(d.controller.state).toBe("DIALOGUE");
    expect(d.story.ui.dialogue?.complete).toBe(true);
    // each line takes two presses once it is typing (the first finishes it, the second moves on); one that is already complete takes one
    let presses = 0;
    while (d.controller.state === "DIALOGUE" && presses < SCRIPT.length * 2 + 2) {
      d.director.interact();
      presses++;
    }
    expect(presses).toBeLessThanOrEqual(SCRIPT.length * 2);
    expect(presses).toBeGreaterThanOrEqual(SCRIPT.length);
    expect(d.controller.state).toBe("WORLD_COLLAPSE");
    expect(d.story.ui.dialogue).toBeNull();
  });

  it("the fight can be lost and tried again without entering the state twice, and ends only when the Sovereign falls", () => {
    const d = make();
    d.director.nearThrone = true;
    d.director.interact();
    play(d, { until: (s) => s === "BOSS_COMBAT", each: (s) => s === "DIALOGUE" && d.director.interact() });
    expect(d.live.inputLocked).toBe(false);
    expect(d.live.hud.visible).toBe(true);
    d.director.playerDefeated();
    d.director.playerDefeated();
    expect(d.story.retries).toBe(2);
    expect(d.controller.state).toBe("BOSS_COMBAT");
    for (let i = 0; i < 60 * 30; i++) d.director.update(1 / 60);
    expect(d.controller.state).toBe("BOSS_COMBAT");
    d.director.bossDefeated();
    d.director.bossDefeated();
    expect(d.controller.state).toBe("BOSS_DEFEAT");
    expect(d.live.hud.visible).toBe(false);
  });
});

describe("what the act does to the world", () => {
  const through = (stop: EncounterState, at = 0) => {
    const d = make();
    const go = sensible(d);
    play(d, { each: go, until: (s) => s === stop && d.controller.stateTime >= at });
    return d;
  };

  it("the hall turns wrong in the awakening: dread builds, the flames go down, the throne glows red, the kitten comes down the steps", () => {
    const d = through("AWAKENING", 9.9);
    expect(d.live.dread).toBeGreaterThan(0.95);
    expect(d.live.flameDim).toBeGreaterThan(0.8);
    expect(d.live.redGlow).toBeGreaterThan(0.95);
    expect(d.story.kitten.pose).toBe("walk");
    expect(d.story.kitten.along).toBeGreaterThan(0.95);
    expect(d.live.inputLocked).toBe(true);
  });

  it("the kitten becomes the Sovereign, who throws the blast that kills the cat, and the screen goes black", () => {
    const d = through("BOSS_TRANSFORMATION", 6.9);
    expect(d.story.kitten.visible).toBe(false);
    expect(d.story.boss.visible).toBe(true);
    expect(d.story.boss.intro).toBeCloseTo(1, 5);
    expect(d.story.boss.casts).toBe(1);
    const e = through("PLAYER_DEATH", 4.9);
    expect(e.story.player.mode).toBe("fallen");
    expect(e.live.screen.fade).toBeGreaterThan(0.99);
  });

  it("the title card appears from black and goes away again", () => {
    const hidden = through("ACT_TITLE", 0.5);
    expect(hidden.story.ui.title).toBe("ACT I : REBIRTH");
    expect(hidden.live.screen.fade).toBe(1);
    expect(hidden.story.ui.titleAlpha).toBe(0);
    const shown = through("ACT_TITLE", 3);
    expect(shown.story.ui.titleAlpha).toBeCloseTo(1, 5);
    const gone = through("PLAYER_REVIVAL", 0.1);
    expect(gone.story.ui.title).toBeNull();
  });

  it("the cat is revived, then becomes the knight (the cat is hidden, the knight gathers out of light)", () => {
    const revive = through("PLAYER_REVIVAL", 5);
    expect(revive.story.player.mode).toBe("revive");
    expect(revive.live.screen.fade).toBe(0);
    const done = through("CHARACTER_TRANSFORMATION", 5.9);
    expect(done.live.hideCat).toBe(true);
    expect(done.story.player.visible).toBe(false);
    expect(done.story.knight.visible).toBe(true);
    expect(done.story.knight.reveal).toBeCloseTo(1, 5);
  });

  it("the world is taken apart and the void is all there is: the dissolve sweeps out, the world stops being drawn, the void is fully in", () => {
    const mid = through("WORLD_COLLAPSE", 3);
    expect(mid.live.dissolve.active).toBe(true);
    expect(mid.live.dissolve.reverse).toBe(false);
    expect(mid.live.dissolve.radius).toBeGreaterThan(2);
    expect(mid.live.worldVisible).toBe(true);
    const end = through("VOID_REVEAL", 0.1);
    expect(end.live.dissolve.radius).toBeCloseTo(26, 0);
    expect(end.live.worldVisible).toBe(false);
    expect(end.live.voidMix).toBe(1);
  });

  it("the Sovereign comes apart in the defeat and is gone from the void collapse on", () => {
    const d = through("BOSS_DEFEAT", 7.9);
    expect(d.story.boss.dissolve).toBeCloseTo(1, 5);
    expect(d.story.boss.crack).toBeCloseTo(1, 5);
    expect(d.story.boss.visible).toBe(false);
    expect(d.story.timeScale).toBe(1);
  });

  it("the castle comes back whole: the void gone, the world drawn, the hall calm, the dissolve rebuilding it and then finished", () => {
    const mid = through("VOID_COLLAPSE", 4);
    expect(mid.live.worldVisible).toBe(true);
    expect(mid.live.dissolve.reverse).toBe(true);
    expect(mid.live.voidMix).toBeLessThan(0.5);
    const back = through("CASTLE_RETURN", 6.9);
    expect(back.live.voidMix).toBe(0);
    expect(back.live.dread).toBe(0);
    expect(back.live.redGlow).toBe(0);
    expect(back.live.flameDim).toBe(0);
    expect(back.live.dissolve.active).toBe(false);
    expect(back.story.boss.visible).toBe(false);
  });

  it("at the end the world is exactly as it was before the act, the cat is back and the act cannot be started again", () => {
    const d = make();
    const before = JSON.stringify(createEncounterLive());
    play(d, { each: sensible(d) });
    expect(d.controller.finished).toBe(true);
    expect(d.live.hideCat).toBe(false);
    expect(d.live.active).toBe(false);
    // every value the act changed has been put back (the screen, the hall, the void, the dissolve, the camera weight)
    const after = JSON.parse(JSON.stringify(d.live));
    const fresh = JSON.parse(before);
    for (const key of ["dread", "redGlow", "flameDim", "voidMix", "worldVisible", "inputLocked", "hideCat"]) expect(after[key], key).toEqual(fresh[key]);
    expect(after.dissolve.active).toBe(false);
    expect(after.screen.fade).toBe(0);
    expect(d.controller.begin()).toBe(false);
    d.director.nearThrone = true;
    d.director.interact();
    expect(d.controller.state).toBe("EXPLORATION");
  });

  it("sitting on the throne means walking up to it, then sitting; standing ends the act", () => {
    const d = through("THRONE_INTERACTION_AFTER_VICTORY", 1);
    expect(d.story.ui.prompt).toMatch(/Sit/);
    d.director.interact();
    expect(d.story.ui.prompt).toBeNull();
    // pressing again on the way does nothing
    d.director.interact();
    for (let i = 0; i < 60 * 1.4; i++) d.director.update(1 / 60);
    expect(d.story.knight.climb).toBeGreaterThan(0.2);
    expect(d.story.knight.climb).toBeLessThan(1);
    expect(d.story.knight.sit).toBe(0);
    for (let i = 0; i < 60 * 2; i++) d.director.update(1 / 60);
    expect(d.story.knight.climb).toBe(1);
    expect(d.story.knight.sit).toBeGreaterThan(0);
    expect(d.story.knight.sit).toBeLessThan(1);
    for (let i = 0; i < 60 * 2; i++) d.director.update(1 / 60);
    expect(d.director.sitting).toBe("seated");
    expect(d.story.knight.sit).toBe(1);
    expect(d.story.ui.prompt).toMatch(/Stand/);
    d.director.interact();
    for (let i = 0; i < 60 * 3; i++) d.director.update(1 / 60);
    expect(d.controller.finished).toBe(true);
    expect(d.story.knight.sit).toBe(0);
    // the Knight form was only for the act: the player's own cat is back
    expect(d.story.knight.visible).toBe(false);
    expect(d.story.player.visible).toBe(true);
    expect(d.live.hideCat).toBe(false);
  });

  it("a jump to any state, played on from there, reaches the end having entered every later state once", () => {
    for (const state of ENCOUNTER_STATES.slice(1)) {
      const d = make();
      d.director.jump(state);
      expect(d.controller.state).toBe(state);
      expect(d.controller.jumped).toBe(true);
      const seen = play(d, { each: sensible(d) });
      expect(seen, state).toEqual(ENCOUNTER_STATES.slice(ENCOUNTER_STATES.indexOf(state)));
      expect(d.controller.finished, state).toBe(true);
    }
  });

  it("a jump leaves the world as the states before it would have: the void for the fight, the castle for the return, the Knight once he exists", () => {
    const fight = make();
    fight.director.jump("BOSS_COMBAT");
    expect(fight.live.worldVisible).toBe(false);
    expect(fight.live.voidMix).toBe(1);
    expect(fight.story.knight.visible).toBe(true);
    expect(fight.story.boss.visible).toBe(true);
    expect(fight.live.hideCat).toBe(true);
    const back = make();
    back.director.jump("CASTLE_RETURN");
    expect(back.story.boss.visible).toBe(false);
    expect(back.story.knight.visible).toBe(true);
    const early = make();
    early.director.jump("AWAKENING");
    expect(early.story.knight.visible).toBe(false);
    expect(early.story.kitten.visible).toBe(true);
  });

  it("the sound and effects get their cues, in the story's order", () => {
    const d = make();
    const cues: string[] = [];
    play(d, {
      each: (s, t) => {
        sensible(d)(s, t);
        cues.push(...d.story.cues.splice(0));
      },
    });
    const first = (c: string) => cues.indexOf(c);
    for (const c of ["use", "rumble", "boom", "blast", "death", "title", "revive", "transform", "collapse", "stars", "fight", "disintegrate", "calm", "sit"]) expect(first(c), c).toBeGreaterThanOrEqual(0);
    expect(first("rumble")).toBeLessThan(first("boom"));
    expect(first("blast")).toBeLessThan(first("death"));
    expect(first("title")).toBeLessThan(first("revive"));
    expect(first("transform")).toBeLessThan(first("collapse"));
    expect(first("fight")).toBeLessThan(first("disintegrate"));
  });
});

describe("the dialogue runner", () => {
  it("types a line out, finishes it on the first press and moves on with the second", () => {
    const r = new DialogueRunner();
    expect(r.view()!.shown).toBe("");
    r.update(0.5);
    const partial = r.view()!;
    expect(partial.shown.length).toBe(Math.floor(0.5 * TYPE_SPEED));
    expect(partial.complete).toBe(false);
    expect(r.advance()).toBe(false);
    expect(r.view()!.complete).toBe(true);
    expect(r.view()!.shown).toBe(SCRIPT[0].text);
    expect(r.advance()).toBe(false);
    expect(r.view()!.index).toBe(1);
    expect(r.view()!.shown).toBe("");
  });

  it("ends after the last line and then stays ended", () => {
    const r = new DialogueRunner();
    let ended = 0;
    for (let i = 0; i < SCRIPT.length * 2 + 2; i++) if (r.advance()) ended++;
    expect(ended).toBe(1);
    expect(r.done).toBe(true);
    expect(r.view()).toBeNull();
  });
});

describe("the camera", () => {
  const states = ENCOUNTER_STATES.filter((s) => shotEnds(s));
  it("has a shot for every cinematic state and none where the game has the camera", () => {
    for (const s of ["THRONE_INTERACTION", "AWAKENING", "BOSS_TRANSFORMATION", "PLAYER_DEATH", "ACT_TITLE", "PLAYER_REVIVAL", "CHARACTER_TRANSFORMATION", "DIALOGUE", "WORLD_COLLAPSE", "VOID_REVEAL", "BOSS_DEFEAT", "VOID_COLLAPSE", "CASTLE_RETURN"] as const) expect(shotEnds(s), s).not.toBeNull();
    expect(shotEnds("EXPLORATION")).toBeNull();
    expect(shotEnds("BOSS_COMBAT")).toBeNull();
  });

  it("never jumps at a cut: each state's last shot is near the next state's first", () => {
    for (let i = 0; i < ENCOUNTER_STATES.length - 1; i++) {
      const a = shotEnds(ENCOUNTER_STATES[i]);
      const b = shotEnds(ENCOUNTER_STATES[i + 1]);
      if (!a || !b) continue;
      const dist = Math.hypot(a.last.position[0] - b.first.position[0], a.last.position[1] - b.first.position[1], a.last.position[2] - b.first.position[2]);
      expect(dist, `${ENCOUNTER_STATES[i]} -> ${ENCOUNTER_STATES[i + 1]}`).toBeLessThan(0.6);
      expect(Math.abs(a.last.fov - b.first.fov), `${ENCOUNTER_STATES[i]} fov`).toBeLessThan(8);
    }
  });

  it("the void reveal ends exactly where the fight's own camera begins", () => {
    const e = shotEnds("VOID_REVEAL")!;
    expect(e.last.position).toEqual(COMBAT_SHOT.position);
    expect(e.last.target).toEqual(COMBAT_SHOT.target);
  });

  it("moves smoothly: no frame of any shot moves the camera more than a little", () => {
    for (const s of states) {
      let prev = shotFor(s, 0)!;
      for (let f = 1; f <= 60 * 12; f++) {
        const now = shotFor(s, f / 60)!;
        const step = Math.hypot(now.position[0] - prev.position[0], now.position[1] - prev.position[1], now.position[2] - prev.position[2]);
        expect(step, `${s} frame ${f}`).toBeLessThan(0.4);
        prev = now;
      }
    }
  });

  it("looks only at things inside or above the hall, never at the floor under the camera", () => {
    for (const s of states) {
      for (let t = 0; t <= 12; t += 0.5) {
        const shot = shotFor(s, t)!;
        expect(shot.position[1], s).toBeGreaterThan(0.3);
        expect(shot.fov, s).toBeGreaterThan(20);
        expect(shot.fov, s).toBeLessThan(60);
      }
    }
  });

  it("the layout agrees with the fight: the throne is beyond the boss, who is beyond the Knight", () => {
    expect(HALL.fightKnight[2]).toBeLessThan(HALL.fightBoss[2]);
    expect(HALL.fightBoss[2]).toBeLessThan(HALL.daisFront);
    expect(HALL.daisFront).toBeLessThan(HALL.throne[2]);
  });
});

describe("the dais", () => {
  it("rises from the floor to the top in three steps, never falls, and never jumps more than a little in a step of the walk", async () => {
    const { daisHeight } = await import("./layout");
    expect(daisHeight(0)).toBe(0);
    expect(daisHeight(4.2)).toBe(0);
    expect(daisHeight(5.2)).toBeCloseTo(0.38, 5);
    expect(daisHeight(6.4)).toBeCloseTo(0.76, 5);
    expect(daisHeight(8.5)).toBeCloseTo(HALL.daisTop, 5);
    let prev = 0;
    for (let z = 0; z <= 10; z += 0.01) {
      const h = daisHeight(z);
      expect(h).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(h - prev, `at z ${z}`).toBeLessThan(0.02);
      prev = h;
    }
  });
});
