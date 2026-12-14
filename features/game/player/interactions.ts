// Things the cat can interact with, and the prompt that offers them. An interaction is about the street, never
// about other animals: sit somewhere, curl up somewhere, sniff or read something. Nothing here feeds, chases or
// handles a cat.
import type { DialogueLine } from "../progress/dialogue";
import type { Point } from "./colliders";

export type Verb = "sit" | "sleep" | "look" | "travel" | "act";

/** Something the cat does that changes the game's state, not just the cat: the world acts on it (see shell/use-world-actions.ts). */
export type Action =
  | { kind: "collect"; id: string }
  | { kind: "talk"; dialogue: DialogueLine[] }
  | { kind: "shop"; shop: string }
  | { kind: "fish"; spot: string; cast: { x: number; z: number } }
  | { kind: "ride"; boat: string; bounds: { minX: number; maxX: number; minZ: number; maxZ: number } }
  | { kind: "feed" }
  | { kind: "encounter"; id: string };

/** An action the cat has just asked for, and where it stands. */
export interface ActionRequest {
  id: string;
  action: Action;
  at: Point;
  /** "start": the first time; "again": the button pressed again while the cat stays settled there (casting a line, say); "stop": the cat got up and left. */
  phase: "start" | "again" | "stop";
}

/** Where a way out leads: the map, and where the cat arrives there. */
export interface Travel {
  map: string;
  x: number;
  z: number;
  direction: number;
  /**
   * Set when the way is walked through: how close to the way's spot, in world units, the cat has to step (heading toward it) to be
   * taken through, with nothing to press. A way without it is taken with the interact button, as before.
   */
  walk?: number;
}

export interface Interactable {
  id: string;
  /** Where the thing is (the middle of the circle in which its prompt shows). */
  x: number;
  z: number;
  radius: number;
  /** What the prompt says, such as "Sit and watch the market". */
  label: string;
  verb: Verb;
  /** For "look": the line that appears. */
  text?: string;
  /** For "travel": where the way leads. */
  travel?: Travel;
  /** For "act": what happens, and whether the cat first walks to its spot and sits there (fishing, a boat) or acts where it stands. */
  action?: Action;
  /** Offered only while these story flags are (not) set (the shell filters by it as the progress changes). */
  when?: { flags?: string[]; notFlags?: string[] };
  settle?: boolean;
  /** Where the cat walks to before settling or looking, and the direction (0 to 7) it faces there. */
  approach: Point;
  facing: number;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * The thing whose prompt should show for a cat at `at`. The one already showing stays until the cat is a bit
 * farther away than it takes to show it, so the prompt does not flicker at the edge.
 */
export function pickInteractable(at: Point, list: readonly Interactable[], current: Interactable | null): Interactable | null {
  // (A thing that has been taken away, a shell picked up, is no longer offered, even to a cat still standing at it.)
  if (current && list.some((i) => i.id === current.id) && dist(at, current) <= current.radius * 1.15) {
    // Still in range of the current one, but a clearly closer one wins.
    const closer = list.find((i) => i.id !== current.id && dist(at, i) + 0.12 < dist(at, current) && dist(at, i) <= i.radius);
    return closer ?? current;
  }
  let best: Interactable | null = null;
  let bestD = Infinity;
  for (const i of list) {
    const d = dist(at, i);
    if (d <= i.radius && d < bestD) {
      best = i;
      bestD = d;
    }
  }
  return best;
}

/** How long a line of text stays on screen, in seconds. */
export const CAPTION_SECONDS = 4.5;
