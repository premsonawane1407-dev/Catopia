// The sound of the places: waves on the shore, wind, gulls, and the small sounds of doing things (a float splashing, a coin, a
// shell picked up). All of it is made in code from noise and a few tones, so there are no sound files and no licences to track.
// It plays into the game's own sound path, so pausing quiets it and the Sound switch silences it, like the music.

export interface AmbienceScene {
  /** How loud the sea is here, the wind and the gulls (0 to 1). */
  sea: number;
  wind: number;
  gulls: number;
  /** A closed place has its own quiet sound. */
  room: "none" | "shop" | "tower" | "cave";
}

export const NO_AMBIENCE: AmbienceScene = { sea: 0, wind: 0, gulls: 0, room: "none" };

/** Where the cat is, as far as the sound cares: 1 right at the water's edge, 0 far from it; and how high (0 to 1). */
export interface Surroundings {
  shore: number;
  height: number;
}

export type WorldSoundName = "pickup" | "coin" | "cast" | "splash" | "bite" | "catch" | "miss" | "door" | "gull" | "gulls" | "crumbs" | "oar" | "unlock";

export interface WorldAudio {
  setScene(scene: AmbienceScene): void;
  setSurroundings(near: Surroundings): void;
  play(name: WorldSoundName): void;
  /** What the layers are doing now (for checking it is wired up): the level each is set to, and how many sounds have been played. */
  stats(): { waves: number; wind: number; room: number; played: number; last: WorldSoundName | null; gullCalls: number };
  stop(): void;
}

/** How far the gull calls come apart, in seconds (shorter the more gulls). */
export const GULL_GAP_SECONDS: readonly [number, number] = [5, 15];

/** The level each layer should have in a scene, given where the cat stands. Pure, so it can be checked. */
export function layerLevels(scene: AmbienceScene, near: Surroundings): { waves: number; wind: number; room: number } {
  const shore = Math.min(1, Math.max(0, near.shore));
  const height = Math.min(1, Math.max(0, near.height));
  const closed = scene.room !== "none";
  return {
    // The sea is loud on the beach, a murmur far from it, and cut right back indoors.
    waves: closed ? 0.04 * scene.sea : scene.sea * (0.06 + 0.5 * shore),
    wind: closed ? (scene.room === "tower" ? 0.26 * scene.wind : 0.02 * scene.wind) : scene.wind * (0.1 + 0.3 * height + 0.12 * shore),
    room: closed ? (scene.room === "cave" ? 0.5 : scene.room === "tower" ? 0.3 : 0.25) : 0,
  };
}

function noiseBuffer(context: AudioContext, seconds: number): AudioBuffer {
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  let a = 0x2f6e2b1;
  for (let i = 0; i < data.length; i++) {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    data[i] = (a / 4294967296) * 2 - 1;
  }
  return buffer;
}

export function createWorldAudio(context: AudioContext, destination: AudioNode, random: () => number = Math.random): WorldAudio {
  const out = context.createGain();
  out.gain.value = 1;
  out.connect(destination);
  const noise = noiseBuffer(context, 3);
  const sources: AudioScheduledSourceNode[] = [];

  const loopNoise = (): AudioBufferSourceNode => {
    const s = context.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.start(0, random() * 2);
    sources.push(s);
    return s;
  };
  const lfo = (hz: number, depth: number, target: AudioParam) => {
    const o = context.createOscillator();
    o.frequency.value = hz;
    const g = context.createGain();
    g.gain.value = depth;
    o.connect(g);
    g.connect(target);
    o.start();
    sources.push(o);
  };

  // The waves: low rumbling swash that swells and falls about every nine seconds, with a higher hiss of foam a little out of step.
  const waves = context.createGain();
  waves.gain.value = 0;
  waves.connect(out);
  const swash = context.createBiquadFilter();
  swash.type = "lowpass";
  swash.frequency.value = 520;
  const swashGain = context.createGain();
  swashGain.gain.value = 0.55;
  loopNoise().connect(swash);
  swash.connect(swashGain);
  swashGain.connect(waves);
  lfo(0.11, 0.4, swashGain.gain);
  const foam = context.createBiquadFilter();
  foam.type = "bandpass";
  foam.frequency.value = 2600;
  foam.Q.value = 0.5;
  const foamGain = context.createGain();
  foamGain.gain.value = 0.16;
  loopNoise().connect(foam);
  foam.connect(foamGain);
  foamGain.connect(waves);
  lfo(0.13, 0.12, foamGain.gain);

  // The wind: breathy mid noise that rises and falls.
  const wind = context.createGain();
  wind.gain.value = 0;
  wind.connect(out);
  const windFilter = context.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 420;
  windFilter.Q.value = 0.7;
  const windGain = context.createGain();
  windGain.gain.value = 0.6;
  loopNoise().connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(wind);
  lfo(0.07, 0.35, windGain.gain);
  lfo(0.05, 140, windFilter.frequency);

  // A closed room's quiet: a very low hum (a cave also drips, a shop creaks, see below).
  const room = context.createGain();
  room.gain.value = 0;
  room.connect(out);
  const hum = context.createOscillator();
  hum.type = "sine";
  hum.frequency.value = 96;
  const humGain = context.createGain();
  humGain.gain.value = 0.05;
  hum.connect(humGain);
  humGain.connect(room);
  hum.start();
  sources.push(hum);

  let scene: AmbienceScene = NO_AMBIENCE;
  let near: Surroundings = { shore: 0, height: 0 };
  let played = 0;
  let last: WorldSoundName | null = null;
  let gullCalls = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let stopped = false;

  const apply = () => {
    const levels = layerLevels(scene, near);
    const now = context.currentTime;
    for (const [node, level] of [[waves, levels.waves], [wind, levels.wind], [room, levels.room]] as const) {
      node.gain.cancelScheduledValues(now);
      node.gain.setTargetAtTime(level, now, 0.8);
    }
  };

  // ---- one-off sounds

  const env = (gain: GainNode, start: number, attack: number, hold: number, release: number, peak: number) => {
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.setValueAtTime(peak, start + attack + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + hold + release);
  };
  const tone = (at: number, from: number, to: number, seconds: number, peak: number, type: OscillatorType = "sine") => {
    const o = context.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + seconds);
    const g = context.createGain();
    env(g, at, 0.012, seconds * 0.3, seconds * 0.7, peak);
    o.connect(g);
    g.connect(out);
    o.start(at);
    o.stop(at + seconds + 0.05);
  };
  const burst = (at: number, seconds: number, freq: number, q: number, peak: number, type: BiquadFilterType = "bandpass") => {
    const s = context.createBufferSource();
    s.buffer = noise;
    const f = context.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = context.createGain();
    env(g, at, 0.01, seconds * 0.2, seconds * 0.8, peak);
    s.connect(f);
    f.connect(g);
    g.connect(out);
    s.start(at, random() * 2);
    s.stop(at + seconds + 0.05);
  };
  /** A gull's cry: a few short, falling, rasping notes with a wobble. */
  const gullCry = (at: number, notes = 2 + Math.floor(random() * 2)) => {
    for (let n = 0; n < notes; n++) {
      const t = at + n * 0.3;
      const base = 1500 + random() * 500;
      const o = context.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(base * 1.25, t);
      o.frequency.exponentialRampToValueAtTime(base * 0.8, t + 0.26);
      const vib = context.createOscillator();
      vib.frequency.value = 22;
      const vibGain = context.createGain();
      vibGain.gain.value = 60;
      vib.connect(vibGain);
      vibGain.connect(o.frequency);
      const f = context.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = base;
      f.Q.value = 3;
      const g = context.createGain();
      env(g, t, 0.03, 0.08, 0.17, 0.05 + 0.03 * random());
      o.connect(f);
      f.connect(g);
      g.connect(out);
      o.start(t);
      vib.start(t);
      o.stop(t + 0.4);
      vib.stop(t + 0.4);
    }
  };

  const play = (name: WorldSoundName) => {
    played += 1;
    last = name;
    const t = context.currentTime + 0.01;
    switch (name) {
      case "pickup":
        tone(t, 660, 990, 0.16, 0.12);
        tone(t + 0.09, 880, 1320, 0.2, 0.1);
        break;
      case "coin":
        tone(t, 1320, 1320, 0.1, 0.09, "triangle");
        tone(t + 0.07, 1760, 1760, 0.24, 0.1, "triangle");
        break;
      case "cast":
        burst(t, 0.34, 1800, 0.6, 0.13);
        burst(t + 0.34, 0.25, 420, 0.7, 0.2, "lowpass");
        break;
      case "splash":
        burst(t, 0.3, 700, 0.5, 0.22, "lowpass");
        burst(t + 0.02, 0.18, 3000, 0.7, 0.07);
        break;
      case "bite":
        tone(t, 880, 880, 0.1, 0.12, "triangle");
        tone(t + 0.12, 1175, 1175, 0.18, 0.12, "triangle");
        burst(t, 0.12, 900, 0.5, 0.1, "lowpass");
        break;
      case "catch":
        burst(t, 0.3, 900, 0.5, 0.2, "lowpass");
        tone(t + 0.1, 523, 784, 0.16, 0.11);
        tone(t + 0.22, 659, 1047, 0.26, 0.11);
        break;
      case "miss":
        tone(t, 330, 220, 0.3, 0.09, "triangle");
        break;
      case "door":
        burst(t, 0.1, 260, 1.2, 0.2, "lowpass");
        tone(t + 0.08, 180, 140, 0.18, 0.1, "triangle");
        break;
      case "gull":
        gullCry(t);
        gullCalls += 1;
        break;
      case "gulls":
        gullCry(t, 3);
        gullCry(t + 0.5, 2);
        gullCry(t + 0.95, 3);
        gullCalls += 3;
        break;
      case "crumbs":
        for (let i = 0; i < 6; i++) burst(t + i * 0.05 + random() * 0.04, 0.06, 2400 + random() * 1500, 1.2, 0.06);
        break;
      case "oar":
        burst(t, 0.25, 600, 0.6, 0.1, "lowpass");
        break;
      case "unlock":
        tone(t, 880, 880, 0.08, 0.1, "triangle");
        tone(t + 0.09, 1319, 1319, 0.08, 0.1, "triangle");
        tone(t + 0.2, 1760, 1760, 0.3, 0.11, "triangle");
        break;
    }
  };

  // ---- the little life of a place: gulls calling now and then, and a cave's drips.
  const later = (ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!stopped) fn();
    }, ms);
    timers.add(id);
  };
  const scheduleGull = () => {
    const [lo, hi] = GULL_GAP_SECONDS;
    const busy = Math.max(0.2, scene.gulls);
    later(((lo + random() * (hi - lo)) / busy) * 1000, () => {
      if (scene.gulls > 0 && scene.room === "none") {
        // Far off, so quieter than a call made on purpose.
        const t = context.currentTime + 0.02;
        gullCry(t, 2 + Math.floor(random() * 2));
        gullCalls += 1;
      }
      scheduleGull();
    });
  };
  const scheduleDrip = () => {
    later(1500 + random() * 3500, () => {
      if (scene.room === "cave") {
        const t = context.currentTime + 0.02;
        const f = 900 + random() * 900;
        tone(t, f, f * 0.7, 0.14, 0.06);
        tone(t + 0.19, f, f * 0.7, 0.18, 0.03);
      } else if (scene.room === "shop" && random() < 0.4) {
        // A board creaks.
        tone(context.currentTime + 0.02, 150 + random() * 40, 110, 0.35, 0.03, "triangle");
      }
      scheduleDrip();
    });
  };
  scheduleGull();
  scheduleDrip();

  return {
    setScene(next) {
      scene = next;
      apply();
    },
    setSurroundings(next) {
      near = next;
      apply();
    },
    play,
    stats: () => {
      const levels = layerLevels(scene, near);
      return { ...levels, played, last, gullCalls };
    },
    stop() {
      stopped = true;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      for (const s of sources) {
        try {
          s.stop();
        } catch {
          /* already stopped */
        }
      }
      out.disconnect();
    },
  };
}
