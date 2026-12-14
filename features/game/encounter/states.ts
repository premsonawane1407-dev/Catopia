// The states of Act I: Rebirth, in the order they happen, and which one may follow which. Nothing here draws anything or touches the game: the controller
// (controller.ts) walks this table, and every cinematic, sound and effect answers to the state it is in.

export const ENCOUNTER_STATES = [
  "EXPLORATION",
  "THRONE_INTERACTION",
  "AWAKENING",
  "BOSS_TRANSFORMATION",
  "PLAYER_DEATH",
  "ACT_TITLE",
  "PLAYER_REVIVAL",
  "CHARACTER_TRANSFORMATION",
  "DIALOGUE",
  "WORLD_COLLAPSE",
  "VOID_REVEAL",
  "BOSS_COMBAT",
  "BOSS_DEFEAT",
  "VOID_COLLAPSE",
  "CASTLE_RETURN",
  "THRONE_INTERACTION_AFTER_VICTORY",
] as const;

export type EncounterState = (typeof ENCOUNTER_STATES)[number];

/** The one state that follows each, in a straight line. The last leads back to exploration, which is the act being over (see `finished` in the controller). */
export const NEXT_STATE: Record<EncounterState, EncounterState> = {
  EXPLORATION: "THRONE_INTERACTION",
  THRONE_INTERACTION: "AWAKENING",
  AWAKENING: "BOSS_TRANSFORMATION",
  BOSS_TRANSFORMATION: "PLAYER_DEATH",
  PLAYER_DEATH: "ACT_TITLE",
  ACT_TITLE: "PLAYER_REVIVAL",
  PLAYER_REVIVAL: "CHARACTER_TRANSFORMATION",
  CHARACTER_TRANSFORMATION: "DIALOGUE",
  DIALOGUE: "WORLD_COLLAPSE",
  WORLD_COLLAPSE: "VOID_REVEAL",
  VOID_REVEAL: "BOSS_COMBAT",
  BOSS_COMBAT: "BOSS_DEFEAT",
  BOSS_DEFEAT: "VOID_COLLAPSE",
  VOID_COLLAPSE: "CASTLE_RETURN",
  CASTLE_RETURN: "THRONE_INTERACTION_AFTER_VICTORY",
  THRONE_INTERACTION_AFTER_VICTORY: "EXPLORATION",
};

export const FIRST_STATE: EncounterState = "EXPLORATION";
export const LAST_STATE: EncounterState = "THRONE_INTERACTION_AFTER_VICTORY";

export const stateIndex = (s: EncounterState): number => ENCOUNTER_STATES.indexOf(s);

/** Whether the player is in the world and in control (no cinematic is playing, apart from the fight itself, which is control too). */
export function playerHasControl(s: EncounterState): boolean {
  return s === "EXPLORATION" || s === "BOSS_COMBAT";
}

/** The states in which the player's cat is replaced by the knight. */
export function isKnightForm(s: EncounterState): boolean {
  const i = stateIndex(s);
  return i >= stateIndex("CHARACTER_TRANSFORMATION") && i <= stateIndex("THRONE_INTERACTION_AFTER_VICTORY");
}

/** The states in which the world has gone and the void is what is seen (or is being turned back into the world). */
export function isVoid(s: EncounterState): boolean {
  const i = stateIndex(s);
  return i >= stateIndex("VOID_REVEAL") && i <= stateIndex("VOID_COLLAPSE");
}
