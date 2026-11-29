import { describe, expect, it } from "vitest";
import { CAST_SECONDS, REACTION_SECONDS, REEL_SECONDS, expectedCatch, netPerMinute, simulate, unitPrice } from "./economy";
import { BITE_WINDOW, LURE_LUCK, PLAIN_ROD, SILVER_ROD, WAIT_MAX, WAIT_MIN, pickCatch } from "./fishing";
import { FISHING_SPOTS, SHOPS, itemInfo } from "./items";
import { REEL_SECONDS as REEL_ON_SCREEN } from "../world/world-fx";

/** A repeatable stream of random numbers. */
const dice = (seed: number) => {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
};

describe("how the coins add up (the targets the prices and odds are held to)", () => {
  const plain = simulate(6000, dice(11), "pier", PLAIN_ROD);
  const silver = simulate(6000, dice(12), "pier", SILVER_ROD);

  it("pays a plain rod about a coin every four or five seconds after the bait: patient fishing is a living, not a fortune", () => {
    expect(netPerMinute(plain)).toBeGreaterThan(10);
    expect(netPerMinute(plain)).toBeLessThan(18);
    // A cast and its catch take a few seconds, not a few minutes.
    expect(plain.seconds / plain.casts).toBeGreaterThan(5);
    expect(plain.seconds / plain.casts).toBeLessThan(9);
  });

  it("makes the silver rod worth saving for: noticeably faster, paying its price back in a quarter of an hour of fishing", () => {
    const gain = netPerMinute(silver) - netPerMinute(plain);
    expect(netPerMinute(silver) / netPerMinute(plain)).toBeGreaterThan(1.2);
    expect(netPerMinute(silver) / netPerMinute(plain)).toBeLessThan(1.6);
    const price = SHOPS[0].sells.find((e) => e.item === "silver-rod")!.price;
    expect(price / gain).toBeGreaterThan(8);
    expect(price / gain).toBeLessThan(25);
    // It also gives more time to react, so it is kinder.
    expect(SILVER_ROD.biteWindow).toBeGreaterThan(PLAIN_ROD.biteWindow);
  });

  it("lets a first rod be bought from what lies on the beach, and a starter's bait pays for itself within a few casts", () => {
    const rod = SHOPS[0].sells.find((e) => e.item === "rod")!;
    expect(rod.price).toBeLessThan(netPerMinute(plain) * 2);
    const baitCast = unitPrice("bait");
    expect(expectedCatch("pier", false).coins).toBeGreaterThan(baitCast * 1.5);
  });

  it("keeps the rare fish rare, and a lure's price honest: it costs more than it earns on a plain rod, and about breaks even on the silver one", () => {
    const rare = expectedCatch("pier", false).rare;
    expect(rare).toBeGreaterThan(0.02);
    expect(rare).toBeLessThan(0.06);
    const lured = expectedCatch("pier", true);
    expect(lured.rare).toBeGreaterThan(rare * 3);
    expect(lured.rare).toBeLessThan(0.2);
    expect(lured.junk).toBe(0);
    const luredPlain = simulate(6000, dice(13), "pier", PLAIN_ROD, true);
    expect(netPerMinute(luredPlain)).toBeLessThan(netPerMinute(plain));
    const luredSilver = simulate(6000, dice(14), "pier", SILVER_ROD, true);
    expect(netPerMinute(luredSilver)).toBeGreaterThan(-3);
    expect(netPerMinute(luredSilver)).toBeLessThan(netPerMinute(silver));
  });

  it("makes both spots worth fishing, the rocks a little leaner than the pier", () => {
    const rocks = simulate(6000, dice(15), "rocks", PLAIN_ROD);
    expect(netPerMinute(rocks)).toBeGreaterThan(8);
    expect(netPerMinute(rocks)).toBeLessThan(netPerMinute(plain));
    for (const spot of FISHING_SPOTS) expect(expectedCatch(spot.id, false).coins, spot.id).toBeGreaterThan(unitPrice("bait"));
  });

  it("always leaves a moment to react, never makes the player wait over a quarter of a minute, and matches the reel-in on screen", () => {
    expect(BITE_WINDOW).toBeGreaterThanOrEqual(1);
    expect(WAIT_MAX * 1).toBeLessThan(8);
    expect(WAIT_MIN).toBeGreaterThan(1.5);
    expect(CAST_SECONDS + REACTION_SECONDS + REEL_SECONDS).toBeLessThan(4);
    expect(REEL_SECONDS).toBe(REEL_ON_SCREEN);
  });

  it("makes every sale price a whole number of coins, and a rare fish worth a handful of sardines", () => {
    for (const i of ["sardine", "mackerel", "sea-bass", "moonfish", "rock-goby"]) expect(Number.isInteger(itemInfo(i)!.sell), i).toBe(true);
    expect(itemInfo("moonfish")!.sell).toBeGreaterThanOrEqual(itemInfo("sardine")!.sell * 5);
  });

  it("holds the lure's luck steady", () => {
    expect(LURE_LUCK).toBe(4);
    // With a lure the pier's rare fish is picked by a roll that would otherwise give a mackerel.
    let rare = 0;
    for (let i = 0; i < 100; i++) if (pickCatch("pier", () => (i + 0.5) / 100, true) === "moonfish") rare++;
    let plain100 = 0;
    for (let i = 0; i < 100; i++) if (pickCatch("pier", () => (i + 0.5) / 100, false) === "moonfish") plain100++;
    expect(rare).toBeGreaterThan(plain100 * 3);
  });
});
