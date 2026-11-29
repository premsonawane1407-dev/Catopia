import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorldAudio, layerLevels, NO_AMBIENCE, type WorldSoundName } from "./world-sounds";

/** A stand-in for the browser's audio: every node accepts any call and counts the oscillators and noise bursts it is asked to start. */
function fakeContext() {
  const started = { oscillators: 0, buffers: 0, gains: 0 };
  const node = (): Record<string, unknown> => {
    const target: Record<string, unknown> = {};
    return new Proxy(target, {
      get(t, key: string) {
        if (key in t) return t[key];
        if (key === "connect") return (to: unknown) => to;
        if (key === "disconnect") return () => undefined;
        if (key === "getChannelData") return () => new Float32Array(64);
        if (key === "start") return () => undefined;
        if (key === "stop") return () => undefined;
        // An audio parameter: setting and ramping do nothing.
        return typeof key === "string" && key !== "then" ? new Proxy(() => undefined, { get: () => () => undefined, set: () => true }) : undefined;
      },
      set(t, key: string, value: unknown) {
        t[key] = value;
        return true;
      },
    });
  };
  const context = {
    currentTime: 0,
    sampleRate: 8000,
    destination: node(),
    createBuffer: (_c: number, length: number) => {
      started.buffers++;
      return { getChannelData: () => new Float32Array(length) };
    },
    createBufferSource: () => {
      started.buffers++;
      return node();
    },
    createGain: () => {
      started.gains++;
      return node();
    },
    createBiquadFilter: () => node(),
    createOscillator: () => {
      started.oscillators++;
      return node();
    },
  };
  return { context: context as unknown as AudioContext, started };
}

describe("what each layer of the place's sound is doing", () => {
  const beach = { sea: 1, wind: 0.6, gulls: 0.7, room: "none" as const };

  it("makes the sea louder near the water and quieter far from it", () => {
    const near = layerLevels(beach, { shore: 1, height: 0 });
    const far = layerLevels(beach, { shore: 0, height: 0 });
    expect(near.waves).toBeGreaterThan(far.waves * 3);
    expect(far.waves).toBeGreaterThan(0);
  });

  it("makes the wind stronger on the heights", () => {
    expect(layerLevels(beach, { shore: 0, height: 1 }).wind).toBeGreaterThan(layerLevels(beach, { shore: 0, height: 0 }).wind);
  });

  it("cuts the sea right back indoors, keeps the tower windy, and gives each closed place its own hum", () => {
    const shop = layerLevels({ ...beach, room: "shop" }, { shore: 1, height: 0 });
    expect(shop.waves).toBeLessThan(0.1);
    expect(shop.room).toBeGreaterThan(0);
    const tower = layerLevels({ ...beach, wind: 1, room: "tower" }, { shore: 0, height: 0 });
    expect(tower.wind).toBeGreaterThan(layerLevels({ ...beach, wind: 1, room: "shop" }, { shore: 0, height: 0 }).wind);
    expect(layerLevels({ ...beach, room: "cave" }, { shore: 0, height: 0 }).room).toBeGreaterThan(shop.room);
  });

  it("is silent in a place with no sea, wind or room, and never passes 1 or goes below 0 whatever it is told", () => {
    expect(layerLevels(NO_AMBIENCE, { shore: 1, height: 1 })).toEqual({ waves: 0, wind: 0, room: 0 });
    for (const shore of [-3, 0, 0.5, 1, 7]) for (const height of [-2, 0, 1, 9]) for (const scene of [beach, { ...beach, room: "cave" as const }]) {
      const l = layerLevels(scene, { shore, height });
      for (const v of Object.values(l)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("the sounds themselves", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("starts the sea, the wind and the hum as soon as it is made, and plays every named sound without trouble", () => {
    const { context, started } = fakeContext();
    const audio = createWorldAudio(context, context.destination, () => 0.5);
    // The waves' and foam's slow swell, the wind's two, and the room's hum.
    expect(started.oscillators).toBeGreaterThanOrEqual(5);
    const names: WorldSoundName[] = ["pickup", "coin", "cast", "splash", "bite", "catch", "miss", "door", "gull", "gulls", "crumbs", "oar", "unlock"];
    for (const name of names) audio.play(name);
    const stats = audio.stats();
    expect(stats.played).toBe(names.length);
    expect(stats.last).toBe("unlock");
    // A gull's cry is several notes; "gulls" is a flock.
    expect(stats.gullCalls).toBe(4);
    audio.stop();
  });

  it("follows the place: the levels it reports are the ones the layers were set to", () => {
    const { context } = fakeContext();
    const audio = createWorldAudio(context, context.destination, () => 0.5);
    audio.setScene({ sea: 1, wind: 0.5, gulls: 0.5, room: "none" });
    audio.setSurroundings({ shore: 1, height: 0 });
    const onShore = audio.stats();
    audio.setSurroundings({ shore: 0, height: 0 });
    expect(audio.stats().waves).toBeLessThan(onShore.waves);
    audio.setScene({ sea: 1, wind: 0, gulls: 0, room: "cave" });
    expect(audio.stats().room).toBeGreaterThan(0);
    audio.stop();
  });

  it("calls the gulls now and then on a beach, never in a room, and stops when stopped", () => {
    const { context } = fakeContext();
    const audio = createWorldAudio(context, context.destination, () => 0.5);
    audio.setScene({ sea: 1, wind: 0.2, gulls: 1, room: "none" });
    // (The first call was timed for a quiet scene, so allow a while for it, then count the rest.)
    vi.advanceTimersByTime(300000);
    const calls = audio.stats().gullCalls;
    expect(calls).toBeGreaterThan(3);
    audio.setScene({ sea: 1, wind: 0, gulls: 1, room: "shop" });
    vi.advanceTimersByTime(60000);
    expect(audio.stats().gullCalls).toBe(calls);
    audio.stop();
    audio.setScene({ sea: 1, wind: 0, gulls: 1, room: "none" });
    vi.advanceTimersByTime(60000);
    expect(audio.stats().gullCalls).toBe(calls);
  });
});
