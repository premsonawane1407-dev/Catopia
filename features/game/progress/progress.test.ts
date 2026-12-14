import { describe, expect, it } from "vitest";
import { applyEffect, describeEffect, holds, pickLine, speak, type DialogueLine } from "./dialogue";
import { BITE_WINDOW, WAIT_MAX, WAIT_MIN, idleFishing, pickCatch, press, stopFishing, tick } from "./fishing";
import { COLLECTION_ITEMS, FISHING_SPOTS, ITEMS, SHOPS, itemInfo } from "./items";
import { MAX_COINS, MAX_STACK, buy, collect, collectionFound, count, earn, give, has, newProgress, parseProgress, recordCatch, sell, setFlag, take } from "./progress";
import { PROGRESS_KEY, createProgressStore, type KeyValueStorage } from "./store";

describe("items and shops", () => {
  it("has unique items, and every shop and fishing spot deals only in items that exist", () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const shop of SHOPS) for (const e of shop.sells) expect(itemInfo(e.item), `${shop.id} sells ${e.item}`).toBeDefined();
    for (const spot of FISHING_SPOTS) for (const c of spot.catches) expect(itemInfo(c.item), `${spot.id} catches ${c.item}`).toBeDefined();
    for (const id of COLLECTION_ITEMS) expect(itemInfo(id), id).toBeDefined();
  });

  it("never sells a fish for less than a coin unless it is junk, and a rod costs more than a day of sardines", () => {
    for (const i of ITEMS.filter((i) => i.kind === "fish" && i.id !== "old-boot")) expect(i.sell, i.id).toBeGreaterThan(0);
    expect(itemInfo("old-boot")!.sell).toBe(0);
    expect(SHOPS[0].sells.find((e) => e.item === "rod")!.price).toBeGreaterThan(itemInfo("sardine")!.sell * 5);
  });
});

describe("the pack", () => {
  it("gives and takes items without going below nothing or above a full stack", () => {
    let p = give(newProgress(), "bait", 3);
    expect(count(p, "bait")).toBe(3);
    expect(take(p, "bait", 4)).toBe(p);
    p = take(p, "bait", 3);
    expect(has(p, "bait")).toBe(false);
    expect(p.items).toEqual({});
    expect(count(give(newProgress(), "bait", 500), "bait")).toBe(MAX_STACK);
    expect(give(newProgress(), "no-such-thing", 1)).toEqual(newProgress());
    expect(give(newProgress(), "bait", -3)).toEqual(newProgress());
  });

  it("does not change the old progress when it makes a new one", () => {
    const before = newProgress();
    give(before, "bait", 2);
    earn(before, 5);
    expect(before).toEqual(newProgress());
  });

  it("picks a thing up from the world once: it goes in the pack, stays in the collection, and cannot be picked up again", () => {
    let p = collect(newProgress(), "shell-1", "shell-scallop");
    expect(count(p, "shell-scallop")).toBe(1);
    expect(p.collected).toEqual(["shell-1"]);
    expect(collectionFound(p)).toBe(1);
    expect(collect(p, "shell-1", "shell-scallop")).toBe(p);
    // Selling it does not lose the collection page.
    p = take(p, "shell-scallop");
    expect(has(p, "shell-scallop")).toBe(false);
    expect(collectionFound(p)).toBe(1);
  });

  it("keeps a fish book of what was caught", () => {
    let p = recordCatch(newProgress(), "sardine");
    p = recordCatch(p, "sardine");
    expect(p.caught).toEqual({ sardine: 2 });
    expect(count(p, "sardine")).toBe(2);
    expect(recordCatch(p, "dragon")).toBe(p);
  });
});

describe("buying and selling", () => {
  const rod = SHOPS[0].sells.find((e) => e.item === "rod")!;
  const bait = SHOPS[0].sells.find((e) => e.item === "bait")!;

  it("takes the coins and hands over the goods, or refuses and changes nothing", () => {
    const poor = earn(newProgress(), 5);
    expect(buy(poor, "fishing-shop", rod)).toEqual({ ok: false, reason: "too-poor" });
    const ok = buy(earn(newProgress(), 30), "fishing-shop", rod);
    expect(ok.ok && ok.progress.coins).toBe(12);
    expect(ok.ok && has(ok.progress, "rod")).toBe(true);
    // A rod is bought once.
    expect(buy(ok.ok ? earn(ok.progress, 30) : newProgress(), "fishing-shop", rod)).toEqual({ ok: false, reason: "full" });
    const baits = buy(earn(newProgress(), 10), "fishing-shop", bait);
    expect(baits.ok && baits.progress.coins).toBe(2);
    expect(baits.ok && count(baits.progress, "bait")).toBe(5);
  });

  it("sells the silver rod only to someone who has the plain one, and a lure to anyone", () => {
    const silver = SHOPS[0].sells.find((e) => e.item === "silver-rod")!;
    const lure = SHOPS[0].sells.find((e) => e.item === "lure")!;
    expect(buy(earn(newProgress(), 100), "fishing-shop", silver)).toEqual({ ok: false, reason: "needs-more" });
    const ok = buy(earn(give(newProgress(), "rod"), 100), "fishing-shop", silver);
    expect(ok.ok && has(ok.progress, "silver-rod")).toBe(true);
    expect(ok.ok && ok.progress.coins).toBe(40);
    const lures = buy(earn(newProgress(), 20), "fishing-shop", lure);
    expect(lures.ok && count(lures.progress, "lure")).toBe(3);
  });

  it("only sells what the shop really offers, at its real price", () => {
    expect(buy(earn(newProgress(), 100), "fishing-shop", { item: "rod", count: 1, price: 1 })).toEqual({ ok: false, reason: "not-for-sale" });
    expect(buy(earn(newProgress(), 100), "nowhere", rod)).toEqual({ ok: false, reason: "not-for-sale" });
  });

  it("buys fish and shells from the cat, and nothing it does not want", () => {
    const p = give(give(give(newProgress(), "sea-bass", 2), "rod", 1), "old-boot", 1);
    const sold = sell(p, "fishing-shop", "sea-bass", 2);
    expect(sold.ok && sold.progress.coins).toBe(10);
    expect(sold.ok && has(sold.progress, "sea-bass")).toBe(false);
    expect(sell(p, "fishing-shop", "sea-bass", 3)).toEqual({ ok: false, reason: "not-enough" });
    expect(sell(p, "fishing-shop", "rod")).toEqual({ ok: false, reason: "not-wanted" });
    expect(sell(p, "fishing-shop", "old-boot")).toEqual({ ok: false, reason: "not-wanted" });
  });

  it("never lets the coins pass the cap", () => {
    expect(earn(earn(newProgress(), MAX_COINS), 5000).coins).toBe(MAX_COINS);
  });
});

describe("saving", () => {
  it("reads back what it wrote, and shrugs off damage and nonsense", () => {
    const p = collect(setFlag(give(earn(newProgress(), 12), "bait", 2), "met-skipper"), "x", "pearl");
    expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(parseProgress(null)).toEqual(newProgress());
    expect(parseProgress("hello")).toEqual(newProgress());
    expect(parseProgress({ version: 99, coins: 5 })).toEqual(newProgress());
    const odd = parseProgress({ version: 1, coins: -5, items: { rod: 3.7, ghost: 4, bait: "lots" }, flags: { ok: true, bad: 1 }, collected: ["a", 4, "a"], found: ["pearl", "ghost"], caught: { sardine: 2 } });
    expect(odd.coins).toBe(0);
    expect(odd.items).toEqual({ rod: 3 });
    expect(odd.flags).toEqual({ ok: true });
    expect(odd.collected).toEqual(["a"]);
    expect(odd.found).toEqual(["pearl"]);
  });

  it("keeps the progress in a store that saves after every change, tells listeners, and loads it again", () => {
    const disk = new Map<string, string>();
    const storage: KeyValueStorage = { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => void disk.set(k, v) };
    const store = createProgressStore(storage);
    let heard = 0;
    const off = store.subscribe(() => heard++);
    store.update((p) => earn(p, 7));
    store.update((p) => give(p, "rod"));
    expect(heard).toBe(2);
    expect(store.saved()).toBe(true);
    expect(JSON.parse(disk.get(PROGRESS_KEY)!).coins).toBe(7);
    // No change, no save, no noise.
    store.update((p) => p);
    expect(heard).toBe(2);
    off();
    store.update((p) => earn(p, 1));
    expect(heard).toBe(2);
    expect(createProgressStore(storage).get().coins).toBe(8);
    store.reset();
    expect(createProgressStore(storage).get()).toEqual(newProgress());
  });

  it("still works with no storage, or storage that throws", () => {
    const none = createProgressStore(null);
    none.update((p) => earn(p, 3));
    expect(none.get().coins).toBe(3);
    expect(none.saved()).toBe(false);
    const broken: KeyValueStorage = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    const store = createProgressStore(broken);
    store.update((p) => earn(p, 4));
    expect(store.get().coins).toBe(4);
    expect(store.saved()).toBe(false);
  });
});

describe("what characters say", () => {
  const lines: DialogueLine[] = [
    { when: { flags: ["done"] }, text: "Thanks again!" },
    { when: { has: [{ item: "sardine", count: 2 }] }, text: "Two fish! Here is the key.", effect: { take: [{ item: "sardine", count: 2 }], give: [{ item: "boat-key" }], coins: 5, setFlags: ["done"] } },
    { when: { notFlags: ["asked"] }, text: "Bring me two sardines.", effect: { setFlags: ["asked"] } },
    { text: "Still hungry." },
  ];

  it("speaks the first line that fits, from the story so far", () => {
    let p = newProgress();
    expect(pickLine(lines, p)?.text).toBe("Bring me two sardines.");
    p = speak(lines, p)!.progress;
    expect(pickLine(lines, p)?.text).toBe("Still hungry.");
    p = give(p, "sardine", 2);
    const said = speak(lines, p)!;
    expect(said.text).toBe("Two fish! Here is the key.");
    expect(said.gift).toBe("+5 coins, Boat key");
    expect(has(said.progress, "boat-key")).toBe(true);
    expect(has(said.progress, "sardine")).toBe(false);
    expect(said.progress.coins).toBe(5);
    expect(pickLine(lines, said.progress)?.text).toBe("Thanks again!");
  });

  it("checks coins, flags and counts, and speaks nothing if no line fits", () => {
    expect(holds(newProgress(), undefined)).toBe(true);
    expect(holds(earn(newProgress(), 3), { coins: 4 })).toBe(false);
    expect(holds(setFlag(newProgress(), "a"), { flags: ["a"], notFlags: ["b"] })).toBe(true);
    expect(pickLine([{ when: { flags: ["nope"] }, text: "x" }], newProgress())).toBeNull();
    expect(speak([], newProgress())).toBeNull();
    expect(applyEffect(newProgress(), undefined)).toEqual(newProgress());
    expect(describeEffect({ give: [{ item: "bait", count: 3 }] })).toBe("3 Bait");
  });
});

describe("fishing", () => {
  const seq = (...values: number[]) => {
    let i = 0;
    return () => values[Math.min(i++, values.length - 1)];
  };

  it("casts, waits for a nibble, and reels in what was caught when the float dips", () => {
    let s = idleFishing("pier");
    let r = press(s, seq(0));
    expect(r.event).toEqual({ kind: "cast" });
    s = r.state;
    expect(s.phase).toBe("waiting");
    expect(s.biteAfter).toBeCloseTo(WAIT_MIN, 9);
    // Nothing happens until the wait is over.
    let t = tick(s, WAIT_MIN - 0.1);
    expect(t.event).toEqual({ kind: "none" });
    t = tick(t.state, 0.2);
    expect(t.event).toEqual({ kind: "nibble" });
    expect(t.state.phase).toBe("bite");
    r = press(t.state, seq(0));
    expect(r.event).toEqual({ kind: "caught", item: "sardine" });
    expect(r.state.phase).toBe("idle");
  });

  it("loses the fish if the press comes too early, or too late", () => {
    const cast = press(idleFishing(), seq(0.5)).state;
    expect(press(cast, seq(0)).event).toEqual({ kind: "early" });
    const bite = tick(cast, WAIT_MAX).state;
    expect(bite.phase).toBe("bite");
    const late = tick(bite, BITE_WINDOW + 0.01);
    expect(late.event).toEqual({ kind: "missed" });
    expect(late.state.phase).toBe("idle");
    expect(tick(late.state, 5).event).toEqual({ kind: "none" });
    expect(stopFishing(cast).phase).toBe("idle");
  });

  it("waits longer or shorter by the roll, never outside the range", () => {
    for (const roll of [0, 0.3, 0.999]) {
      const s = press(idleFishing(), () => roll).state;
      expect(s.biteAfter).toBeGreaterThanOrEqual(WAIT_MIN);
      expect(s.biteAfter).toBeLessThanOrEqual(WAIT_MAX);
    }
  });

  it("picks the catch by weight, with the rare fish rare", () => {
    const counts: Record<string, number> = {};
    let a = 12345;
    const rand = () => {
      a = (a * 1664525 + 1013904223) % 4294967296;
      return a / 4294967296;
    };
    for (let i = 0; i < 6000; i++) {
      const fish = pickCatch("pier", rand);
      counts[fish] = (counts[fish] ?? 0) + 1;
    }
    expect(counts.sardine).toBeGreaterThan(counts["sea-bass"]);
    expect(counts.moonfish).toBeGreaterThan(0);
    expect(counts.moonfish).toBeLessThan(counts.sardine / 5);
    expect(pickCatch("nowhere", rand)).toBe("old-boot");
  });
});

describe("the store keeps what did not change as the very same objects", () => {
  const memory = (): KeyValueStorage => {
    const data = new Map<string, string>();
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  };

  it("an unrelated change leaves the parts the world is keyed on untouched (so the world is not rebuilt for a coin or a story flag)", () => {
    const store = createProgressStore(memory());
    store.update((p) => collect(p, "shell-1", "shell-scallop"));
    const before = store.get();
    store.update((p) => setFlag(p, "kitten-awake"));
    const after = store.get();
    expect(after).not.toBe(before);
    expect(after.flags).toEqual({ "kitten-awake": true });
    expect(after.collected).toBe(before.collected);
    expect(after.found).toBe(before.found);
    expect(after.items).toBe(before.items);
    store.update((p) => earn(p, 5));
    expect(store.get().collected).toBe(before.collected);
    expect(store.get().flags).toBe(after.flags);
  });

  it("a part that did change is a new object, with the right contents", () => {
    const store = createProgressStore(memory());
    const first = store.get();
    store.update((p) => collect(p, "shell-1", "shell-scallop"));
    expect(store.get().collected).not.toBe(first.collected);
    expect(store.get().collected).toEqual(["shell-1"]);
    store.update((p) => collect(p, "shell-2", "shell-scallop"));
    expect(store.get().collected).toEqual(["shell-1", "shell-2"]);
  });

  it("a change that changes nothing does nothing at all", () => {
    const store = createProgressStore(memory());
    store.update((p) => setFlag(p, "x"));
    const before = store.get();
    store.update((p) => setFlag(p, "x"));
    expect(store.get()).toBe(before);
  });
});
