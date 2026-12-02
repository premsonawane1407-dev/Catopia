// Weathering: what makes stone and plaster look old instead of freshly painted. A material that has been through `weather` gets, in its
// colour: a slow drift of shade and warmth across the whole building (no two stretches of wall alike), a damp, darker, mossier foot to every
// wall, and grimy streaks that run down from ledges. It reads the world position of each fragment and the height of the ground that part of the
// building stands on (the `ground` vertex attribute, see PartList), so it is the same at any height of the hill. Nothing is textured: this is
// colour only, so the chunky pixel texture underneath is untouched.
import type { Material } from "three";

export interface Weathering {
  /** 0 to 1: how damp and mossy the foot of a wall gets. */
  damp: number;
  /** 0 to 1: how strongly the shade drifts across the surface. */
  drift: number;
  /** 0 to 1: how strong the grimy streaks are. */
  streaks: number;
}

export const STONE_WEATHERING: Weathering = { damp: 1, drift: 1, streaks: 1 };
export const ROOF_WEATHERING: Weathering = { damp: 0.9, drift: 0.8, streaks: 0.45 };
export const WOOD_WEATHERING: Weathering = { damp: 0.5, drift: 0.7, streaks: 0.5 };

const NOISE = /* glsl */ `
float wxHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float wxNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wxHash(i), wxHash(i + vec2(1.0, 0.0)), f.x), mix(wxHash(i + vec2(0.0, 1.0)), wxHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/** Adds the weathering to a material that uses vertex colours and has the \`ground\` attribute (a lit material, not a basic one). */
export function weather(material: Material, w: Weathering): void {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float ground;\nvarying float vGround;\nvarying vec3 vWeatherPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vGround = ground;\n  vWeatherPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vGround;\nvarying vec3 vWeatherPos;\n${NOISE}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  {
    float wh = vWeatherPos.y - vGround;
    float n1 = wxNoise(vWeatherPos.xz * 0.23 + vec2(vWeatherPos.y * 0.11, 0.0));
    float n2 = wxNoise(vWeatherPos.xz * 0.95 + vec2(vWeatherPos.y * 0.5, 3.0));
    vec3 wc = diffuseColor.rgb * (1.0 + (${w.drift.toFixed(2)}) * (n1 - 0.5) * 0.5);
    wc *= 1.0 + (${w.drift.toFixed(2)}) * (n2 - 0.5) * 0.16;
    wc *= mix(vec3(1.0), vec3(1.05, 0.98, 0.93), clamp((n1 - 0.5) * 2.0 * (${w.drift.toFixed(2)}), 0.0, 1.0));
    float foot = smoothstep(1.7, 0.0, wh) * ${w.damp.toFixed(2)};
    wc = mix(wc, wc * vec3(0.7, 0.92, 0.64), foot * (0.3 + 0.7 * n2));
    wc *= mix(1.0, 0.7, foot);
    float streak = wxNoise(vec2((vWeatherPos.x + vWeatherPos.z) * 3.1, vWeatherPos.y * 0.33));
    wc *= 1.0 - 0.24 * ${w.streaks.toFixed(2)} * smoothstep(0.55, 0.9, streak) * smoothstep(0.4, 3.5, wh);
    diffuseColor.rgb = wc;
  }`,
      );
  };
  material.customProgramCacheKey = () => `${previousKey()}|weather-${w.damp}-${w.drift}-${w.streaks}`;
}
