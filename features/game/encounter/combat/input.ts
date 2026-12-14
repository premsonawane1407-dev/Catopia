// What the player is asking for, one frame at a time, and a short memory of recent presses so a button pressed a little early still counts. The shell turns
// keyboard, gamepad and touch into `InputFrame`s; the simulation never sees a device.
export const BUTTONS = ["light", "heavy", "jump", "dash", "throw", "magic"] as const;
export type Button = (typeof BUTTONS)[number];

export interface InputFrame {
  /** The direction the player wants to move, on the floor in world space; length 0 to 1. */
  moveX: number;
  moveZ: number;
  held: Record<Button, boolean>;
  /** Buttons that went down this frame. */
  pressed: Record<Button, boolean>;
  released: Record<Button, boolean>;
}

const flags = (): Record<Button, boolean> => ({ light: false, heavy: false, jump: false, dash: false, throw: false, magic: false });

export function emptyInput(): InputFrame {
  return { moveX: 0, moveZ: 0, held: flags(), pressed: flags(), released: flags() };
}

/**
 * Remembers when each button was last pressed (in simulation frames). `consume` answers "was it pressed within the last `window` frames?" and forgets the
 * press, so one press starts one thing. A press made during a move's recovery is still there when the move's cancel window opens.
 */
export class InputBuffer {
  private last: Record<Button, number> = { light: -1e9, heavy: -1e9, jump: -1e9, dash: -1e9, throw: -1e9, magic: -1e9 };

  record(frame: number, input: InputFrame): void {
    for (const b of BUTTONS) if (input.pressed[b]) this.last[b] = frame;
  }

  /** Whether `button` was pressed within `window` frames before (and including) `frame`. */
  has(button: Button, frame: number, window: number): boolean {
    return frame - this.last[button] <= window;
  }

  consume(button: Button, frame: number, window: number): boolean {
    if (!this.has(button, frame, window)) return false;
    this.last[button] = -1e9;
    return true;
  }

  /** Forgets a press without using it. */
  clear(button?: Button): void {
    if (button) this.last[button] = -1e9;
    else for (const b of BUTTONS) this.last[b] = -1e9;
  }

  /** The frame a button was last pressed (for the tests). */
  lastPress(button: Button): number {
    return this.last[button];
  }
}
