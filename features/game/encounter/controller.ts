// The central controller of Act I: Rebirth. It knows which of the sixteen states the encounter is in, how long it has been there, and which state may
// come next, and it promises two things: a state is entered once per run, and a duplicate trigger (a key mashed, a timeline finishing twice, a button
// pressed during a fade) is ignored instead of skipping ahead. It draws nothing and imports nothing from React or three: the cinematics, the fight,
// the sound and the camera register handlers for the states they care about, and the shell feeds it time.
//
// Time runs in fixed 1/60 s steps, like the flame and cloth simulations, so a slow frame and a fast frame play the same encounter.
import { FIRST_STATE, LAST_STATE, NEXT_STATE, ENCOUNTER_STATES, stateIndex, type EncounterState } from "./states";

export const FIXED_DT = 1 / 60;
/** A long frame (a tab coming back, a debugger pause) is spread over at most this many steps (a quarter of a second); the rest is dropped rather than replayed in a burst. */
const MAX_STEPS_PER_UPDATE = 15;
/** The longest single frame the controller believes. */
const MAX_FRAME = 0.25;

export interface StateHandlers {
  /** Once, as the state begins. `from` is the state it came from (null when the encounter starts at a dev jump). */
  enter?: (from: EncounterState | null) => void;
  /** Every fixed step while the state lasts; `stateTime` is the seconds since it began. */
  tick?: (dt: number, stateTime: number) => void;
  /** Once, as the state ends. */
  exit?: (to: EncounterState) => void;
}

export type TransitionKind = "story" | "jump";

export interface Transition {
  from: EncounterState;
  to: EncounterState;
  /** Seconds of encounter time at which it happened. */
  at: number;
  kind: TransitionKind;
}

export type ControllerEvent =
  | { type: "enter"; state: EncounterState; from: EncounterState | null }
  | { type: "exit"; state: EncounterState; to: EncounterState }
  | { type: "blocked"; wanted: EncounterState | "begin"; state: EncounterState; reason: string }
  | { type: "retry"; attempt: number }
  | { type: "finish" }
  | { type: "reset" };

export interface ControllerSnapshot {
  state: EncounterState;
  stateTime: number;
  runTime: number;
  started: boolean;
  finished: boolean;
  jumped: boolean;
  paused: boolean;
  timeScale: number;
  combatAttempt: number;
  blocked: number;
  entered: EncounterState[];
  history: Transition[];
}

export class EncounterController {
  state: EncounterState = FIRST_STATE;
  /** Seconds in the current state (fixed-step time, so pausing and time scaling are honoured). */
  stateTime = 0;
  /** Seconds since the encounter began. */
  runTime = 0;
  paused = false;
  /** 1 is real time; the test hooks use less to look closely and more to skip ahead. */
  timeScale = 1;
  started = false;
  finished = false;
  /** True once a dev jump skipped the straight line, so a run that jumped can never be mistaken for a played one. */
  jumped = false;
  /** The boss fight can be lost and started again; that is a counter inside BOSS_COMBAT, not a re-entry. */
  combatAttempt = 0;
  /** How many triggers were refused (duplicates, wrong state). The tests read it to prove that mashing a key did nothing. */
  blocked = 0;
  readonly history: Transition[] = [];

  private entered = new Set<EncounterState>([FIRST_STATE]);
  private handlers = new Map<EncounterState, StateHandlers[]>();
  private listeners: Array<(e: ControllerEvent) => void> = [];
  private accumulator = 0;

  /** Registers what happens in `state`. Returns a function that takes it away again. */
  on(state: EncounterState, handlers: StateHandlers): () => void {
    const list = this.handlers.get(state) ?? [];
    list.push(handlers);
    this.handlers.set(state, list);
    return () => {
      const l = this.handlers.get(state);
      if (!l) return;
      const i = l.indexOf(handlers);
      if (i >= 0) l.splice(i, 1);
    };
  }

  /** Hears every event (enter, exit, blocked, retry, finish, reset). */
  subscribe(listener: (e: ControllerEvent) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  private emit(e: ControllerEvent): void {
    for (const l of [...this.listeners]) l(e);
  }

  private refuse(wanted: EncounterState | "begin", reason: string): false {
    this.blocked++;
    this.emit({ type: "blocked", wanted, state: this.state, reason });
    return false;
  }

  /** The player used the throne: EXPLORATION to THRONE_INTERACTION. Refused if the act is under way or already played. */
  begin(): boolean {
    if (this.started) return this.refuse("begin", "already started");
    if (this.finished) return this.refuse("begin", "already played");
    if (this.state !== FIRST_STATE) return this.refuse("begin", "not exploring");
    this.started = true;
    return this.moveTo(NEXT_STATE[FIRST_STATE], "story");
  }

  /**
   * Moves on from `expected` to the state that follows it, but only if the encounter is still in `expected`. Every act calls this with its own state
   * when it is done, so a second call (a timeline that ends twice, a pressed key) is refused and does nothing. From the last state it ends the act.
   */
  advanceFrom(expected: EncounterState): boolean {
    if (!this.started) return this.refuse(expected, "not started");
    if (this.finished) return this.refuse(expected, "finished");
    if (this.state !== expected) return this.refuse(expected, `in ${this.state}`);
    if (expected === LAST_STATE) return this.finish();
    return this.moveTo(NEXT_STATE[expected], "story");
  }

  private moveTo(to: EncounterState, kind: TransitionKind): boolean {
    if (this.entered.has(to)) return this.refuse(to, "already entered");
    const from = this.state;
    this.emit({ type: "exit", state: from, to });
    for (const h of [...(this.handlers.get(from) ?? [])]) h.exit?.(to);
    this.entered.add(to);
    this.state = to;
    this.stateTime = 0;
    this.history.push({ from, to, at: this.runTime, kind });
    this.emit({ type: "enter", state: to, from });
    for (const h of [...(this.handlers.get(to) ?? [])]) h.enter?.(from);
    return true;
  }

  private finish(): boolean {
    const from = this.state;
    this.emit({ type: "exit", state: from, to: FIRST_STATE });
    for (const h of [...(this.handlers.get(from) ?? [])]) h.exit?.(FIRST_STATE);
    this.finished = true;
    this.state = FIRST_STATE;
    this.stateTime = 0;
    this.history.push({ from, to: FIRST_STATE, at: this.runTime, kind: "story" });
    this.emit({ type: "finish" });
    return true;
  }

  /**
   * For testing only: starts (or carries on) the encounter in `to`, counting every state before it as passed. The run is marked `jumped`, and the
   * enter handlers of the states it skipped do not run, so whatever `to` needs (the world already gone, the boss already there) is set up by the
   * caller, which the dev hooks do.
   */
  jumpTo(to: EncounterState): boolean {
    if (to === FIRST_STATE) {
      this.reset();
      return true;
    }
    this.started = true;
    this.finished = false;
    this.jumped = true;
    this.entered = new Set(ENCOUNTER_STATES.filter((s) => stateIndex(s) < stateIndex(to)));
    return this.moveTo(to, "jump");
  }

  /** Losing the boss fight: starts it again from the current phase's beginning. Counts, never re-enters. */
  retryCombat(): number {
    if (this.state !== "BOSS_COMBAT") return this.combatAttempt;
    this.combatAttempt++;
    this.emit({ type: "retry", attempt: this.combatAttempt });
    return this.combatAttempt;
  }

  /** Feeds in `dt` seconds of real time; runs as many fixed steps as that makes. */
  update(dt: number): void {
    if (this.paused || !(dt > 0) || !this.started || this.finished) return;
    this.accumulator += Math.min(dt, MAX_FRAME) * this.timeScale;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_STEPS_PER_UPDATE) {
      this.accumulator -= FIXED_DT;
      steps++;
      this.step();
    }
    if (steps === MAX_STEPS_PER_UPDATE) this.accumulator = 0;
  }

  private step(): void {
    this.stateTime += FIXED_DT;
    this.runTime += FIXED_DT;
    const state = this.state;
    for (const h of [...(this.handlers.get(state) ?? [])]) {
      // A handler may end its own state; the rest of this step's handlers are for a state that is over.
      if (this.state !== state) break;
      h.tick?.(FIXED_DT, this.stateTime);
    }
  }

  /** Back to the beginning, keeping whatever is registered. */
  reset(): void {
    this.state = FIRST_STATE;
    this.stateTime = 0;
    this.runTime = 0;
    this.paused = false;
    this.timeScale = 1;
    this.started = false;
    this.finished = false;
    this.jumped = false;
    this.combatAttempt = 0;
    this.blocked = 0;
    this.history.length = 0;
    this.entered = new Set([FIRST_STATE]);
    this.accumulator = 0;
    this.emit({ type: "reset" });
  }

  snapshot(): ControllerSnapshot {
    return {
      state: this.state,
      stateTime: this.stateTime,
      runTime: this.runTime,
      started: this.started,
      finished: this.finished,
      jumped: this.jumped,
      paused: this.paused,
      timeScale: this.timeScale,
      combatAttempt: this.combatAttempt,
      blocked: this.blocked,
      entered: ENCOUNTER_STATES.filter((s) => this.entered.has(s)),
      history: this.history.map((h) => ({ ...h })),
    };
  }
}
