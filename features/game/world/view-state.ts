// What the camera is doing right now, for the things that must follow it every frame and are not React state: the sprites (which tip back by the camera's pitch
// so they face it), the blur (which gives way in the third-person view) and the lighting (which turns indoors). The player rig writes it once a frame; the
// rest read it. A plain object, like the day's live look.
export const viewState = {
  /** How far the camera looks down, in degrees (the diorama's 34, or the third-person camera's few). */
  pitchDeg: 34,
  /** 0 the diorama camera, 1 the third-person camera. */
  chase: 0,
  /** 0 outdoors, 1 inside the castle: how far its own light replaces the day's. */
  interior: 0,
};

export function resetViewState(pitchDeg = 34): void {
  viewState.pitchDeg = pitchDeg;
  viewState.chase = 0;
  viewState.interior = 0;
}
