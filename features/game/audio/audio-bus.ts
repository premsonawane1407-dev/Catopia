// The game's one audio output. Browsers refuse to play sound until the player has interacted with the
// page, so the context is created and resumed from the "press to begin" click.
//
//   music -> world filter -> world gain -+
//                                        +-> master (mute and volume) -> speakers
//   menu sounds -> menu reverb ----------+
//
// Mute is real: it silences the master. Pausing the game does not stop the audio context, because the
// pause menu makes its own sounds; it quiets and muffles the game's own sound (the world: the music)
// instead. A hidden tab pauses the music and suspends the context.
import { startMusic, type MusicPlayer, type MusicStats } from "./music";
import { createUiPlayer, type UiPlayer, type UiSoundName, type UiSoundOptions } from "./ui-sounds";
import { createWorldAudio, type AmbienceScene, type Surroundings, type WorldAudio, type WorldSoundName } from "./world-sounds";

export type AudioState = "idle" | "running" | "suspended" | "unsupported";

export const DEFAULT_VOLUME = 0.6;

/** How loud the game's own sound stays while the game is paused, and how dark it gets. */
export const PAUSED_WORLD_LEVEL = 0.3;
export const PAUSED_WORLD_CUTOFF_HZ = 700;
const OPEN_CUTOFF_HZ = 20000;

/** A mute waits this long, so the little sound that announces it can be heard. Unmuting is immediate. */
export const MUTE_DELAY_SECONDS = 0.22;

export interface AudioBusOptions {
  /** Creates the audio context, or returns null when the browser has none. Injectable for tests. */
  createContext?: () => AudioContext | null;
  /** Starts the background music on the given output and returns the controls for it. Injectable for tests. */
  startMusic?: (context: AudioContext, output: AudioNode) => MusicPlayer;
  /** Builds the player for the menu's sounds. Injectable for tests. */
  createUiPlayer?: (context: AudioContext, destination: AudioNode) => UiPlayer;
  /** Builds the sound of the places (waves, wind, gulls and the small sounds of doing things). Injectable for tests. */
  createWorldAudio?: (context: AudioContext, destination: AudioNode) => WorldAudio;
}

export interface AudioBus {
  /** Creates (once) and resumes the audio context. Call it from a click or key press. */
  unlock(): Promise<AudioState>;
  state(): AudioState;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  /** Master volume, 0 to 1. */
  setVolume(volume: number): void;
  volume(): number;
  /** Quiet and muffle the game's own sound while the pause menu is open. The menu's sounds are not touched. */
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  /** Plays one of the menu sounds. Does nothing until the audio is unlocked, or while the context is suspended. */
  playUi(name: UiSoundName, options?: UiSoundOptions): void;
  /** How many menu sounds have been asked for, and the latest one (for checking the menu is wired up). */
  uiStats(): { requested: number; last: UiSoundName | null };
  /** Stop all audio (a hidden tab), the music included, and start it again. */
  suspend(): Promise<void>;
  resume(): Promise<void>;
  /** Where the music is (for checking that it plays and loops), or null before the audio is unlocked. */
  musicStats(): MusicStats | null;
  /** Jumps the music to a time. For verification only. */
  seekMusic(seconds: number): void;
  /** What the place sounds like, and where the cat stands in it (how near the shore, how high). */
  setScene(scene: AmbienceScene): void;
  setSurroundings(near: Surroundings): void;
  /** Plays one of the sounds of doing things (a coin, a splash). Does nothing until the audio is unlocked. */
  playWorld(name: WorldSoundName): void;
  /** What the place's sound is doing now, or null before the audio is unlocked. */
  worldStats(): ReturnType<WorldAudio["stats"]> | null;
  /** The master output other sounds connect to, once unlocked. */
  output(): AudioNode | null;
  dispose(): Promise<void>;
}

function defaultCreateContext(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  try {
    return new AudioContext({ latencyHint: "playback" });
  } catch {
    return null;
  }
}

export function createAudioBus({ createContext = defaultCreateContext, startMusic: makeMusic = startMusic, createUiPlayer: makeUiPlayer = createUiPlayer, createWorldAudio: makeWorld = createWorldAudio }: AudioBusOptions = {}): AudioBus {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let worldGain: GainNode | null = null;
  let worldFilter: BiquadFilterNode | null = null;
  let uiPlayer: UiPlayer | null = null;
  let music: MusicPlayer | null = null;
  let world: WorldAudio | null = null;
  // What the place wants, kept so it can be applied when the audio is unlocked after the scene was set.
  let wantedScene: AmbienceScene | null = null;
  let wantedNear: Surroundings | null = null;
  let unsupported = false;
  let muted = false;
  let paused = false;
  let volume = DEFAULT_VOLUME;
  let uiRequested = 0;
  let uiLast: UiSoundName | null = null;

  const applyGain = () => {
    if (!context || !master) return;
    const now = context.currentTime;
    // Forget any mute that was still waiting, then ramp (never jump) to the right level so nothing clicks.
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(muted ? 0 : volume, muted ? now + MUTE_DELAY_SECONDS : now, 0.03);
  };

  const applyPaused = () => {
    if (!context || !worldGain || !worldFilter) return;
    const now = context.currentTime;
    worldGain.gain.cancelScheduledValues(now);
    worldFilter.frequency.cancelScheduledValues(now);
    worldGain.gain.setTargetAtTime(paused ? PAUSED_WORLD_LEVEL : 1, now, 0.12);
    worldFilter.frequency.setTargetAtTime(paused ? PAUSED_WORLD_CUTOFF_HZ : OPEN_CUTOFF_HZ, now, 0.12);
  };

  const state = (): AudioState => {
    if (unsupported) return "unsupported";
    if (!context) return "idle";
    return context.state === "running" ? "running" : "suspended";
  };

  return {
    async unlock() {
      if (unsupported) return "unsupported";
      if (!context) {
        const created = createContext();
        if (!created) {
          unsupported = true;
          return "unsupported";
        }
        context = created;
        master = created.createGain();
        master.gain.value = 0;
        master.connect(created.destination);
        worldGain = created.createGain();
        worldGain.connect(master);
        worldFilter = created.createBiquadFilter();
        worldFilter.type = "lowpass";
        worldFilter.frequency.value = OPEN_CUTOFF_HZ;
        worldFilter.Q.value = 0.5;
        worldFilter.connect(worldGain);
        music = makeMusic(created, worldFilter);
        uiPlayer = makeUiPlayer(created, master);
        try {
          world = makeWorld(created, worldFilter);
          if (wantedScene) world.setScene(wantedScene);
          if (wantedNear) world.setSurroundings(wantedNear);
        } catch {
          // A context without the nodes the place's sound needs (a test double, an old browser): the game goes on without it.
          world = null;
        }
        applyGain();
        applyPaused();
      }
      if (context.state === "suspended") await context.resume();
      return state();
    },
    state,
    setMuted(next) {
      muted = next;
      applyGain();
    },
    isMuted: () => muted,
    setVolume(next) {
      volume = Math.min(1, Math.max(0, Number.isFinite(next) ? next : DEFAULT_VOLUME));
      applyGain();
    },
    volume: () => volume,
    setPaused(next) {
      paused = next;
      applyPaused();
    },
    isPaused: () => paused,
    playUi(name, options) {
      if (!context || !uiPlayer || context.state !== "running") return;
      uiRequested += 1;
      uiLast = name;
      uiPlayer(name, options);
    },
    uiStats: () => ({ requested: uiRequested, last: uiLast }),
    async suspend() {
      music?.pause();
      if (context && context.state === "running") await context.suspend();
    },
    async resume() {
      if (context && context.state === "suspended") await context.resume();
      music?.play();
    },
    musicStats: () => music?.stats() ?? null,
    seekMusic(seconds) {
      music?.seek(seconds);
    },
    setScene(scene) {
      wantedScene = scene;
      world?.setScene(scene);
    },
    setSurroundings(near) {
      wantedNear = near;
      world?.setSurroundings(near);
    },
    playWorld(name) {
      if (!context || !world || context.state !== "running") return;
      world.play(name);
    },
    worldStats: () => world?.stats() ?? null,
    output: () => master,
    async dispose() {
      music?.stop();
      music = null;
      world?.stop();
      world = null;
      uiPlayer = null;
      worldFilter?.disconnect();
      worldGain?.disconnect();
      master?.disconnect();
      worldFilter = null;
      worldGain = null;
      master = null;
      const closing = context;
      context = null;
      if (closing && closing.state !== "closed") await closing.close();
    },
  };
}
