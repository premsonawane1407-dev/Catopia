// The encounter's shared live values. The controller and the acts write them every frame, and everything that answers to them (the camera, the lights,
// the flames, the post stack, the water, the sound, the world's dissolve) reads them in its own frame callback, so a fade or a shake never goes through
// React. Same pattern as `hallAtmosphere` and `viewState`. Only the slow things (the title card, the dialogue, the HUD's text) go through the UI store.
import type { EncounterState } from "./states";

export type Vec3 = [number, number, number];
export type Rgb = [number, number, number];

export interface CameraShotLive {
  /** 0 is the normal game camera, 1 is entirely this shot. */
  weight: number;
  position: Vec3;
  target: Vec3;
  /** Vertical field of view in degrees. */
  fov: number;
  /** Roll around the view axis, in radians. */
  roll: number;
}

export interface ScreenLive {
  /** 0 clear to 1 fully covered by `fadeColor`. */
  fade: number;
  fadeColor: Rgb;
  /** A flash of `flashColor`, 0 to 1, which the sequences let fall away. */
  flash: number;
  flashColor: Rgb;
  /** Extra darkening of the corners, 0 to 1. */
  vignette: number;
  /** Colour fringing at the edges, 0 to 1 (a post effect, so only where there is a post stack). */
  aberration: number;
  /** An expanding ring of distortion: 0 none, then growing from `shockOrigin` as it goes 0 to 1. */
  shock: number;
  shockOrigin: [number, number];
}

export interface DissolveLive {
  /** The world's erosion is running (or finished and waiting). */
  active: boolean;
  /** Where the front starts, in world coordinates. */
  center: Vec3;
  /** How far the front has swept, in world units; everything nearer than this is gone. */
  radius: number;
  /** The width of the glowing, eroding rim. */
  edge: number;
  /** The world is being rebuilt rather than taken away. */
  reverse: boolean;
}

export interface HudLive {
  visible: boolean;
  playerHp: number;
  playerMaxHp: number;
  playerEnergy: number;
  playerMaxEnergy: number;
  bossVisible: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  /** 1-based phase of the boss and how many there are. */
  bossPhase: number;
  bossPhases: number;
}

export interface EncounterLive {
  /** From the throne being used until the act is over. */
  active: boolean;
  state: EncounterState;
  stateTime: number;
  /** The player's controls are taken away (cinematics); the fight gives them back. */
  inputLocked: boolean;
  /** The ordinary cat is not drawn (it is the warrior now, or it is dead). */
  hideCat: boolean;
  camera: CameraShotLive;
  /** Camera shake as trauma, 0 to 1; the shake's size follows its square so small hits stay small. */
  trauma: number;
  screen: ScreenLive;
  /** How wrong the hall feels, 0 calm to 1 at its worst: drives the draught, the lightning, the flame dimming and the dark. */
  dread: number;
  /** The red glow of the awakened throne and of the boss's eyes, 0 to 1. */
  redGlow: number;
  /** How far the torch flames are put down, 0 normal to 1 almost out. */
  flameDim: number;
  dissolve: DissolveLive;
  /** Draw the world at all. False once it has gone, so the void costs only itself. */
  worldVisible: boolean;
  /** 0 the village and castle sky, 1 the void's sky and water (blended through the collapse and the return). */
  voidMix: number;
  hud: HudLive;
}

export function createEncounterLive(): EncounterLive {
  return {
    active: false,
    state: "EXPLORATION",
    stateTime: 0,
    inputLocked: false,
    hideCat: false,
    camera: { weight: 0, position: [0, 0, 0], target: [0, 0, -1], fov: 40, roll: 0 },
    trauma: 0,
    screen: { fade: 0, fadeColor: [0, 0, 0], flash: 0, flashColor: [1, 1, 1], vignette: 0, aberration: 0, shock: 0, shockOrigin: [0.5, 0.5] },
    dread: 0,
    redGlow: 0,
    flameDim: 0,
    dissolve: { active: false, center: [0, 0, 0], radius: 0, edge: 2.2, reverse: false },
    worldVisible: true,
    voidMix: 0,
    hud: { visible: false, playerHp: 0, playerMaxHp: 0, playerEnergy: 0, playerMaxEnergy: 0, bossVisible: false, bossName: "", bossHp: 0, bossMaxHp: 0, bossPhase: 1, bossPhases: 1 },
  };
}

/** Puts every value back to how the game is when no encounter is running. */
export function resetEncounterLive(l: EncounterLive): void {
  const fresh = createEncounterLive();
  l.active = fresh.active;
  l.state = fresh.state;
  l.stateTime = fresh.stateTime;
  l.inputLocked = fresh.inputLocked;
  l.hideCat = fresh.hideCat;
  Object.assign(l.camera, fresh.camera);
  l.trauma = fresh.trauma;
  Object.assign(l.screen, fresh.screen);
  l.dread = fresh.dread;
  l.redGlow = fresh.redGlow;
  l.flameDim = fresh.flameDim;
  Object.assign(l.dissolve, fresh.dissolve);
  l.worldVisible = fresh.worldVisible;
  l.voidMix = fresh.voidMix;
  Object.assign(l.hud, fresh.hud);
}

/** The one the game reads. Tests make their own with `createEncounterLive`. */
export const encounterLive: EncounterLive = createEncounterLive();
