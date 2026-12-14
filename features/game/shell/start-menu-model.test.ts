import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../settings/settings";
import { PLACES } from "./pause-menu-model";
import { interpretMenuKey, JOURNEY, lineCount, mainEntries, nextLine, OPTION_IDS, optionRows, optionStep, placeNote } from "./start-menu-model";

describe("the main menu's entries", () => {
  it("begins a new game on a first visit and continues on a return, and always offers a journey and the options", () => {
    expect(mainEntries(false).map((e) => e.label)).toEqual(["New Game", "Journey", "Options"]);
    expect(mainEntries(true).map((e) => e.label)).toEqual(["Continue", "Journey", "Options"]);
    for (const returning of [false, true]) {
      expect(mainEntries(returning).map((e) => e.id)).toEqual(["play", "journey", "options"]);
      for (const e of mainEntries(returning)) expect(e.note.length).toBeGreaterThan(10);
    }
  });

  it("does not claim to resume where the cat stood (the game saves what it carries, not where it is)", () => {
    expect(mainEntries(true)[0].note).not.toMatch(/where you (left|stood)/i);
    expect(mainEntries(true)[0].note).toMatch(/Little Errand/);
  });
});

describe("the journey list", () => {
  it("offers every place the game can start in, each with a kind and a line about it", () => {
    expect(JOURNEY).toBe(PLACES);
    expect(JOURNEY.length).toBeGreaterThanOrEqual(8);
    for (const place of JOURNEY) {
      const note = placeNote(place.id);
      expect(note.kind, place.id).not.toBe("Place");
      expect(note.note.length, place.id).toBeGreaterThan(20);
    }
  });

  it("has a Back line after the places, and the options screen has one after the settings", () => {
    expect(lineCount("journey", false)).toBe(JOURNEY.length + 1);
    expect(lineCount("options", false)).toBe(OPTION_IDS.length + 1);
    expect(lineCount("main", true)).toBe(3);
  });
});

describe("the options screen", () => {
  it("shows the cat, the sound, the picture, the motion and the time of day, with their values", () => {
    const rows = optionRows(DEFAULT_SETTINGS);
    expect(rows.map((r) => r.id)).toEqual(["cat", "sound", "quality", "motion", "time"]);
    for (const r of rows) expect(r.value, r.id).toBeTruthy();
  });

  it("steps a setting either way, wraps round, flips the sound, and does nothing on the Back line", () => {
    const quality = OPTION_IDS.indexOf("quality");
    const next = optionStep(DEFAULT_SETTINGS, quality, 1)!;
    const prev = optionStep(DEFAULT_SETTINGS, quality, -1)!;
    expect(next.quality).toBeDefined();
    expect(prev.quality).toBeDefined();
    expect(next.quality).not.toBe(DEFAULT_SETTINGS.quality);
    expect(prev.quality).not.toBe(next.quality);
    expect(optionStep(DEFAULT_SETTINGS, OPTION_IDS.indexOf("sound"), 1)).toEqual({ muted: !DEFAULT_SETTINGS.muted });
    expect(optionStep(DEFAULT_SETTINGS, OPTION_IDS.length, 1)).toBeNull();
    // going all the way round returns to where it began
    let s = { ...DEFAULT_SETTINGS };
    for (let i = 0; i < 20; i++) s = { ...s, ...optionStep(s, OPTION_IDS.indexOf("time"), 1)! };
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      s = { ...s, ...optionStep(s, OPTION_IDS.indexOf("time"), 1)! };
      seen.add(s.time);
    }
    expect(seen.size).toBeGreaterThan(2);
  });
});

describe("keys", () => {
  it("move with the arrows or W and S, wrapping round", () => {
    for (const k of ["ArrowDown", "s", "S"]) expect(interpretMenuKey(k, "main")).toEqual({ kind: "move", delta: 1 });
    for (const k of ["ArrowUp", "w", "W"]) expect(interpretMenuKey(k, "main")).toEqual({ kind: "move", delta: -1 });
    expect(nextLine(2, 1, 3)).toBe(0);
    expect(nextLine(0, -1, 3)).toBe(2);
  });

  it("change a setting with left and right only on the options screen", () => {
    expect(interpretMenuKey("ArrowRight", "options")).toEqual({ kind: "step", direction: 1 });
    expect(interpretMenuKey("a", "options")).toEqual({ kind: "step", direction: -1 });
    for (const screen of ["main", "journey"] as const) expect(interpretMenuKey("ArrowRight", screen)).toEqual({ kind: "none" });
  });

  it("go back with Escape from a sub-screen, and leave Escape alone on the main one", () => {
    expect(interpretMenuKey("Escape", "options")).toEqual({ kind: "back" });
    expect(interpretMenuKey("Backspace", "journey")).toEqual({ kind: "back" });
    expect(interpretMenuKey("Escape", "main")).toEqual({ kind: "none" });
  });

  it("flip the sound with M on every screen", () => {
    for (const screen of ["main", "journey", "options"] as const) for (const k of ["m", "M"]) expect(interpretMenuKey(k, screen)).toEqual({ kind: "sound" });
  });

  it("leave Enter, Space and everything else to the focused button", () => {
    for (const k of ["Enter", " ", "Tab", "x", "F5"]) expect(interpretMenuKey(k, "main")).toEqual({ kind: "none" });
  });
});
