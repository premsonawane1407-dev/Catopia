// Which interactions the world offers right now: those with a story condition (`when`) are offered only while the story flags agree. Applied where interactions are picked,
// not by rebuilding the map: a new map object makes the world dispose and rebuild its props, which stalls the game for seconds, and a story flag changes in the middle of play.
import type { Interactable } from "./interactions";

type When = Interactable["when"];

/** Whether a condition holds for a set of story flags (no condition always holds). */
export function whenHolds(when: When, flags: ReadonlySet<string>): boolean {
  if (!when) return true;
  for (const f of when.flags ?? []) if (!flags.has(f)) return false;
  for (const f of when.notFlags ?? []) if (flags.has(f)) return false;
  return true;
}

const cache = new WeakMap<readonly Interactable[], { flags: ReadonlySet<string>; out: readonly Interactable[] }>();

/**
 * The interactions to offer for these flags. The same list comes back (not a copy) when none has a condition, and a list already worked out for these very flags is reused, so
 * calling it every frame costs nothing.
 */
export function offeredInteractables(list: readonly Interactable[], flags: ReadonlySet<string>): readonly Interactable[] {
  const hit = cache.get(list);
  if (hit && hit.flags === flags) return hit.out;
  const out = list.some((i) => i.when) ? list.filter((i) => whenHolds(i.when, flags)) : list;
  cache.set(list, { flags, out });
  return out;
}
