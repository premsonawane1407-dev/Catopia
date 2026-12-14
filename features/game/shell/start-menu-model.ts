// The rules of the main menu, away from the screen so they can be tested: what the entries are, what the journey list says about each place, which settings the options
// screen shows, and how a key moves through them. It reuses the pause menu's rules for selection and for stepping a setting, so the two menus behave alike.
import type { GameSettings } from "../settings/settings";
import { buildMenuItems, moveSelection, PLACES, settingsPatch, type MenuItem, type MenuItemId, type Place } from "./pause-menu-model";

export type MainId = "play" | "journey" | "options";
export type MenuScreen = "main" | "journey" | "options";

export interface MainEntry {
  id: MainId;
  label: string;
  /** A short line under the entry, shown while it is chosen. */
  note: string;
}

/** The first entry starts the game: a first visit begins, a visit with something already found continues (the game saves what the cat carries and has found, not where it stood). */
export function mainEntries(returning: boolean): MainEntry[] {
  return [
    { id: "play", label: returning ? "Continue" : "New Game", note: returning ? "Back to Little Errand, with everything you have found" : "Begin in Little Errand, where the cobbles start" },
    { id: "journey", label: "Journey", note: "Start somewhere else: the beach, the lighthouse, the castle" },
    { id: "options", label: "Options", note: "Your cat, the sound, the picture and the time of day" },
  ];
}

/** What the journey list says about a place: its kind, and a line about it. */
export function placeNote(id: string): { kind: string; note: string } {
  switch (id) {
    case "village":
      return { kind: "Village", note: "Little Errand: cobbles, lamplight, and a canal that wanders off toward the sea." };
    case "market-street":
      return { kind: "Market", note: "The old street, with its stalls and its sleepy cats." };
    case "meowshore-beach":
      return { kind: "Coast", note: "Sand, shells and gulls, with a lighthouse on the point." };
    case "fishing-shop":
      return { kind: "Shop", note: "Marlin sells rods, bait and the best advice on the coast." };
    case "lighthouse-tower":
      return { kind: "Tower", note: "A spiral stair, and the whole bay from the top." };
    case "sea-cave":
      return { kind: "Cave", note: "A glowing cave the tide has carved." };
    case "forgotten-castle":
      return { kind: "Kingdom", note: "The Forgotten Castle, standing at the end of its long road." };
    case "throne-hall":
      return { kind: "Kingdom", note: "The great hall, its throne, and a kitten asleep on it." };
    default:
      return { kind: "Place", note: "" };
  }
}

/** The places the journey list offers. */
export const JOURNEY: readonly Place[] = PLACES;

/** The settings the options screen shows, in order. */
export const OPTION_IDS: readonly MenuItemId[] = ["cat", "sound", "quality", "motion", "time"];

export function optionRows(settings: GameSettings): MenuItem[] {
  const all = buildMenuItems(settings);
  return OPTION_IDS.map((id) => all.find((item) => item.id === id)).filter((item): item is MenuItem => !!item);
}

/** How many lines a screen has, counting the "Back" line the journey and options screens end with. */
export function lineCount(screen: MenuScreen, returning: boolean): number {
  if (screen === "main") return mainEntries(returning).length;
  if (screen === "journey") return JOURNEY.length + 1;
  return OPTION_IDS.length + 1;
}

export type MenuKey =
  | { kind: "move"; delta: 1 | -1 }
  | { kind: "step"; direction: 1 | -1 }
  | { kind: "back" }
  /** M flips the sound, on any screen (the same key the game uses while playing). */
  | { kind: "sound" }
  | { kind: "none" };

/** What a key does on a screen. Enter and Space are left to the focused button itself (they click it), so they are not here. */
export function interpretMenuKey(key: string, screen: MenuScreen): MenuKey {
  switch (key) {
    case "ArrowDown":
    case "s":
    case "S":
      return { kind: "move", delta: 1 };
    case "ArrowUp":
    case "w":
    case "W":
      return { kind: "move", delta: -1 };
    case "ArrowLeft":
    case "a":
    case "A":
      return screen === "options" ? { kind: "step", direction: -1 } : { kind: "none" };
    case "ArrowRight":
    case "d":
    case "D":
      return screen === "options" ? { kind: "step", direction: 1 } : { kind: "none" };
    case "m":
    case "M":
      return { kind: "sound" };
    case "Escape":
    case "Backspace":
      return screen === "main" ? { kind: "none" } : { kind: "back" };
    default:
      return { kind: "none" };
  }
}

/** The line to be chosen after a move. The lists wrap round. */
export const nextLine = (index: number, delta: 1 | -1, count: number): number => moveSelection(index, delta, count);

/** The change a left or right key makes to the setting on `index` of the options screen (none on the "Back" line). */
export function optionStep(settings: GameSettings, index: number, direction: 1 | -1): Partial<GameSettings> | null {
  const id = OPTION_IDS[index];
  return id ? settingsPatch(id, direction, settings) : null;
}
