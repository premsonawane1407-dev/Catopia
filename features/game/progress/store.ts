// Keeps the player's progress, saves it in the browser after every change and tells the screen. Storage can be missing or throw
// (private windows, blocked cookies): then the game still works, the progress just lasts until the page closes.
import { useSyncExternalStore } from "react";
import { newProgress, parseProgress, type Progress } from "./progress";

export const PROGRESS_KEY = "catopia.progress.v1";

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function browserStorage(): KeyValueStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export interface ProgressStore {
  get(): Progress;
  /** Replaces the progress (validated first) and saves it. */
  set(next: Progress): void;
  /** Changes the progress with a function and saves it. */
  update(change: (current: Progress) => Progress): void;
  /** Forgets everything. */
  reset(): void;
  subscribe(listener: () => void): () => void;
  /** Whether the last save reached the browser's storage. */
  saved(): boolean;
}

/**
 * The new progress, but with every part that did not change being the very same object as before. Progress is validated by a round trip through JSON, which makes fresh arrays and
 * objects for everything; anything keyed on those (the world's map is rebuilt when `collected` changes) would then rebuild on every unrelated change, a coin or a story flag, and stall the
 * game for seconds each time.
 */
export function shareUnchanged(before: Progress, after: Progress): Progress {
  const next = { ...after };
  for (const key of ["items", "collected", "found", "caught", "flags"] as const) {
    if (JSON.stringify(before[key]) === JSON.stringify(after[key])) (next as Record<string, unknown>)[key] = before[key];
  }
  return next;
}

export function createProgressStore(storage: KeyValueStorage | null = browserStorage()): ProgressStore {
  let current: Progress = newProgress();
  try {
    const raw = storage?.getItem(PROGRESS_KEY);
    if (raw) current = parseProgress(JSON.parse(raw));
  } catch {
    current = newProgress();
  }
  let saved = false;
  const listeners = new Set<() => void>();
  const write = () => {
    saved = false;
    try {
      storage?.setItem(PROGRESS_KEY, JSON.stringify(current));
      saved = storage !== null;
    } catch {
      saved = false;
    }
    for (const l of listeners) l();
  };
  return {
    get: () => current,
    set(next) {
      const valid = parseProgress(JSON.parse(JSON.stringify(next)));
      if (JSON.stringify(valid) === JSON.stringify(current)) return;
      current = shareUnchanged(current, valid);
      write();
    },
    update(change) {
      this.set(change(current));
    },
    reset() {
      current = newProgress();
      write();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    saved: () => saved,
  };
}

/** The progress as React state: the screen redraws when it changes. */
export function useProgress(store: ProgressStore): Progress {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
