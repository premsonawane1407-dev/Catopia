/* eslint-disable react-hooks/refs -- the runner reads the latest screen state through a ref, only when an action happens (never while rendering) */

// The shell's side of world actions: keeps one runner (world-actions.ts) for the life of the game and hands it the latest screen state.
import { useEffect, useMemo, useRef } from "react";
import type { AudioBus } from "../audio/audio-bus";
import type { ActionRequest } from "../player/interactions";
import type { ProgressStore } from "../progress/store";
import type { LoadedMap } from "../world/map/load-map";
import type { WorldFx } from "../world/world-fx";
import { createWorldActions } from "./world-actions";

export interface WorldActionsArgs {
  store: ProgressStore;
  map: LoadedMap;
  fx: WorldFx;
  bus: AudioBus;
  say: (text: string) => void;
  toast: (text: string) => void;
  openShop: (shop: string) => void;
  openEncounter: (id: string) => void;
  /** Whether the game is running (a paused game holds the fishing line still). */
  running: boolean;
}

export function useWorldActions({ store, map, fx, bus, say, toast, openShop, openEncounter, running }: WorldActionsArgs): { onAction: (request: ActionRequest) => void } {
  const live = useRef({ map, bus, say, toast, openShop, openEncounter, running });
  useEffect(() => {
    live.current = { map, bus, say, toast, openShop, openEncounter, running };
  });
  const runner = useMemo(
    () =>
      createWorldActions({
        store,
        fx,
        getMap: () => live.current.map,
        playSound: (name) => live.current.bus.playWorld(name),
        say: (text) => live.current.say(text),
        toast: (text) => live.current.toast(text),
        openShop: (shop) => live.current.openShop(shop),
        openEncounter: (id) => live.current.openEncounter(id),
        isRunning: () => live.current.running,
      }),
    [store, fx],
  );
  useEffect(() => () => runner.dispose(), [runner]);
  return { onAction: runner.onAction };
}
