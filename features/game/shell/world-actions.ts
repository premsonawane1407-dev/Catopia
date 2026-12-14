// What happens when the cat asks for an action (pick something up, talk, shop, fish, ride, feed): changes to the player's progress, to
// the world's effects (the fishing line, the crumbs, a boat ride) and to the screen's words and sounds. No React here, so it can be
// tested with a fake clock; use-world-actions.ts wraps it for the shell. The rules themselves are in progress/ (pure and tested).
import type { ActionRequest } from "../player/interactions";
import { speak } from "../progress/dialogue";
import { PLAIN_ROD, SILVER_ROD, idleFishing, press, stopFishing, tick, type FishingState, type Rand } from "../progress/fishing";
import { itemInfo } from "../progress/items";
import { collect, count, has, recordCatch, take } from "../progress/progress";
import type { ProgressStore } from "../progress/store";
import type { WorldSoundName } from "../audio/world-sounds";
import type { LoadedMap } from "../world/map/load-map";
import type { WorldFx } from "../world/world-fx";

export interface WorldActionDeps {
  store: ProgressStore;
  /** The region being played (read when an action needs it). */
  getMap: () => LoadedMap;
  fx: WorldFx;
  playSound: (name: WorldSoundName) => void;
  /** Words on the screen for a few seconds, and a short toast. */
  say: (text: string) => void;
  toast: (text: string) => void;
  openShop: (shop: string) => void;
  /** Starts a story encounter (the shell takes over the screen). */
  openEncounter: (id: string) => void;
  /** Whether the game is running (a paused game holds the fishing line still). */
  isRunning: () => boolean;
  rand?: Rand;
  /** The clock and the repeating timer, injectable for tests. */
  now?: () => number;
  setInterval?: (fn: () => void, ms: number) => number;
  clearInterval?: (id: number) => void;
}

export interface WorldActions {
  onAction(request: ActionRequest): void;
  /** Puts the rod away and stops the clock. */
  dispose(): void;
}

export function createWorldActions(deps: WorldActionDeps): WorldActions {
  const { store, fx } = deps;
  const rand = deps.rand ?? Math.random;
  const now = deps.now ?? (() => performance.now());
  const setTimer = deps.setInterval ?? ((fn, ms) => window.setInterval(fn, ms));
  const clearTimer = deps.clearInterval ?? ((id) => window.clearInterval(id));
  let fishing: FishingState | null = null;
  let timer: number | undefined;

  const endFishing = () => {
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
    if (fishing) fishing = stopFishing(fishing);
    fx.fishing.active = false;
    fx.fishing.phase = "idle";
  };

  // The fishing clock: the float waits, a fish nibbles, and the nibble does not wait for ever.
  const startTicker = () => {
    if (timer !== undefined) return;
    let last = now();
    timer = setTimer(() => {
      const t = now();
      const dt = Math.min(0.2, (t - last) / 1000);
      last = t;
      if (!fishing || !deps.isRunning()) return;
      const r = tick(fishing, dt);
      fishing = r.state;
      fx.fishing.phase = r.state.phase;
      if (r.event.kind === "nibble") {
        deps.playSound("bite");
        deps.say("A bite! Press the action button now!");
      } else if (r.event.kind === "missed") {
        deps.playSound("miss");
        deps.say("It got away. Press to cast again.");
      }
    }, 50);
  };

  const onAction = (request: ActionRequest) => {
    const { action } = request;
    if (request.phase === "stop") {
      if (action.kind === "fish") endFishing();
      return;
    }
    switch (action.kind) {
      case "collect": {
        const spec = deps.getMap().coast.collectibles.find((c) => c.id === action.id);
        if (!spec) return;
        store.update((p) => collect(p, spec.id, spec.item, spec.coins ?? 0));
        deps.playSound("pickup");
        deps.toast(`Found: ${itemInfo(spec.item)?.name ?? spec.item}${spec.coins ? ` and ${spec.coins} coins` : ""}`);
        return;
      }
      case "talk": {
        const said = speak(action.dialogue, store.get());
        if (!said) return;
        store.set(said.progress);
        deps.say(said.text);
        if (said.gift) {
          deps.toast(said.gift);
          deps.playSound(said.gift.includes("coins") ? "coin" : "pickup");
        }
        return;
      }
      case "shop":
        deps.playSound("door");
        deps.openShop(action.shop);
        return;
      case "encounter":
        deps.openEncounter(action.id);
        return;
      case "fish": {
        const p = store.get();
        if (!has(p, "rod")) {
          deps.say("You need a fishing rod first. Marlin sells them in the village.");
          return;
        }
        if (request.phase === "start") {
          fishing = idleFishing(action.spot);
          fx.fishing.active = true;
          fx.fishing.phase = "idle";
          fx.fishing.spot = action.spot;
          fx.fishing.from = [request.at.x, 0, request.at.z];
          fx.fishing.to = [action.cast.x, action.cast.z];
          startTicker();
          deps.say(count(p, "bait") + count(p, "lure") > 0 ? "Press the action button to cast your line." : "You have no bait. Marlin sells it in the village.");
          return;
        }
        const s = fishing ?? idleFishing(action.spot);
        if (s.phase === "idle" && count(p, "bait") + count(p, "lure") <= 0) {
          deps.say("You have no bait. Marlin sells it in the village.");
          return;
        }
        // A glow lure, if there is one, goes on the line instead of bait; the silver rod brings the fish sooner and keeps the float down longer.
        const useLure = s.phase === "idle" && count(p, "lure") > 0;
        const result = press(s, rand, has(p, "silver-rod") ? SILVER_ROD : PLAIN_ROD, useLure);
        fishing = result.state;
        fx.fishing.active = true;
        fx.fishing.phase = result.state.phase;
        startTicker();
        if (result.event.kind === "cast") {
          store.update((q) => take(q, useLure ? "lure" : "bait"));
          fx.fishing.castAt = now();
          fx.fishing.reel = null;
          deps.playSound("cast");
          deps.say(useLure ? "The lure glows under the water. Waiting for a nibble..." : "Waiting for a nibble...");
        } else if (result.event.kind === "early") {
          deps.playSound("miss");
          deps.say("Too soon! The fish slipped away.");
        } else if (result.event.kind === "caught") {
          const item = result.event.item;
          store.update((q) => recordCatch(q, item));
          fx.fishing.reel = { at: now(), item };
          deps.playSound("catch");
          const info = itemInfo(item);
          deps.toast(`Caught: ${info?.name ?? item}!`);
          deps.say(item === "old-boot" ? "An old boot. Somebody will want it back, surely." : item === "moonfish" ? "A moonfish, glowing pale. A rare catch!" : `${info?.about ?? ""} Press to cast again.`);
        }
        return;
      }
      case "ride": {
        if (!has(store.get(), "boat-key")) {
          deps.say("The rowboat is locked. Skipper Salem has the key.");
          return;
        }
        fx.rideRequest = { boat: action.boat, bounds: action.bounds, returnTo: request.at };
        deps.playSound("unlock");
        deps.say("Off we go! Steer with the arrow keys, the stick or a touch. Press the action button by the pier to tie up.");
        return;
      }
      case "feed": {
        if (!has(store.get(), "crumbs")) {
          deps.say("You have no crumbs. Marlin sells a little bag in the village.");
          return;
        }
        store.update((q) => take(q, "crumbs"));
        fx.crumbs = { x: request.at.x, z: request.at.z, at: now() };
        deps.playSound("crumbs");
        deps.playSound("gulls");
        deps.toast("Scattered a few crumbs");
        return;
      }
    }
  };

  return { onAction, dispose: endFishing };
}
