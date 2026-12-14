import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The main menu's styles live at the end of game.css, after a marker comment, and every class of theirs starts with `cg-front`. An earlier version reused the pause menu's class
// names (`cg-menu`, `cg-menu-value`), which silently overrode the pause menu's own rules and broke it. These tests keep the two sets of names apart.
const css = readFileSync(path.resolve(__dirname, "game.css"), "utf8");
const marker = "/* ----- The main menu:";
const at = css.indexOf(marker);
const before = css.slice(0, at);
const after = css.slice(at);
const classesOf = (text: string) => new Set([...text.matchAll(/\.(cg-[a-z0-9-]+)/g)].map((m) => m[1]));

/** Containers the main menu's rules refer to but do not define. */
const SHARED = new Set(["cg-root", "cg-stage"]);

describe("the main menu's styles stay apart from everything else's", () => {
  it("are found after their marker, with the pause menu's styles before it", () => {
    expect(at).toBeGreaterThan(0);
    expect(classesOf(before).has("cg-menu-item")).toBe(true);
    expect(classesOf(before).has("cg-pause")).toBe(true);
  });

  it("share no class name with the styles written before them (the pause menu, the cards, the panels)", () => {
    const mine = classesOf(after);
    const clashes = [...mine].filter((c) => !SHARED.has(c) && classesOf(before).has(c));
    expect(clashes).toEqual([]);
  });

  it("all start with cg-front", () => {
    const stray = [...classesOf(after)].filter((c) => !SHARED.has(c) && !c.startsWith("cg-front"));
    expect(stray).toEqual([]);
  });

  it("are the only classes the start menu component uses (and none of the pause menu's)", () => {
    const tsx = readFileSync(path.resolve(__dirname, "start-menu.tsx"), "utf8");
    const used = [...tsx.matchAll(/className="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)).filter((c) => c.startsWith("cg-"));
    expect(used.length).toBeGreaterThan(10);
    const pause = classesOf(before);
    // (the destination dialog in the same file keeps its own, older classes; the main menu is the part under StartMenu)
    const menuPart = tsx.slice(tsx.indexOf("export function StartMenu"), tsx.indexOf("export function DestinationDialog"));
    const menuUsed = [...menuPart.matchAll(/className="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)).filter((c) => c.startsWith("cg-"));
    for (const c of menuUsed) {
      expect(c.startsWith("cg-front"), c).toBe(true);
      expect(pause.has(c), c).toBe(false);
    }
  });
});
