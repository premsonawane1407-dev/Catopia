import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings, type GameSettings } from "../settings/settings";
import { CAT_CHOICES, MOTION_CHOICES, QUALITY_CHOICES, TIME_CHOICES, buildMenuItems, cycleChoice, describeChange, interpretKey, moveSelection, settingsPatch, PLACES, placesFrom, type MenuItem } from "./pause-menu-model";
import { isRegionId, regionMap } from "../world/map/regions";
import { heightAt, surfaceAt } from "../world/map/terrain";
import { isClear, supportHeight } from "../player/colliders";

const settings = (patch: Partial<GameSettings> = {}): GameSettings => ({ ...DEFAULT_SETTINGS, ...patch });
const item = (kind: MenuItem["kind"]): MenuItem => ({ id: "quality", kind, label: "x" });

describe("buildMenuItems", () => {
  it("lists the rows in order: resume first, leave last", () => {
    expect(buildMenuItems(settings()).map((i) => i.id)).toEqual(["resume", "pack", "cat", "sound", "quality", "motion", "time", "stats", "leave"]);
  });

  it("reads the current settings out as words", () => {
    const rows = Object.fromEntries(buildMenuItems(settings()).map((i) => [i.id, i]));
    expect(rows.sound).toMatchObject({ kind: "toggle", on: true, value: "On" });
    expect(rows.quality).toMatchObject({ kind: "choice", value: "Automatic" });
    expect(rows.motion).toMatchObject({ kind: "choice", value: "Follow my device" });
    expect(rows.time).toMatchObject({ kind: "choice", value: "Let the day pass" });
    expect(rows.cat).toMatchObject({ kind: "choice", value: "Pumpkin, marmalade tabby" });
    expect(rows.stats).toMatchObject({ kind: "toggle", on: false, value: "Off" });
    expect(rows.resume).toMatchObject({ kind: "action" });
    expect(rows.resume.value).toBeUndefined();
  });

  it("follows changes to the settings", () => {
    const rows = Object.fromEntries(buildMenuItems(settings({ muted: true, quality: "light", motion: "reduced", showStats: true })).map((i) => [i.id, i]));
    expect(rows.sound).toMatchObject({ on: false, value: "Off" });
    expect(rows.quality.value).toBe("Light");
    expect(rows.motion.value).toBe("Reduced");
    expect(rows.stats).toMatchObject({ on: true, value: "On" });
  });

  it("only offers choices that the settings accept", () => {
    for (const c of QUALITY_CHOICES) expect(parseSettings(JSON.stringify({ quality: c.value })).quality).toBe(c.value);
    for (const c of MOTION_CHOICES) expect(parseSettings(JSON.stringify({ motion: c.value })).motion).toBe(c.value);
    for (const c of TIME_CHOICES) expect(parseSettings(JSON.stringify({ time: c.value })).time).toBe(c.value);
    for (const c of CAT_CHOICES) expect(parseSettings(JSON.stringify({ cat: c.value })).cat).toBe(c.value);
  });
});

describe("moveSelection", () => {
  it("moves down and up, and wraps round at both ends", () => {
    expect(moveSelection(2, 1, 6)).toBe(3);
    expect(moveSelection(2, -1, 6)).toBe(1);
    expect(moveSelection(5, 1, 6)).toBe(0);
    expect(moveSelection(0, -1, 6)).toBe(5);
  });

  it("copes with an empty list", () => {
    expect(moveSelection(3, 1, 0)).toBe(0);
  });
});

describe("cycleChoice", () => {
  it("steps forward and back through a list and wraps", () => {
    expect(cycleChoice(QUALITY_CHOICES, "auto", 1)).toBe("full");
    expect(cycleChoice(QUALITY_CHOICES, "minimal", 1)).toBe("auto");
    expect(cycleChoice(QUALITY_CHOICES, "auto", -1)).toBe("minimal");
    expect(cycleChoice(MOTION_CHOICES, "system", -1)).toBe("reduced");
  });

  it("starts from the first choice when the current value is not in the list", () => {
    expect(cycleChoice(QUALITY_CHOICES, "weird" as never, 1)).toBe("full");
  });
});

describe("settingsPatch", () => {
  it("flips the toggles", () => {
    expect(settingsPatch("sound", 1, settings())).toEqual({ muted: true });
    expect(settingsPatch("sound", -1, settings({ muted: true }))).toEqual({ muted: false });
    expect(settingsPatch("stats", 1, settings())).toEqual({ showStats: true });
  });

  it("steps the choices in the direction asked", () => {
    expect(settingsPatch("quality", 1, settings())).toEqual({ quality: "full" });
    expect(settingsPatch("quality", -1, settings())).toEqual({ quality: "minimal" });
    expect(settingsPatch("motion", 1, settings())).toEqual({ motion: "full" });
  });

  it("changes nothing for actions", () => {
    expect(settingsPatch("resume", 1, settings())).toBeNull();
    expect(settingsPatch("leave", 1, settings())).toBeNull();
    expect(settingsPatch("pack", 1, settings())).toBeNull();
  });

  it("describes the new value for a screen reader", () => {
    expect(describeChange("quality", settings(), { quality: "light" })).toBe("Picture quality: Light");
    expect(describeChange("sound", settings(), { muted: true })).toBe("Sound: Off");
    expect(describeChange("resume", settings(), {})).toBe("Resume");
  });
});

describe("interpretKey", () => {
  it("moves between rows with the up and down arrows, and with Tab", () => {
    expect(interpretKey("ArrowDown", false, item("choice"))).toEqual({ type: "move", delta: 1 });
    expect(interpretKey("ArrowUp", false, item("choice"))).toEqual({ type: "move", delta: -1 });
    expect(interpretKey("Tab", false, item("action"))).toEqual({ type: "move", delta: 1 });
    expect(interpretKey("Tab", true, item("action"))).toEqual({ type: "move", delta: -1 });
  });

  it("jumps to the first and last rows", () => {
    expect(interpretKey("Home", false, undefined)).toEqual({ type: "jump", to: "first" });
    expect(interpretKey("End", false, undefined)).toEqual({ type: "jump", to: "last" });
  });

  it("changes a toggle or a choice with left and right, and ignores them on an action", () => {
    expect(interpretKey("ArrowRight", false, item("choice"))).toEqual({ type: "change", direction: 1 });
    expect(interpretKey("ArrowLeft", false, item("toggle"))).toEqual({ type: "change", direction: -1 });
    expect(interpretKey("ArrowLeft", false, item("action"))).toEqual({ type: "none" });
    expect(interpretKey("ArrowRight", false, undefined)).toEqual({ type: "none" });
  });

  it("presses the row with Enter or Space", () => {
    for (const key of ["Enter", " ", "Spacebar"]) expect(interpretKey(key, false, item("action"))).toEqual({ type: "activate" });
  });

  it("leaves every other key alone, Escape included (the game shell resumes on Escape)", () => {
    for (const key of ["Escape", "a", "m", "F5", "Shift"]) expect(interpretKey(key, false, item("choice"))).toEqual({ type: "none" });
  });
});

describe("choosing your cat", () => {
  it("offers every coat by the cat's name, and steps through them and round", () => {
    expect(CAT_CHOICES.map((c) => c.label.split(",")[0])).toEqual(["Pumpkin", "Ash", "Salem", "Oreo", "Patches", "Toffee"]);
    let current = "marmalade";
    const seen: string[] = [];
    for (let i = 0; i < CAT_CHOICES.length; i++) {
      const patch = settingsPatch("cat", 1, settings({ cat: current }))!;
      current = patch.cat as string;
      seen.push(current);
    }
    expect(new Set(seen).size).toBe(CAT_CHOICES.length);
    expect(current).toBe("marmalade");
    expect(settingsPatch("cat", -1, settings({ cat: "marmalade" }))).toEqual({ cat: "biscuit" });
  });

  it("announces the change with the cat's name", () => {
    expect(describeChange("cat", settings(), { cat: "storm" })).toBe("Your cat: Ash, storm-grey tabby");
  });
});

describe("Go to", () => {
  it("adds a choice row after the pack only when there is a place to pick", () => {
    const withPlace = buildMenuItems(settings(), PLACES[1]);
    expect(withPlace.map((i) => i.id).slice(0, 3)).toEqual(["resume", "pack", "goto"]);
    expect(withPlace[2]).toMatchObject({ kind: "choice", label: "Go to", value: PLACES[1].label });
    expect(buildMenuItems(settings()).some((i) => i.id === "goto")).toBe(false);
  });

  it("offers every place but the one the cat is in, and each one is a real region", () => {
    for (const p of PLACES) {
      expect(isRegionId(p.arrive.map), p.id).toBe(true);
      // Somewhere else is on offer; where the cat is, in another region, is not. (The village and the beach are one world: both stay on offer there.)
      if (p.arrive.map !== "pawsfield") {
        expect(placesFrom(p.arrive.map).map((q) => q.id)).not.toContain(p.id);
        expect(placesFrom(p.arrive.map)).toHaveLength(PLACES.length - 1);
      } else {
        expect(placesFrom("pawsfield").map((q) => q.id)).toContain(p.id);
      }
    }
  });

  it("changes nothing in the settings when stepped (the choice is only where to go)", () => {
    expect(settingsPatch("goto", 1, settings())).toBeNull();
  });
});

describe("Go to: where the cat appears", () => {
  it("is on open ground in every place, not inside a wall or in the water", () => {
    for (const p of PLACES) {
      const m = regionMap(p.arrive.map);
      const floor = Math.max(heightAt(m.terrainGrid, p.arrive.x, p.arrive.z), supportHeight({ x: p.arrive.x, z: p.arrive.z }, 8 * 0.0155, m.colliders, heightAt(m.terrainGrid, p.arrive.x, p.arrive.z)));
      expect(isClear({ x: p.arrive.x, z: p.arrive.z }, 8 * 0.0155, m.colliders, m.walkBounds, floor), p.id).toBe(true);
      expect(surfaceAt(m.terrainGrid, p.arrive.x, p.arrive.z), p.id).not.toBe("water");
    }
  });
});
