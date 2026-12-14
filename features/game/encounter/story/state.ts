// What the story is showing, as plain values the scene reads every frame (the same pattern as the live bus beside it): where the kitten is, whether the boss is
// there, what the player's cat is doing, the title card, the dialogue box, a prompt. The acts write it; nothing here draws.
export type KittenPose = "sleep" | "wake" | "stand" | "walk";
export type PlayerMode = "walk" | "stand" | "struck" | "fallen" | "revive";

export interface DialogueView {
  speaker: string;
  /** The text shown so far (the typewriter), and the whole line. */
  shown: string;
  full: string;
  /** The line has finished appearing; a press now moves on rather than finishing it. */
  complete: boolean;
  index: number;
  total: number;
}

export interface StoryState {
  kitten: { visible: boolean; pose: KittenPose; /** 0 on the throne to 1 at the foot of the dais */ along: number; /** red glow of its eyes, 0 to 1 */ glow: number };
  boss: {
    visible: boolean;
    /** 0 to 1: she steps out of the dark into being */
    intro: number;
    /** counts up each time she throws the blast that kills the cat */
    casts: number;
    /** 0 to 1: she comes apart */
    dissolve: number;
    /** she kneels and cracks (the defeat), 0 to 1 */
    crack: number;
  };
  player: { visible: boolean; mode: PlayerMode; /** seconds in the mode */ t: number; /** where it is on the floor (x, z); the scene walks it */ walkTo: [number, number] | null };
  knight: { visible: boolean; /** 0 to 1: the blade and the armour gather out of light */ reveal: number; walkTo: [number, number] | null; /** 0 at the foot of the dais to 1 at the throne */ climb: number; /** 0 standing to 1 seated */ sit: number };
  ui: {
    title: string | null;
    titleAlpha: number;
    dialogue: DialogueView | null;
    /** A line at the bottom of the screen ("E  Awaken the throne"); null for none. */
    prompt: string | null;
    /** Text shown big for a beat ("Defeated", "Rise"); null for none. */
    banner: string | null;
  };
  /** Named moments for the sound and the effects to answer (the scene drains this each frame). */
  cues: string[];
  /** The fight has been lost this many times (the scene restarts the phase). */
  retries: number;
  /** The whole story is slowed (the moment the boss falls), 1 normal. */
  timeScale: number;
}

export function createStoryState(): StoryState {
  return {
    kitten: { visible: true, pose: "sleep", along: 0, glow: 0 },
    boss: { visible: false, intro: 0, casts: 0, dissolve: 0, crack: 0 },
    player: { visible: true, mode: "walk", t: 0, walkTo: null },
    knight: { visible: false, reveal: 0, walkTo: null, climb: 0, sit: 0 },
    ui: { title: null, titleAlpha: 0, dialogue: null, prompt: null, banner: null },
    cues: [],
    retries: 0,
    timeScale: 1,
  };
}

export function resetStoryState(s: StoryState): void {
  Object.assign(s, createStoryState());
}
