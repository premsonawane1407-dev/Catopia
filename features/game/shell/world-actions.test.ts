import { describe, expect, it } from "vitest";
import type { Action, ActionRequest } from "../player/interactions";
import type { WorldSoundName } from "../audio/world-sounds";
import { BITE_WINDOW, SILVER_ROD, WAIT_MAX, WAIT_MIN } from "../progress/fishing";
import { count, give, has } from "../progress/progress";
import { createProgressStore } from "../progress/store";
import { regionMap } from "../world/map/regions";
import { createWorldFx } from "../world/world-fx";
import { createWorldActions } from "./world-actions";

/** A runner with a fake clock, a fake repeating timer and everything it says and plays written down. */
function setup(seed = 0.5) {
  const store = createProgressStore(null);
  const fx = createWorldFx();
  const said: string[] = [];
  const toasts: string[] = [];
  const sounds: WorldSoundName[] = [];
  const shops: string[] = [];
  const encounters: string[] = [];
  let time = 0;
  let tickFn: (() => void) | null = null;
  let running = true;
  const actions = createWorldActions({
    store,
    fx,
    getMap: () => regionMap("meowshore-beach"),
    playSound: (n) => sounds.push(n),
    say: (t) => said.push(t),
    toast: (t) => toasts.push(t),
    openShop: (s) => shops.push(s),
    openEncounter: (id) => encounters.push(id),
    isRunning: () => running,
    rand: () => seed,
    now: () => time,
    setInterval: (fn) => {
      tickFn = fn;
      return 1;
    },
    clearInterval: () => {
      tickFn = null;
    },
  });
  /** Lets `seconds` of game time pass, in the 50 ms steps the real timer would take. */
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      time += 50;
      tickFn?.();
    }
  };
  const ask = (action: Action, phase: ActionRequest["phase"] = "start", id = "x"): void => actions.onAction({ id, action, at: { x: 22, z: -21 }, phase });
  return { store, fx, said, toasts, sounds, shops, encounters, actions, wait, ask, pause: (v: boolean) => (running = !v), ticking: () => tickFn !== null };
}

const fish: Action = { kind: "fish", spot: "pier", cast: { x: 22, z: -25 } };

describe("a story encounter", () => {
  it("is started by the action and by nothing else, and changes no progress on its own", () => {
    const w = setup();
    const before = JSON.stringify(w.store.get());
    w.ask({ kind: "encounter", id: "act1-rebirth" });
    expect(w.encounters).toEqual(["act1-rebirth"]);
    expect(JSON.stringify(w.store.get())).toBe(before);
    // (the shell sets the completion flag only when the act is played to its end)
    w.ask({ kind: "encounter", id: "act1-rebirth" }, "stop");
    expect(w.encounters).toHaveLength(1);
  });
});

describe("picking things up", () => {
  it("puts a thing in the pack and tells the player, once", () => {
    const w = setup();
    w.ask({ kind: "collect", id: "shell-1" });
    expect(has(w.store.get(), "shell-scallop")).toBe(true);
    expect(w.store.get().collected).toContain("shell-1");
    expect(w.toasts).toEqual(["Found: Scallop shell"]);
    expect(w.sounds).toEqual(["pickup"]);
    // The same thing cannot be taken twice.
    w.ask({ kind: "collect", id: "shell-1" });
    expect(count(w.store.get(), "shell-scallop")).toBe(1);
  });

  it("hands over coins that come with a find, and ignores something that is not there", () => {
    const w = setup();
    w.ask({ kind: "collect", id: "chest-1" });
    expect(w.store.get().coins).toBe(6);
    expect(w.toasts[0]).toContain("6 coins");
    const before = w.store.get();
    w.ask({ kind: "collect", id: "no-such-thing" });
    expect(w.store.get()).toBe(before);
  });
});

describe("talking", () => {
  const pip = regionMap("meowshore-beach").interactables.find((i) => i.id === "talk-pip")!.action!;

  it("speaks the line that fits the story and gives what the line gives", () => {
    const w = setup();
    w.ask(pip);
    expect(w.said[0]).toContain("collecting shells");
    for (const id of ["shell-1", "shell-2", "shell-3", "shell-4"]) w.ask({ kind: "collect", id });
    w.ask(pip);
    expect(w.said[w.said.length - 1]).toContain("Four shells");
    expect(has(w.store.get(), "shell-charm")).toBe(true);
    expect(w.store.get().coins).toBe(12);
    expect(count(w.store.get(), "shell-scallop") + count(w.store.get(), "shell-spiral") + count(w.store.get(), "shell-pearly") + count(w.store.get(), "shell-cone")).toBe(0);
    expect(w.toasts.some((t) => t.includes("+12 coins"))).toBe(true);
    expect(w.sounds).toContain("coin");
    w.ask(pip);
    expect(w.said[w.said.length - 1]).toContain("Thank you again");
  });
});

describe("the shop and the gulls and the boat", () => {
  it("opens the shop it is asked for", () => {
    const w = setup();
    w.ask({ kind: "shop", shop: "fishing-shop" });
    expect(w.shops).toEqual(["fishing-shop"]);
  });

  it("scatters crumbs for the gulls only if there are crumbs, using one", () => {
    const w = setup();
    w.ask({ kind: "feed" });
    expect(w.fx.crumbs).toBeNull();
    expect(w.said[0]).toContain("no crumbs");
    w.store.update((p) => give(p, "crumbs", 2));
    w.ask({ kind: "feed" });
    expect(w.fx.crumbs).toMatchObject({ x: 22, z: -21 });
    expect(count(w.store.get(), "crumbs")).toBe(1);
    expect(w.sounds).toEqual(expect.arrayContaining(["crumbs", "gulls"]));
  });

  it("puts the cat in the rowboat only with the boat key, and remembers where to put it back", () => {
    const w = setup();
    const ride: Action = { kind: "ride", boat: "skipper-boat", bounds: { minX: -36, maxX: 45, minZ: -34, maxZ: -6 } };
    w.ask(ride);
    expect(w.fx.rideRequest).toBeNull();
    expect(w.said[0]).toContain("locked");
    w.store.update((p) => give(p, "boat-key"));
    w.ask(ride);
    expect(w.fx.rideRequest).toMatchObject({ boat: "skipper-boat", bounds: { minX: -36 }, returnTo: { x: 22, z: -21 } });
    expect(w.sounds).toContain("unlock");
  });
});

describe("fishing", () => {
  it("needs a rod, and then bait to cast", () => {
    const w = setup();
    w.ask(fish);
    expect(w.said[0]).toContain("rod");
    expect(w.fx.fishing.active).toBe(false);
    w.store.update((p) => give(p, "rod"));
    w.ask(fish);
    expect(w.fx.fishing.active).toBe(true);
    expect(w.said[w.said.length - 1]).toContain("no bait");
    w.ask(fish, "again");
    expect(w.said[w.said.length - 1]).toContain("no bait");
    expect(w.fx.fishing.phase).toBe("idle");
  });

  it("casts (using a bit of bait), waits for a nibble, and reels in a fish when the player presses in time", () => {
    const w = setup(0.0);
    w.store.update((p) => give(give(p, "rod"), "bait", 2));
    w.ask(fish);
    expect(w.fx.fishing).toMatchObject({ active: true, phase: "idle", to: [22, -25], spot: "pier" });
    expect(w.ticking()).toBe(true);
    w.ask(fish, "again");
    expect(w.fx.fishing.phase).toBe("waiting");
    expect(count(w.store.get(), "bait")).toBe(1);
    expect(w.sounds).toContain("cast");
    w.wait(WAIT_MIN + 0.1);
    expect(w.fx.fishing.phase).toBe("bite");
    expect(w.sounds).toContain("bite");
    expect(w.said[w.said.length - 1]).toContain("A bite");
    w.ask(fish, "again");
    expect(w.fx.fishing.phase).toBe("idle");
    expect(count(w.store.get(), "sardine")).toBe(1);
    expect(w.store.get().caught.sardine).toBe(1);
    expect(w.toasts[w.toasts.length - 1]).toBe("Caught: Sardine!");
    expect(w.sounds).toContain("catch");
    // The catch is reeled in on screen: the effect names it and when it was hooked.
    expect(w.fx.fishing.reel).toMatchObject({ item: "sardine" });
  });

  it("flies the cast out (the effect holds when it was cast) and clears the last catch from the screen", () => {
    const w = setup(0.0);
    w.store.update((p) => give(give(p, "rod"), "bait", 2));
    w.ask(fish);
    w.ask(fish, "again");
    const castAt = w.fx.fishing.castAt;
    expect(castAt).toBeGreaterThanOrEqual(0);
    w.wait(WAIT_MIN + 0.1);
    w.ask(fish, "again");
    expect(w.fx.fishing.reel).not.toBeNull();
    w.ask(fish, "again");
    expect(w.fx.fishing.reel).toBeNull();
    expect(w.fx.fishing.castAt).toBeGreaterThanOrEqual(castAt);
  });

  it("puts a glow lure on the line instead of bait, and the lure brings a rare fish and never an old boot", () => {
    const w = setup(0.99);
    w.store.update((p) => give(give(give(p, "rod"), "bait", 1), "lure", 1));
    w.ask(fish);
    w.ask(fish, "again");
    expect(count(w.store.get(), "lure")).toBe(0);
    expect(count(w.store.get(), "bait")).toBe(1);
    expect(w.said[w.said.length - 1]).toContain("lure");
    w.wait(WAIT_MAX + 0.2);
    w.ask(fish, "again");
    // A roll at the very end of the table would be an old boot without a lure.
    expect(w.store.get().caught["old-boot"]).toBeUndefined();
    expect(Object.keys(w.store.get().caught)).toHaveLength(1);
  });

  it("lets a player fish with only a lure, no bait", () => {
    const w = setup(0.0);
    w.store.update((p) => give(give(p, "rod"), "lure", 1));
    w.ask(fish);
    expect(w.said[w.said.length - 1]).toContain("Press the action button to cast");
    w.ask(fish, "again");
    expect(w.fx.fishing.phase).toBe("waiting");
  });

  it("brings the fish sooner and keeps the float down longer with the silver rod", () => {
    const plain = setup(0.0);
    plain.store.update((p) => give(give(p, "rod"), "bait", 2));
    plain.ask(fish);
    plain.ask(fish, "again");
    plain.wait(WAIT_MIN * SILVER_ROD.waitScale + 0.1);
    expect(plain.fx.fishing.phase).toBe("waiting");
    const silver = setup(0.0);
    silver.store.update((p) => give(give(give(p, "rod"), "silver-rod"), "bait", 2));
    silver.ask(fish);
    silver.ask(fish, "again");
    silver.wait(WAIT_MIN * SILVER_ROD.waitScale + 0.1);
    expect(silver.fx.fishing.phase).toBe("bite");
    // The nibble is still there after a plain rod's window would have closed.
    silver.wait(BITE_WINDOW + 0.1);
    expect(silver.fx.fishing.phase).toBe("bite");
    silver.wait(SILVER_ROD.biteWindow);
    expect(silver.fx.fishing.phase).toBe("idle");
  });

  it("loses the fish if the press is too early or too late, and never takes the line out of a paused game", () => {
    const w = setup(0.9);
    w.store.update((p) => give(give(p, "rod"), "bait", 3));
    w.ask(fish);
    w.ask(fish, "again");
    // Too early.
    w.wait(0.5);
    w.ask(fish, "again");
    expect(w.said[w.said.length - 1]).toContain("Too soon");
    expect(w.fx.fishing.phase).toBe("idle");
    // Too late: the nibble comes and goes while nobody presses.
    w.ask(fish, "again");
    w.wait(WAIT_MAX + 0.2);
    expect(w.fx.fishing.phase).toBe("bite");
    w.wait(BITE_WINDOW + 0.2);
    expect(w.fx.fishing.phase).toBe("idle");
    expect(w.said[w.said.length - 1]).toContain("got away");
    // A paused game holds the clock still.
    w.ask(fish, "again");
    w.pause(true);
    w.wait(WAIT_MAX * 2);
    expect(w.fx.fishing.phase).toBe("waiting");
    w.pause(false);
    w.wait(WAIT_MAX + 0.2);
    expect(w.fx.fishing.phase).toBe("bite");
  });

  it("puts the rod away when the cat gets up", () => {
    const w = setup(0.0);
    w.store.update((p) => give(give(p, "rod"), "bait", 1));
    w.ask(fish);
    w.ask(fish, "again");
    expect(w.fx.fishing.active).toBe(true);
    w.ask(fish, "stop");
    expect(w.fx.fishing).toMatchObject({ active: false, phase: "idle" });
    expect(w.ticking()).toBe(false);
  });
});
