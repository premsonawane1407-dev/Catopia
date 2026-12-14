// What every one of the Knight's baked clips shares: the stance he is keyed on top of and the tail that streams behind. The sword arm is never keyed by hand
// (it is solved from the sword's path, see move-clip.ts), so these keys cover everything else.
import type { KeyPose } from "../characters/clip";
import { along, arm, leg, merge, tailJoints } from "../characters/clip-kit";
import { KNIGHT } from "../characters/proportions";

export const TAIL = tailJoints(KNIGHT.tailSegments);

/** A standing body (legs, free arm, shoulders) to key on top of. */
export const STANCE: KeyPose = merge(leg("L", 5, -10, 3, 0), leg("R", -4, -7, 4, 6), arm("L", 4, 11, 12, 0), { shoulderR: { z: -3 }, shoulderL: { z: -2 } });

/** A full-body key: the stance with `p` laid over it and the tail streaming (`tx` curls it up, `ty` sways it, degrees). */
export const body = (p: KeyPose, tx = 14, ty = 0): KeyPose => merge(STANCE, p, along(TAIL, "x", tx, 1.4), along(TAIL, "y", ty, 1.2));

/** The same without the stance under it: for clips where the legs are not standing (in the air, crouched). */
export const bare = (p: KeyPose, tx = 14, ty = 0): KeyPose => merge({ shoulderR: { z: -3 }, shoulderL: { z: -2 } }, p, along(TAIL, "x", tx, 1.4), along(TAIL, "y", ty, 1.2));
