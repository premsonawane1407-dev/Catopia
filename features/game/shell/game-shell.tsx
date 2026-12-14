"use client";

// The game shell: decides what is on screen (loading, "press to begin", playing, paused, or a friendly
// problem screen), owns the settings, the quality governor and the audio, and mounts the 3D canvas only
// while it is needed. The screen-by-screen rules live in shell-state.ts; this file wires them to the world.
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { createAudioBus } from "../audio/audio-bus";
import { benchFrames, frameFingerprint } from "../debug/bench";
import { perfStore } from "../debug/perf-store";
import { PerfOverlay } from "../debug/perf-overlay";
import { supportsWebGL } from "../capability/webgl";
import { coatById } from "../cat/coat";
import { DEFAULT_LOOK, type CatLook } from "../cat/model";
import { createInputHub } from "../player/input-hub";
import type { Device } from "../player/input-map";
import type { Interactable } from "../player/interactions";
import { createGovernor } from "../quality/auto-tier";
import { isNarrowPortrait } from "../quality/pixel-grid";
import { initialTier, type TierName } from "../quality/tiers";
import { GameCanvas } from "../render/game-canvas";
import { HOUR_OF, createClock, phaseName } from "../render/day-clock";
import { isTimeOfDay } from "../render/time-presets";
import { resolveMotion, type GameSettings } from "../settings/settings";
import { useGameSettings } from "../settings/use-game-settings";
import { drawCatTextures, loadGameAssets, type GameAssets } from "../world/game-assets";
import type { PlayerDebug } from "../world/player-rig";
import { FOOT_LOCK_DEFAULT } from "../player/cat-state";
import { Caption, EmoteBar, InteractionPrompt, JumpButton, PromptAnnouncer, RunButton, TouchLayer, Toast } from "./controls";
import { EMOTES } from "../cat/clips";
import { PauseMenu } from "./pause-menu";
import { hasCanvas, initialShellState, loopRunning, shellReducer } from "./shell-state";
import { COMMUNITY_HREF, LoadingScreen, PauseButton, ProblemScreen, RotateScreen } from "./screens";
import { START_REGION, isRegionId, regionMap } from "../world/map/regions";
import { heightAt } from "../world/map/terrain";
import type { Travel } from "../player/interactions";
import { coarsenessFor } from "../quality/scene-detail";
import { SHOPS, shopInfo, type ShopEntry } from "../progress/items";
import { buy, sell, type Progress } from "../progress/progress";
import { createProgressStore, useProgress } from "../progress/store";
import { createWorldFx, setWorldFlags } from "../world/world-fx";
import { useWorldActions } from "./use-world-actions";
import { CoinChip, PackPanel, ShopPanel, tradeMessage } from "./world-panels";
import { usePrefersReducedMotion } from "./use-reduced-motion";
import { useViewport } from "./use-viewport";
import { DestinationDialog, StartMenu } from "./start-menu";
import { setFlag } from "../progress/progress";

// Act I: Rebirth is a whole second scene (its own hall, the void, the fight), so it is fetched only when the throne is used.
const Act1Experience = dynamic(() => import("../encounter/scene/act1/act1-lab").then((m) => m.Act1Experience), { ssr: false });
/** The encounters the map can start, and the flag each sets when it has been played to its end. */
const ENCOUNTER_COMPLETE_FLAG: Record<string, string> = { "act1-rebirth": "act1-rebirth-complete" };
import "./game.css";

/** A first guess at quality before any frame has been measured; the governor corrects it from there. */
function detectTier(): TierName {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return initialTier({ isTouch: window.matchMedia("(pointer: coarse)").matches, cores: nav.hardwareConcurrency ?? 0, memoryGb: nav.deviceMemory });
}

/** Development only: /play?webgl=off pretends the browser has no WebGL, to try the fallback screen. */
function forcedNoWebGL(): boolean {
  return process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).get("webgl") === "off";
}

/** How long "Leave the street" waits, so its little sound can be heard before the page changes. */
const LEAVE_DELAY_MS = 180;

export default function GameShell() {
  const router = useRouter();
  const [shell, dispatch] = useReducer(shellReducer, initialShellState);
  const [settings, updateSettings] = useGameSettings();
  const viewport = useViewport();
  const systemReduced = usePrefersReducedMotion();
  const motion = resolveMotion(settings.motion, systemReduced) === "full";

  const [assets, setAssets] = useState<GameAssets | null>(null);
  const [progress, setProgress] = useState(0);
  const [bus] = useState(() => createAudioBus());
  const [autoTier, setAutoTier] = useState<TierName>(detectTier);
  const [governor] = useState(() => createGovernor(autoTier));
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const [perfRequested] = useState(() => new URLSearchParams(window.location.search).has("perf"));
  const leaveTimer = useRef<number | undefined>(undefined);

  // Steering, and what the cat is standing next to.
  const [hub] = useState(() => createInputHub());
  const [device, setDevice] = useState<Device>(() => hub.device());
  const [touchUi, setTouchUi] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const [prompt, setPrompt] = useState<Interactable | null>(null);
  const [destinationOpen, setDestinationOpen] = useState(false);
  const [caption, setCaption] = useState<string | null>(null);
  // Where the cat is: a region and, after taking a way out, where it arrived. /play?region=meowshore-beach opens on another region (to look at it).
  const [place, setPlace] = useState<{ region: string; arrival: Travel | null }>(() => {
    const asked = new URLSearchParams(window.location.search).get("region");
    return { region: isRegionId(asked) ? asked : START_REGION, arrival: null };
  });
  const [fading, setFading] = useState(false);
  // A device that starts on a cheaper tier gets a coarser ground (chosen once: the map is built once per region).
  const [coarseness] = useState(() => coarsenessFor(settings.quality === "auto" ? detectTier() : settings.quality));
  // What the player carries and has found (saved in the browser), and the world effects the scene reads each frame.
  const [store] = useState(() => createProgressStore());
  const inventory = useProgress(store);
  const [fx] = useState(createWorldFx);
  // the world draws itself by the story flags (the sleeping kitten wakes when she is whispered to): keep them in step with the player's progress
  useEffect(() => {
    const sync = () => setWorldFlags(fx, Object.keys(store.get().flags));
    sync();
    return store.subscribe(sync);
  }, [store, fx]);
  const [panel, setPanel] = useState<{ kind: "shop"; shop: string; message: string | null } | { kind: "pack" } | null>(null);
  // Things already picked up are no longer offered (the scene stops drawing them too).
  const collected = inventory.collected;
  // a visit with anything already found or carried is a return (the menu reads "Continue" rather than "New Game")
  const returning = inventory.coins > 0 || Object.keys(inventory.items).length > 0 || inventory.collected.length > 0 || inventory.found.length > 0 || Object.keys(inventory.flags).length > 0;
  const map = useMemo(() => {
    const base = regionMap(place.region, coarseness);
    // A cat that came through a way it walked keeps walking a few steps into the new place, so the crossing reads as one walk.
    const spawn = place.arrival ? { x: place.arrival.x, z: place.arrival.z, direction: place.arrival.direction, walkIn: place.arrival.walk !== undefined } : base.spawn;
    const interactables = base.interactables.filter((i) => !(i.action?.kind === "collect" && collected.includes(i.action.id)));
    return { ...base, spawn, interactables };
  }, [place, collected, coarseness]);
  const travelTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(travelTimer.current), []);
  // The cat takes a way out: the screen dims, the other region is built, and the screen clears again.
  const travel = useCallback((to: Travel) => {
    if (!isRegionId(to.map) || travelTimer.current !== undefined) return;
    setFading(true);
    travelTimer.current = window.setTimeout(() => {
      setPlace({ region: to.map, arrival: to });
      setPrompt(null);
      setCaption(null);
      window.setTimeout(() => {
        setFading(false);
        travelTimer.current = undefined;
      }, 250);
    }, 380);
  }, []);
  // Words on the screen for a few seconds (what a character says, what happened at the fishing line).
  const sayTimer = useRef<number | undefined>(undefined);
  const say = useCallback((text: string) => {
    setCaption(text);
    window.clearTimeout(sayTimer.current);
    sayTimer.current = window.setTimeout(() => setCaption(null), 5200);
  }, []);
  useEffect(() => () => window.clearTimeout(sayTimer.current), []);
  const playerDebug = useRef<PlayerDebug | null>(null);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [emoteChoice, setEmoteChoice] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  // /play?coat=storm draws a different coat (for looking at them); /play?greybox=1 shows the collision shapes. Otherwise the cat is
  // the one picked in the pause menu ("Your cat"), saved in the settings.
  const [urlCoat] = useState(() => new URLSearchParams(window.location.search).get("coat"));
  const coat = coatById(urlCoat ?? settings.cat);
  // The refined cat is the default; /play?look=original draws the first version for comparison.
  const [look] = useState<CatLook>(() => (new URLSearchParams(window.location.search).get("look") === "original" ? "original" : DEFAULT_LOOK));
  const [greybox] = useState(() => new URLSearchParams(window.location.search).has("greybox"));
  // /play?time=night (dawn, day, golden, dusk, night) holds the street at that moment, whatever the setting says;
  // /play?hour=14.5 starts the day at that hour. Both are for looking at one moment, the way ?coat= is for coats.
  const [urlTime] = useState(() => {
    const v = new URLSearchParams(window.location.search).get("time");
    return isTimeOfDay(v) ? v : null;
  });
  const [clock] = useState(() => {
    const v = new URLSearchParams(window.location.search).get("hour");
    const hour = v === null || v === "" ? NaN : Number(v);
    // With ?time= the day opens at that moment, so a still is taken without waiting for the clock to ease there.
    return createClock(Number.isFinite(hour) ? hour : urlTime ? HOUR_OF[urlTime] : undefined);
  });
  const timeSetting = urlTime ?? settings.time;
  // /play?footlock=1 holds the planted paws still at the price of the body stepping with the frames (0 to 1; see cycleResidual).
  const [footLock] = useState(() => {
    const v = Number(new URLSearchParams(window.location.search).get("footlock"));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : FOOT_LOCK_DEFAULT;
  });

  const tier = settings.quality === "auto" ? autoTier : settings.quality;
  const phase = shell.phase;

  // The shop opens over the paused game; the pack opens from the pause menu.
  const openShop = useCallback((shop: string) => {
    setEmoteOpen(false);
    setPanel({ kind: "shop", shop, message: null });
    dispatch({ type: "pause" });
  }, []);
  // A story encounter takes the screen: the screen dims, the act is mounted over the held world, and the world comes back when it ends.
  const [encounter, setEncounter] = useState<string | null>(null);
  const encounterTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(encounterTimer.current), []);
  const openEncounter = useCallback(
    (id: string) => {
      if (encounterTimer.current !== undefined) return;
      // the fight needs a keyboard for now (no touch or gamepad controls for it yet)
      if (touchUi && device !== "keyboard" && device !== "gamepad") {
        setCaption("The throne will not wake for a touch screen yet. Come back with a keyboard.");
        return;
      }
      setFading(true);
      encounterTimer.current = window.setTimeout(() => {
        setEncounter(id);
        setPrompt(null);
        setCaption(null);
        dispatch({ type: "encounter" });
        setFading(false);
        encounterTimer.current = undefined;
      }, 420);
    },
    [touchUi, device],
  );
  /** The act ended (completed: the flag is set) or was left part-way (Escape: nothing is saved, it starts again next time). */
  const leaveEncounter = useCallback(
    (completed: boolean) => {
      if (encounterTimer.current !== undefined) return;
      setFading(true);
      encounterTimer.current = window.setTimeout(() => {
        const flagName = encounter ? ENCOUNTER_COMPLETE_FLAG[encounter] : undefined;
        if (completed && flagName) store.update((p) => setFlag(p, flagName));
        setEncounter(null);
        dispatch({ type: "encounterDone" });
        window.setTimeout(() => {
          setFading(false);
          encounterTimer.current = undefined;
        }, 250);
      }, 420);
    },
    [encounter, store],
  );
  const { onAction } = useWorldActions({ store, map, fx, bus, say, toast: setToast, openShop, openEncounter, running: phase === "playing" });
  const closePanel = useCallback(() => {
    bus.playUi("close");
    if (panel?.kind === "shop") dispatch({ type: "resume" });
    setPanel(null);
  }, [bus, panel]);
  const doBuy = useCallback(
    (entry: ShopEntry) => {
      if (panel?.kind !== "shop") return;
      const result = buy(store.get(), panel.shop, entry);
      if (result.ok) {
        store.set(result.progress);
        bus.playWorld("coin");
        setPanel({ ...panel, message: "Thank you! Here you are." });
      } else setPanel({ ...panel, message: tradeMessage(result.reason) });
    },
    [panel, store, bus],
  );
  const doSell = useCallback(
    (item: string) => {
      if (panel?.kind !== "shop") return;
      const result = sell(store.get(), panel.shop, item, 1);
      if (result.ok) {
        store.set(result.progress);
        bus.playWorld("coin");
        setPanel({ ...panel, message: "A fair price. Thank you!" });
      } else setPanel({ ...panel, message: tradeMessage(result.reason) });
    },
    [panel, store, bus],
  );
  const shop = panel?.kind === "shop" ? (shopInfo(panel.shop) ?? SHOPS[0]) : null;
  const carrying = (p: Progress) => p.coins > 0 || Object.keys(p.items).length > 0;

  // Thunder far off, a moment after the lightning seen through the throne hall's glass.
  useEffect(() => {
    const timers = new Set<number>();
    const onThunder = (event: Event) => {
      const delay = (event as CustomEvent<{ delay: number }>).detail?.delay ?? 1;
      const id = window.setTimeout(() => {
        timers.delete(id);
        bus.playWorld("thunder");
      }, delay * 1000);
      timers.add(id);
    };
    window.addEventListener("catopia:thunder", onThunder);
    return () => {
      window.removeEventListener("catopia:thunder", onThunder);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [bus]);

  // Rowing: a sound for each stroke, and a hint when the boat is back by the pier and can be tied up.
  useEffect(() => {
    let strokes = 0;
    let moored = false;
    const id = window.setInterval(() => {
      const ride = fx.ride;
      if (!ride) {
        strokes = 0;
        moored = false;
        return;
      }
      if (ride.strokes !== strokes) {
        strokes = ride.strokes;
        bus.playWorld("oar");
      }
      if (ride.canMoor !== moored) {
        moored = ride.canMoor;
        if (moored) say("Close to the pier. Press the action button to tie up.");
      }
    }, 150);
    return () => window.clearInterval(id);
  }, [bus, fx, say]);

  // What the place sounds like, and how near the sea the cat is (the waves swell near the water, the wind on the heights).
  useEffect(() => {
    bus.setScene(map.ambience);
  }, [bus, map.ambience]);
  useEffect(() => {
    if (phase !== "playing") return;
    const id = window.setInterval(() => {
      const s = playerDebug.current?.state();
      if (!s) return;
      bus.setSurroundings({ shore: 1 - Math.min(1, map.shoreAt(s.x, s.z) / 10), height: Math.min(1, heightAt(map.terrainGrid, s.x, s.z) / 4) });
    }, 300);
    return () => window.clearInterval(id);
  }, [bus, map, phase]);

  // Can this browser run the game at all?
  useEffect(() => {
    dispatch(!forcedNoWebGL() && supportsWebGL() ? { type: "supported" } : { type: "unsupported" });
  }, []);

  // Which coat the loaded sprite sheets were drawn with.
  const drawnCoat = useRef(coat.id);
  const [, setCatVersion] = useState(0);

  // Fetch the world once. A retry after a lost context reuses what is already loaded.
  useEffect(() => {
    if (phase !== "loading" || assets) return;
    const controller = new AbortController();
    loadGameAssets((done, total) => setProgress(done / total), controller.signal, coat, look)
      .then((loaded) => {
        if (controller.signal.aborted) loaded.dispose();
        else {
          drawnCoat.current = coat.id;
          setAssets(loaded);
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        dispatch({ type: "error", message: error instanceof Error ? error.message : "The game files could not be loaded." });
      });
    return () => controller.abort();
  }, [phase, shell.attempt, assets, coat, look]);
  useEffect(() => () => assets?.dispose(), [assets]);

  // Picking another cat in the pause menu: draw its sprite sheets (about two seconds, a little at a time, so the menu stays alive) and
  // swap them in. The old sheets are freed once the new ones are on the cat.
  useEffect(() => {
    if (!assets || drawnCoat.current === coat.id) return;
    const controller = new AbortController();
    drawCatTextures(coat, look, undefined, controller.signal)
      .then(({ cat }) => {
        if (controller.signal.aborted) {
          cat.color.dispose();
          cat.normal.dispose();
          return;
        }
        const old = assets.cat;
        // The sheets are swapped in place: the geometry and colour map they share with the street must not be rebuilt.
        assets.cat = cat;
        drawnCoat.current = coat.id;
        setCatVersion((v) => v + 1);
        setTimeout(() => {
          old.color.dispose();
          old.normal.dispose();
        }, 500);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [assets, coat, look]);

  // The keyboard steers the cat only while playing; pausing lets go of every key.
  useEffect(() => {
    if (phase !== "playing") {
      hub.reset();
      return;
    }
    return hub.attach();
  }, [hub, phase]);
  // The emote picker: Q opens it; the gamepad's left bumper names the emote it has chosen.
  useEffect(() => hub.onEmoteMenu(() => setEmoteOpen((open) => !open)), [hub]);
  useEffect(
    () =>
      hub.onEmoteSelect((i) => {
        setEmoteChoice(i);
        setToast(`Emote: ${EMOTES[i].label}`);
      }),
    [hub],
  );
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 1500);
    return () => window.clearTimeout(id);
  }, [toast]);
  useEffect(
    () =>
      hub.onDeviceChange((d) => {
        setDevice(d);
        if (d === "touch") setTouchUi(true);
      }),
    [hub],
  );

  // Keep the page still behind the game: no scrolling, no pull-to-refresh.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("cg-locked");
    return () => root.classList.remove("cg-locked");
  }, []);

  // Sound: unlocked by the "Begin" click and muted by the setting. While the game is paused its own sound
  // goes quiet and muffled, but the audio keeps running so the menu can make its sounds.
  useEffect(() => {
    bus.setMuted(settings.muted);
  }, [bus, settings.muted]);
  useEffect(() => {
    // (the world's own sound is held while the paused menu or a story encounter has the screen)
    bus.setPaused(phase === "paused" || phase === "encounter");
  }, [bus, phase]);
  useEffect(
    () => () => {
      window.clearTimeout(leaveTimer.current);
      void bus.dispose();
    },
    [bus],
  );

  // Turning sound on or off: the change happens first when turning on (so the little sound is heard) and a
  // moment later when turning off (the bus waits), so either way the player hears what they did.
  const setSound = useCallback(
    (on: boolean) => {
      bus.setMuted(!on);
      bus.playUi(on ? "toggleOn" : "toggleOff");
      updateSettings({ muted: !on });
    },
    [bus, updateSettings],
  );

  const pauseGame = useCallback(() => {
    setEmoteOpen(false);
    bus.playUi("open");
    dispatch({ type: "pause" });
  }, [bus]);

  const resumeGame = useCallback(() => {
    bus.playUi("close");
    dispatch({ type: "resume" });
  }, [bus]);

  /** "Go to" in the pause menu: carry on playing, and take the way (the screen dims and clears, as with any way out). */
  const goToPlace = useCallback(
    (arrive: Travel) => {
      resumeGame();
      travel(arrive);
    },
    [resumeGame, travel],
  );

  const leaveGame = useCallback(() => {
    bus.playUi("back");
    window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => router.push(COMMUNITY_HREF), LEAVE_DELAY_MS);
  }, [bus, router]);

  /** A row of the pause menu changed a setting: make the right sound and apply it. */
  const changeSetting = useCallback(
    (patch: Partial<GameSettings>, direction: 1 | -1) => {
      if (patch.muted !== undefined) {
        setSound(!patch.muted);
        return;
      }
      if (patch.showStats !== undefined) bus.playUi(patch.showStats ? "toggleOn" : "toggleOff");
      else bus.playUi("adjust", { direction });
      updateSettings(patch);
    },
    [bus, setSound, updateSettings],
  );

  // Escape pauses and resumes; M mutes. A hidden tab pauses by itself, so it does not draw for nobody, and
  // its audio stops with it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A held key repeats; that must not pause and resume the game, or flip the sound, again and again.
      if (event.repeat) return;
      if (event.key === "Escape") {
        if (panel) closePanel();
        else if (phase === "playing") pauseGame();
        else if (phase === "paused") resumeGame();
      } else if ((event.key === "m" || event.key === "M") && (phase === "playing" || phase === "paused")) {
        setSound(settings.muted);
      }
    };
    const onVisibility = () => {
      if (document.hidden) {
        if (phase === "playing") dispatch({ type: "pause" });
        void bus.suspend();
      } else {
        void bus.resume();
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [phase, bus, settings.muted, pauseGame, resumeGame, setSound, panel, closePanel]);

  // Quality: the governor watches frame times and changes the tier unless the player picked one.
  useEffect(() => {
    if (settings.quality === "auto") governor.setTier(governor.tier());
  }, [governor, settings.quality]);
  const handleFrame = useCallback(
    (ms: number) => {
      if (settings.quality !== "auto") return;
      const next = governor.push(ms);
      if (next) setAutoTier(next);
    },
    [governor, settings.quality],
  );

  // A way for verification (and curious developers) to read the numbers without the overlay. It stays
  // after the game is left, so the context counters can be read across enter/leave cycles.
  const showStats = settings.showStats || perfRequested;
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && !showStats) return;
    Object.assign(window, {
      __catopia: {
        perf: () => perfStore.snapshot(),
        bench: benchFrames,
        fingerprint: frameFingerprint,
        audio: () => ({
          state: bus.state(),
          muted: bus.isMuted(),
          paused: bus.isPaused(),
          volume: bus.volume(),
          gain: (bus.output() as GainNode | null)?.gain.value ?? null,
          ui: bus.uiStats(),
          music: bus.musicStats(),
        }),
        /** The master output, so a check can listen to what the speakers would get (an analyser can be joined to it). */
        master: () => bus.output(),
        /** Jumps the music to a time, to hear the join of the loop without waiting six minutes. */
        musicSeek: (seconds: number) => bus.seekMusic(seconds),
        /** Measures the menu sounds offline (peak, loudness, length, brightness). Loaded only when asked for. */
        reportUiSounds: () => import("../debug/ui-sound-report").then((m) => m.reportUiSounds()),
        /** Feeds a frame duration to the quality governor, the same way the render loop does. */
        feedFrame: handleFrame,
        /** The cat: its position, mode and the camera (see PlayerDebug), and the input hub for sending presses. */
        player: () => playerDebug.current,
        input: hub,
        catBuildMs: () => assets?.catBuildMs ?? null,
        /** What the place sounds like right now: the levels of the sea, the wind and the room, and the calls made (null before the audio starts). */
        world: () => bus.worldStats(),
        /** What the player carries (a copy), for checking the game by hand. */
        progress: () => store.get(),
        /** The day's clock: the hour (0 to 24) and the name of that part of the day. */
        clock: () => ({ hour: clock.hour, phase: phaseName(clock.hour), setting: timeSetting }),
      },
    });
  }, [bus, showStats, handleFrame, hub, assets, clock, timeSetting, store]);

  const begin = useCallback(() => {
    // Creating and resuming the audio context has to happen inside this click.
    void bus.unlock().then(() => bus.playUi("select"));
    dispatch({ type: "start" });
  }, [bus]);

  // The menu's sound toggle: the audio is unlocked first (this is a key press or a click), so the click that confirms it is heard.
  const menuSound = useCallback(
    (on: boolean) => {
      void bus
        .unlock()
        .catch(() => undefined)
        .then(() => setSound(on));
    },
    [bus, setSound],
  );

  const startAt = useCallback((arrive: Travel) => {
    setPlace({ region: arrive.map, arrival: arrive });
    begin();
  }, [begin]);

  const activatePrompt = useCallback(() => {
    if (prompt?.id.startsWith("signpost-destination-")) {
      setDestinationOpen(true);
      bus.playUi("open");
      dispatch({ type: "pause" });
      return;
    }
    hub.pressInteract();
  }, [prompt, bus, hub]);

  const cancelDestination = useCallback(() => {
    setDestinationOpen(false);
    resumeGame();
  }, [resumeGame]);

  const chooseDestination = useCallback((arrive: Travel) => {
    setDestinationOpen(false);
    resumeGame();
    travel(arrive);
  }, [resumeGame, travel]);

  const showRotate = isNarrowPortrait(viewport.width, viewport.height) && !rotateDismissed && (phase === "ready" || phase === "playing");

  return (
    <main className="cg-root" data-phase={phase} data-tier={tier} data-motion={motion ? "full" : "reduced"} data-region={place.region} aria-label="Catopia game">
      <div className="cg-stage">
        {assets && hasCanvas(phase) && (
          <GameCanvas
            key={`${shell.attempt}-${place.region}-${place.arrival ? `${place.arrival.x},${place.arrival.z}` : "start"}`}
            map={map}
            assets={assets}
            tier={tier}
            time={timeSetting}
            clock={clock}
            motion={motion}
            paused={!loopRunning(phase)}
            viewport={viewport}
            onFrame={handleFrame}
            onFirstFrames={() => dispatch({ type: "loaded" })}
            onContextLost={() => dispatch({ type: "contextLost" })}
            hub={hub}
            onPrompt={setPrompt}
            onCaption={setCaption}
            onTravel={travel}
            onAction={onAction}
            fx={fx}
            collected={collected}
            debugRef={playerDebug}
            greybox={greybox}
            footLock={footLock}
          />
        )}
      </div>

      <div className="cg-fade" data-on={fading ? "true" : "false"} aria-hidden="true" />
      {(phase === "checking" || phase === "loading") && <LoadingScreen progress={assets ? 1 : progress} />}
      {phase === "unsupported" && <ProblemScreen kind="unsupported" />}
      {phase === "error" && <ProblemScreen kind="error" detail={shell.message} onRetry={() => dispatch({ type: "retry" })} />}
      {phase === "lost" && <ProblemScreen kind="lost" onRetry={() => dispatch({ type: "retry" })} />}
      {showRotate && <RotateScreen onDismiss={() => setRotateDismissed(true)} />}
      {phase === "encounter" && encounter && <Act1Experience autoBegin onComplete={() => leaveEncounter(true)} onExit={() => leaveEncounter(false)} />}
      {phase === "ready" && !showRotate && <StartMenu settings={settings} onChange={updateSettings} onStart={startAt} onMove={(step) => bus.playUi("move", { step })} onSound={menuSound} returning={returning} />}
      {phase === "playing" && !showRotate && (
        <>
          <TouchLayer hub={hub} />
          {touchUi && <RunButton hub={hub} />}
          {touchUi && <JumpButton hub={hub} />}
          <EmoteBar hub={hub} open={emoteOpen} selected={emoteChoice} onToggle={setEmoteOpen} />
          {carrying(inventory) && <CoinChip coins={inventory.coins} />}
          {toast && <Toast text={toast} />}
          {prompt && <InteractionPrompt prompt={prompt} device={touchUi && device !== "keyboard" && device !== "gamepad" ? "touch" : device} onActivate={activatePrompt} />}
          {caption && <Caption text={caption} />}
          <PromptAnnouncer prompt={prompt} />
          <PauseButton onPause={pauseGame} />
        </>
      )}
      {phase === "paused" && !panel && !destinationOpen && <PauseMenu settings={settings} onChange={changeSetting} onMove={(step) => bus.playUi("move", { step })} onResume={resumeGame} onOpenPack={() => setPanel({ kind: "pack" })} onLeave={leaveGame} region={place.region} onGoTo={goToPlace} />}
      {phase === "paused" && destinationOpen && <DestinationDialog region={place.region} onChoose={chooseDestination} onCancel={cancelDestination} />}
      {phase === "paused" && panel?.kind === "pack" && <PackPanel progress={inventory} onClose={closePanel} />}
      {phase === "paused" && panel?.kind === "shop" && shop && <ShopPanel shop={shop} progress={inventory} message={panel.message} onBuy={doBuy} onSell={doSell} onClose={closePanel} />}
      {showStats && hasCanvas(phase) && <PerfOverlay />}
    </main>
  );
}
