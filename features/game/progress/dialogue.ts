// What a character says, depending on how the story stands. A character has a list of lines; the first one whose condition holds is
// spoken, and speaking it may have an effect (give something, take something, set a flag). Plain data and pure functions.
import { itemInfo, type ItemKind } from "./items";
import { count, countKind, earn, flag, give, setFlag, take, takeKind, type Progress } from "./progress";

export interface Condition {
  /** The pack must hold at least this many of each. */
  has?: { item: string; count?: number }[];
  /** The pack must hold at least this many things of a kind in all (any four shells). */
  hasKind?: { kind: ItemKind; count: number };
  /** Flags that must be set / must not be set. */
  flags?: string[];
  notFlags?: string[];
  coins?: number;
}

export interface Effect {
  give?: { item: string; count?: number }[];
  take?: { item: string; count?: number }[];
  /** Takes this many things of a kind (any shells), the commonest first. */
  takeKind?: { kind: ItemKind; count: number };
  coins?: number;
  setFlags?: string[];
}

export interface DialogueLine {
  when?: Condition;
  text: string;
  effect?: Effect;
}

export function holds(p: Progress, when: Condition | undefined): boolean {
  if (!when) return true;
  if (when.has?.some((h) => count(p, h.item) < (h.count ?? 1))) return false;
  if (when.hasKind && countKind(p, when.hasKind.kind) < when.hasKind.count) return false;
  if (when.flags?.some((f) => !flag(p, f))) return false;
  if (when.notFlags?.some((f) => flag(p, f))) return false;
  if (when.coins !== undefined && p.coins < when.coins) return false;
  return true;
}

/** The line to speak now: the first whose condition holds (the last line should have none, so there is always one). */
export function pickLine(lines: readonly DialogueLine[], p: Progress): DialogueLine | null {
  return lines.find((l) => holds(p, l.when)) ?? null;
}

export function applyEffect(p: Progress, effect: Effect | undefined): Progress {
  if (!effect) return p;
  let next = p;
  if (effect.takeKind) next = takeKind(next, effect.takeKind.kind, effect.takeKind.count);
  for (const t of effect.take ?? []) next = take(next, t.item, t.count ?? 1);
  for (const g of effect.give ?? []) next = give(next, g.item, g.count ?? 1);
  if (effect.coins) next = earn(next, effect.coins);
  for (const f of effect.setFlags ?? []) next = setFlag(next, f);
  return next;
}

/** What an effect hands over, as a line for the toast ("+12 coins, Shell charm"). */
export function describeEffect(effect: Effect | undefined): string {
  if (!effect) return "";
  const parts: string[] = [];
  if (effect.coins) parts.push(`+${effect.coins} coins`);
  for (const g of effect.give ?? []) parts.push(`${(g.count ?? 1) > 1 ? `${g.count} ` : ""}${itemInfo(g.item)?.name ?? g.item}`);
  return parts.join(", ");
}

/** Speaks to a character: picks the line, applies its effect, and says what happened. */
export function speak(lines: readonly DialogueLine[], p: Progress): { text: string; progress: Progress; gift: string } | null {
  const line = pickLine(lines, p);
  if (!line) return null;
  return { text: line.text, progress: applyEffect(p, line.effect), gift: describeEffect(line.effect) };
}
