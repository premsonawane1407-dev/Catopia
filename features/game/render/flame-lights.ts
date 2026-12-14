// Lighting by every flame: a castle has dozens of candles, torches and sconces, and a real light for each would be far too many for a forward renderer (every light is
// worked out for every pixel of everything). So the few nearest to the cat are lit properly, in the pixel shader of every material that wants them (the stone,
// the iron, the cloth, the marble floor, the cat): the same physically based lighting three.js uses for its own lights (diffuse and the specular highlight of the
// material's own roughness, so polished marble and brass catch every flame), with no shadow. The set of nearest lights changes as the cat walks, and each light
// fades in and out as it joins or leaves it, so nothing ever pops. Each flame's light flickers with its flame.
import { Vector3, Vector4, type Camera, type MeshStandardMaterial } from "three";

/** How many flames' light a material can take at once (a uniform array in the shader). */
export const FLAME_SLOTS = 16;

export interface FlameLightSource {
  /** Where the flame burns, in the world. */
  x: number;
  y: number;
  z: number;
  /** How far its light reaches. */
  radius: number;
  /** How bright it is (a candle stand 4, a brazier 26). */
  power: number;
  /** Its flicker's phase (see `flicker` in kingdom/fire-sources.ts). */
  seed: number;
  /** How much of a place in the set it holds right now (0 to 1), eased as the set changes. */
  weight: number;
  /** Lit or not: a flame that is out sheds no light. */
  on: boolean;
}

interface FlameLightRig {
  uniforms: {
    uFlamePos: { value: Vector4[] };
    uFlameCol: { value: Vector3[] };
    uFlameCount: { value: number };
  };
  sources: FlameLightSource[];
  /** How many slots may be used at the current quality (0 turns the lights off). */
  slots: number;
}

/** The one rig the game's materials read (like the day's live look): the castle fills `sources`, the rig is updated once a frame. */
export const flameLights: FlameLightRig = {
  uniforms: {
    uFlamePos: { value: Array.from({ length: FLAME_SLOTS }, () => new Vector4()) },
    uFlameCol: { value: Array.from({ length: FLAME_SLOTS }, () => new Vector3()) },
    uFlameCount: { value: 0 },
  },
  sources: [],
  slots: FLAME_SLOTS,
};

export function setFlameSources(sources: FlameLightSource[]): void {
  flameLights.sources = sources;
  flameLights.uniforms.uFlameCount.value = 0;
}

/** The flame's own flicker (the same multiplier the flame's body uses: see kingdom/fire-sources.ts). */
function flickerOf(seconds: number, seed: number): number {
  const s = seed * 40;
  return 0.84 + 0.16 * (Math.sin(seconds * 9.1 + s) * 0.45 + Math.sin(seconds * 5.3 + s * 1.7) * 0.35 + Math.sin(seconds * 17.3 + s * 0.6) * 0.2);
}

const warm = { r: 1.0, g: 0.5, b: 0.17 };
const tmp = new Vector3();
const order: number[] = [];
let score = new Float32Array(256);

/**
 * Chooses the nearest lit flames to the cat, eases their weights, and writes them (in the camera's own space) into the shader's arrays. Call once a frame,
 * after the camera has moved. `gust` (0 to 1) makes them lean on the draught a little.
 */
export function updateFlameLights(camera: Camera, focus: readonly [number, number, number], seconds: number, dt: number, gust = 0): void {
  const rig = flameLights;
  const slots = Math.min(rig.slots, FLAME_SLOTS);
  const sources = rig.sources;
  if (sources.length === 0 || slots === 0) {
    rig.uniforms.uFlameCount.value = 0;
    return;
  }
  // rank by distance to the cat (nearer is more important); a far flame still matters if it is big
  order.length = 0;
  if (score.length < sources.length) score = new Float32Array(sources.length * 2);
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    const dx = s.x - focus[0];
    const dy = s.y - focus[1];
    const dz = s.z - focus[2];
    score[i] = s.on ? (dx * dx + dy * dy + dz * dz) / (s.radius * s.radius) : 1e9;
    order.push(i);
  }
  order.sort((a, b) => score[a] - score[b]);
  const ease = 1 - Math.exp(-dt * 5);
  const chosen: number[] = [];
  for (let r = 0; r < order.length; r++) {
    const s = sources[order[r]];
    const wanted = r < slots - 2 && score[order[r]] < 9 ? 1 : 0;
    s.weight += (wanted - s.weight) * ease;
    if (s.weight > 0.015 && chosen.length < slots) chosen.push(order[r]);
  }
  camera.updateMatrixWorld();
  const view = camera.matrixWorldInverse;
  for (let k = 0; k < chosen.length; k++) {
    const s = sources[chosen[k]];
    tmp.set(s.x, s.y, s.z).applyMatrix4(view);
    rig.uniforms.uFlamePos.value[k].set(tmp.x, tmp.y, tmp.z, s.radius);
    const power = s.power * s.weight * flickerOf(seconds, s.seed) * (1 - gust * 0.12);
    rig.uniforms.uFlameCol.value[k].set(warm.r * power, warm.g * power, warm.b * power);
  }
  rig.uniforms.uFlameCount.value = chosen.length;
}

const GLSL_PARS = /* glsl */ `
#define FLAME_SLOTS ${FLAME_SLOTS}
uniform vec4 uFlamePos[FLAME_SLOTS];
uniform vec3 uFlameCol[FLAME_SLOTS];
uniform int uFlameCount;
`;

// Appended right after three's own lights are done: each flame is one more punctual light with a smooth cut-off at its radius.
const GLSL_LOOP = /* glsl */ `
#if defined( RE_Direct )
{
  for (int fi = 0; fi < FLAME_SLOTS; fi++) {
    if (fi >= uFlameCount) break;
    vec3 flameL = uFlamePos[fi].xyz - geometryPosition;
    float flameD = length(flameL);
    float flameR = uFlamePos[fi].w;
    if (flameD < flameR) {
      float flameW = clamp(1.0 - pow(flameD / flameR, 4.0), 0.0, 1.0);
      IncidentLight flameLight;
      flameLight.direction = flameL / flameD;
      flameLight.color = uFlameCol[fi] * (flameW * flameW / (flameD * flameD + 0.35));
      RE_Direct( flameLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
}
#endif
`;

/** Makes a standard material take the light of the nearest flames (see `updateFlameLights`). Safe to call on a material that already has its own `onBeforeCompile`. */
export function withFlameLights(material: MeshStandardMaterial): void {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.uFlamePos = flameLights.uniforms.uFlamePos;
    shader.uniforms.uFlameCol = flameLights.uniforms.uFlameCol;
    shader.uniforms.uFlameCount = flameLights.uniforms.uFlameCount;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${GLSL_PARS}`).replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>\n${GLSL_LOOP}`);
  };
  material.customProgramCacheKey = () => `${previousKey()}|flames-${FLAME_SLOTS}`;
  material.needsUpdate = true;
}

/** A display case's own lamp (it has no flame to show): a soft light close to the relic that reaches only a little way, so what is in the case is seen. */
export const CASE_LAMP = { power: 1.7, radius: 3 } as const;

/** The flames' light, by kind of fire: how bright and how far it reaches. */
export const FLAME_POWER: Record<string, { power: number; radius: number }> = {
  torch: { power: 16, radius: 9 },
  sconce: { power: 8, radius: 6.5 },
  brazier: { power: 28, radius: 11 },
  candle: { power: 5.5, radius: 6 },
  taper: { power: 2.2, radius: 4.2 },
  chandelier: { power: 30, radius: 13 },
};
