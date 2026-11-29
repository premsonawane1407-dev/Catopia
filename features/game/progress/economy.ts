// How the coins add up. A pure model of fishing for a patient player, so the prices and the odds can be judged with numbers (and
// kept judged: the tests hold them to the targets below) instead of guessed. It follows the real rules in fishing.ts and items.ts.
import { PLAIN_ROD, SILVER_ROD, WAIT_MAX, WAIT_MIN, pickCatch, type Gear, type Rand } from "./fishing";
import { itemInfo, shopInfo } from "./items";

/** Seconds a cast costs besides the wait for the nibble: the cast itself, the reaction to the float dipping, and the reel-in. */
export const CAST_SECONDS = 0.6;
export const REACTION_SECONDS = 0.5;
export const REEL_SECONDS = 1.9;

export interface Outcome {
  casts: number;
  /** Coins from selling everything caught, before the cost of bait. */
  income: number;
  /** Coins spent on bait or lures. */
  cost: number;
  /** Game seconds the casts took. */
  seconds: number;
  rare: number;
  junk: number;
}

/** The price of one bait, from what the shop charges for a stack. */
export function unitPrice(item: string, shop = "fishing-shop"): number {
  const e = shopInfo(shop)?.sells.find((x) => x.item === item);
  return e ? e.price / e.count : 0;
}

/** Fishing `casts` times with a gear and a choice of bait: what comes of it. Every nibble is answered in time. */
export function simulate(casts: number, rand: Rand, spot = "pier", gear: Gear = PLAIN_ROD, lure = false): Outcome {
  const out: Outcome = { casts, income: 0, cost: 0, seconds: 0, rare: 0, junk: 0 };
  const perCast = lure ? unitPrice("lure") : unitPrice("bait");
  for (let i = 0; i < casts; i++) {
    out.cost += perCast;
    out.seconds += CAST_SECONDS + (WAIT_MIN + rand() * (WAIT_MAX - WAIT_MIN)) * gear.waitScale + REACTION_SECONDS + REEL_SECONDS;
    const fish = pickCatch(spot, rand, lure);
    const info = itemInfo(fish);
    out.income += info?.sell ?? 0;
    if ((info?.sell ?? 0) >= 15) out.rare++;
    if (info?.kind === "junk") out.junk++;
  }
  return out;
}

/** Coins earned per minute of fishing, after the bait, on average over many casts. */
export function netPerMinute(o: Outcome): number {
  return ((o.income - o.cost) / o.seconds) * 60;
}

/** The odds in closed form (no dice): the average coins from selling one catch, and the chance of a rare one. */
export function expectedCatch(spot = "pier", lure = false): { coins: number; rare: number; junk: number } {
  const total = (() => {
    let t = 0;
    let coins = 0;
    let rare = 0;
    let junk = 0;
    // Run the real picker over a fine grid of rolls: it is a step function of the roll, so this is exact to the grid.
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const fish = pickCatch(spot, () => (i + 0.5) / N, lure);
      const info = itemInfo(fish);
      coins += info?.sell ?? 0;
      if ((info?.sell ?? 0) >= 15) rare++;
      if (info?.kind === "junk") junk++;
      t++;
    }
    return { coins: coins / t, rare: rare / t, junk: junk / t };
  })();
  return total;
}

export { SILVER_ROD };
