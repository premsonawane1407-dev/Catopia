// The conversation between the Knight and the Sovereign as data (the words are placeholders to be replaced; nothing else depends on them), and a runner that
// types a line out, finishes it when the player presses, and moves on when pressed again. Pure: time is fed in, and the view is plain data.
import type { DialogueView } from "./state";

export interface Line {
  speaker: string;
  text: string;
}

export const SOVEREIGN = "The Fallen Sovereign";
export const KNIGHT = "The Forgotten Knight";

export const SCRIPT: readonly Line[] = [
  { speaker: SOVEREIGN, text: "You woke the throne, little ghost. It has waited a very long time for someone brave enough to try." },
  { speaker: KNIGHT, text: "I remember a crown. A hall full of light. A name that is not mine." },
  { speaker: SOVEREIGN, text: "I was sovereign here, until the kingdom forgot me. Now I will be the last thing it remembers." },
  { speaker: KNIGHT, text: "Then let it remember you as a queen, not as a curse." },
  { speaker: SOVEREIGN, text: "Come, forgotten one. Let us see what is left of you." },
];

/** Characters a second. */
export const TYPE_SPEED = 42;

export class DialogueRunner {
  private index = 0;
  private time = 0;
  private finished = false;

  constructor(private readonly lines: readonly Line[] = SCRIPT) {}

  get done(): boolean {
    return this.finished;
  }

  /** How many characters of the current line are showing. */
  private chars(): number {
    return Math.min(this.lines[this.index].text.length, Math.floor(this.time * TYPE_SPEED));
  }

  get complete(): boolean {
    return !this.finished && this.chars() >= this.lines[this.index].text.length;
  }

  update(dt: number): void {
    if (!this.finished) this.time += dt;
  }

  /** A press: finishes the line if it is still typing, otherwise moves to the next; after the last it ends the conversation. Returns whether the conversation just ended. */
  advance(): boolean {
    if (this.finished) return false;
    if (!this.complete) {
      this.time = this.lines[this.index].text.length / TYPE_SPEED;
      return false;
    }
    if (this.index >= this.lines.length - 1) {
      this.finished = true;
      return true;
    }
    this.index++;
    this.time = 0;
    return false;
  }

  view(): DialogueView | null {
    if (this.finished) return null;
    const line = this.lines[this.index];
    const n = this.chars();
    return { speaker: line.speaker, shown: line.text.slice(0, n), full: line.text, complete: n >= line.text.length, index: this.index, total: this.lines.length };
  }

  reset(): void {
    this.index = 0;
    this.time = 0;
    this.finished = false;
  }
}
