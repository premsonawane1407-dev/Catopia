// The hall's shared live weather: what the lightning is doing now and how hard the draught is blowing. The atmosphere component writes it every frame,
// and everything that answers to it (the glass, the light patterns, the banners, the chandeliers, the flames) reads it in its own frame callback, so
// nothing has to be re-rendered by React for a flash or a gust.
export interface HallAtmosphere {
  /** 0 (none) to 1 (the sky is white): decays quickly after a strike. */
  lightning: number;
  /** A draught, 0 (still air) to about 1, rising in gusts and settling again. */
  gust: number;
  /** Whether the cat is moving about near the banners (set by the atmosphere from the cat's position): where to push the cloth. */
  disturbX: number;
  disturbZ: number;
  disturb: number;
}

export const hallAtmosphere: HallAtmosphere = { lightning: 0, gust: 0, disturbX: 0, disturbZ: 0, disturb: 0 };
