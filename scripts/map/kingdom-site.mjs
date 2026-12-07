// Where the Forgotten Castle stands in Pawsfield, shared by the map scripts that need to agree on it (the world's layout and, through it, the castle's inside).
// (world/kingdom/layout.ts and plan.ts hold the same numbers for the code that draws and collides; kingdom.test.ts fails if the two drift apart.)
/** The foot of the stair in front of the great doors, on the ground. The castle stands to the north (-z) of it, facing south, in line with the village's north gate. */
export const GATE_POSITION = [79.4, -26.5];
/** How far north of the gate the great doors' threshold (the facade's outer face) is (world/kingdom/layout.ts: DOOR_Z). */
export const DOOR_DISTANCE = 5.2;
/** The stair's run and the landing's height (world/kingdom/layout.ts: STAIR_RUN, LANDING_HEIGHT, STAIR_HALF). */
export const STAIR_RUN = 3.3;
export const LANDING_HEIGHT = 1.0;
export const STAIR_HALF = 2.3;
/**
 * The throne hall's own frame (world/kingdom/plan.ts): x across, z along the hall, the great doors at +z. Its origin stands in the world so that the facade's
 * outer face (HALL_FRONT in the hall's frame) is at the doors' threshold. The hall's floor is the landing's height.
 */
export const HALL_FRONT = 15.6;
export const HALL_ORIGIN = [GATE_POSITION[0], GATE_POSITION[1] - DOOR_DISTANCE - HALL_FRONT];
/** The castle's back wall (the outer face), in the hall's frame, and each wing's outer face. */
export const HALL_BACK = -19.6;
export const WING_OUTER = 17.4;
/** The dais at the throne's end, in the hall's frame: where its steps begin and end, how high it is, and how wide the hall is. */
export const DAIS = { foot: -12, top: -16.8, north: -18, height: 1.2, stairHalf: 3.6, half: 8 };
