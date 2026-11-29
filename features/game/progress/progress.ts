// What the player has done and carries: coins, items, things picked up around the world, fish caught, and a few story flags.
// Pure functions on a plain object, so the rules can be tested without a screen. The store (store.ts) keeps one of these
// and saves it in the browser; the real place for a player's progress will be the database later (see docs/TECHNICAL_DECISIONS.md).
import { COLLECTION_ITEMS, ITEMS, isItemId, itemInfo, shopInfo, type ItemKind, type ShopEntry } from "./items";

export const PROGRESS_VERSION = 1;

export interface Progress {
  version: typeof PROGRESS_VERSION;
  coins: number;
  /** How many of each item, by item id (only counts above 0). */
  items: Record<string, number>;
  /** The ids of things picked up from the world, so they stay gone. */
  collected: string[];
  /** The items ever picked up from the world (they stay in the collection page after being sold). */
  found: string[];
  /** How many of each fish have been caught (an item id), for the fish book. */
  caught: Record<string, number>;
  /** Story flags (a quest given, a door opened). */
  flags: Record<string, true>;
}

export const newProgress = (): Progress => ({ version: PROGRESS_VERSION, coins: 0, items: {}, collected: [], found: [], caught: {}, flags: {} });

/** The most of one item a pack holds, and of coins: nobody needs more, and it keeps a bad save from running away. */
export const MAX_STACK = 99;
export const MAX_COINS = 9999;

export const count = (p: Progress, item: string): number => p.items[item] ?? 0;
export const has = (p: Progress, item: string, n = 1): boolean => count(p, item) >= n;
/** How many things of one kind the pack holds in all (any shells, any fish). */
export const countKind = (p: Progress, kind: ItemKind): number => Object.entries(p.items).reduce((n, [id, c]) => n + (itemInfo(id)?.kind === kind ? c : 0), 0);
/** Takes `n` things of one kind, the ones there are most of first. Does nothing if there are not enough. */
export function takeKind(p: Progress, kind: ItemKind, n: number): Progress {
  if (countKind(p, kind) < n || n <= 0) return p;
  let left = n;
  let next = p;
  const ids = Object.keys(p.items).filter((id) => itemInfo(id)?.kind === kind).sort((a, b) => count(p, b) - count(p, a));
  for (const id of ids) {
    const t = Math.min(left, count(p, id));
    next = take(next, id, t);
    left -= t;
    if (left <= 0) break;
  }
  return next;
}
export const flag = (p: Progress, name: string): boolean => p.flags[name] === true;

/** Adds `n` of an item (up to the stack limit). Unknown items are ignored. */
export function give(p: Progress, item: string, n = 1): Progress {
  if (!isItemId(item) || n <= 0) return p;
  return { ...p, items: { ...p.items, [item]: Math.min(MAX_STACK, count(p, item) + Math.floor(n)) } };
}

/** Takes `n` of an item, or nothing at all if there are not enough. */
export function take(p: Progress, item: string, n = 1): Progress {
  if (!has(p, item, n) || n <= 0) return p;
  const left = count(p, item) - Math.floor(n);
  const items = { ...p.items };
  if (left > 0) items[item] = left;
  else delete items[item];
  return { ...p, items };
}

export const earn = (p: Progress, coins: number): Progress => (coins > 0 ? { ...p, coins: Math.min(MAX_COINS, p.coins + Math.floor(coins)) } : p);

export const setFlag = (p: Progress, name: string): Progress => (flag(p, name) ? p : { ...p, flags: { ...p.flags, [name]: true } });

export const isCollected = (p: Progress, id: string): boolean => p.collected.includes(id);

/** Picks something up from the world: the item goes in the pack and the thing is remembered as gone. Does nothing if it was already taken. */
export function collect(p: Progress, id: string, item: string, coins = 0): Progress {
  if (isCollected(p, id)) return p;
  return earn(give({ ...p, collected: [...p.collected, id], found: p.found.includes(item) ? p.found : [...p.found, item] }, item), coins);
}

/** A fish (or an old boot) has been caught: it goes in the pack and in the fish book. */
export function recordCatch(p: Progress, item: string): Progress {
  if (!isItemId(item)) return p;
  return give({ ...p, caught: { ...p.caught, [item]: (p.caught[item] ?? 0) + 1 } }, item);
}

// ---- shops

export type TradeResult = { ok: true; progress: Progress } | { ok: false; reason: "too-poor" | "full" | "not-enough" | "not-for-sale" | "not-wanted" | "needs-more" };

/** Buys one offer of a shop (the whole `count` for its price). */
export function buy(p: Progress, shopId: string, entry: ShopEntry): TradeResult {
  const shop = shopInfo(shopId);
  const offer = shop?.sells.find((e) => e.item === entry.item && e.count === entry.count && e.price === entry.price);
  if (!shop || !offer) return { ok: false, reason: "not-for-sale" };
  if (offer.requires && !has(p, offer.requires)) return { ok: false, reason: "needs-more" };
  if (p.coins < entry.price) return { ok: false, reason: "too-poor" };
  // A tool is bought once.
  if (itemInfo(entry.item)?.kind === "tool" && has(p, entry.item)) return { ok: false, reason: "full" };
  if (count(p, entry.item) + entry.count > MAX_STACK) return { ok: false, reason: "full" };
  return { ok: true, progress: give({ ...p, coins: p.coins - entry.price }, entry.item, entry.count) };
}

/** Sells `n` of an item to a shop that wants that kind of thing. */
export function sell(p: Progress, shopId: string, item: string, n = 1): TradeResult {
  const shop = shopInfo(shopId);
  const info = itemInfo(item);
  if (!shop || !info || info.sell <= 0 || !shop.buys.includes(info.kind)) return { ok: false, reason: "not-wanted" };
  if (!has(p, item, n)) return { ok: false, reason: "not-enough" };
  return { ok: true, progress: earn(take(p, item, n), info.sell * n) };
}

// ---- the collection page

/** How many of the collection's eight things have been found. */
export const collectionFound = (p: Progress): number => COLLECTION_ITEMS.filter((id) => p.found.includes(id)).length;

// ---- saving

/** Reads a saved progress, ignoring anything that is not right (a damaged or hand-edited save starts fresh, never crashes). */
export function parseProgress(raw: unknown): Progress {
  const base = newProgress();
  if (typeof raw !== "object" || raw === null) return base;
  const r = raw as Record<string, unknown>;
  if (r.version !== PROGRESS_VERSION) return base;
  const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
  const counts = (v: unknown, max: number, known = true): Record<string, number> => {
    const out: Record<string, number> = {};
    if (typeof v !== "object" || v === null) return out;
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
      const c = num(n, max);
      if (c > 0 && (!known || isItemId(k))) out[k] = c;
    }
    return out;
  };
  const flags: Record<string, true> = {};
  if (typeof r.flags === "object" && r.flags !== null) for (const [k, v] of Object.entries(r.flags as Record<string, unknown>)) if (v === true && k.length <= 60) flags[k] = true;
  const collected = Array.isArray(r.collected) ? [...new Set(r.collected.filter((c): c is string => typeof c === "string" && c.length <= 60))].slice(0, 400) : [];
  const found = Array.isArray(r.found) ? [...new Set(r.found.filter((c): c is string => typeof c === "string" && isItemId(c)))] : [];
  return { version: PROGRESS_VERSION, coins: num(r.coins, MAX_COINS), items: counts(r.items, MAX_STACK), collected, found, caught: counts(r.caught, 9999), flags };
}

/** Every item the game knows, for the pack screen. */
export const ALL_ITEMS = ITEMS;
