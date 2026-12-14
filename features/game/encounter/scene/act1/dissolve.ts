// The world's dissolve: a front that sweeps out from a point and eats the geometry away, with a noisy edge and a glowing rim, or (in reverse) builds it back out from
// the same point. It is installed on a material once (it patches the shader, chaining whatever patch was already there) and driven by one shared set of uniforms that the
// scene fills from the encounter's live values each frame. Geometry beyond the front is discarded, so nothing draws, nothing shades and nothing casts a shadow it should
// not (the hall's meshes cast none). Fragment-only cost: a few noise lookups on materials that opt in.
import { Color, Vector3, type Material, type WebGLProgramParametersWithUniforms } from "three";

export interface DissolveUniforms {
  center: { value: Vector3 };
  radius: { value: number };
  edge: { value: number };
  /** 1 while it is running (so an idle world pays nothing but a branch), 0 otherwise. */
  active: { value: number };
  /** 1 builds the world out from the centre instead of taking it away. */
  reverse: { value: number };
  color: { value: Color };
}

export function createDissolveUniforms(): DissolveUniforms {
  return { center: { value: new Vector3() }, radius: { value: 0 }, edge: { value: 2.2 }, active: { value: 0 }, reverse: { value: 0 }, color: { value: new Color(1.0, 0.32, 0.4) } };
}

const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vDissolvePos;
uniform vec3 uDissolveCenter;
uniform float uDissolveRadius;
uniform float uDissolveEdge;
uniform float uDissolveActive;
uniform float uDissolveReverse;
uniform vec3 uDissolveColor;
float dhash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dhash(i), dhash(i + vec3(1,0,0)), f.x), mix(dhash(i + vec3(0,1,0)), dhash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dhash(i + vec3(0,0,1)), dhash(i + vec3(1,0,1)), f.x), mix(dhash(i + vec3(0,1,1)), dhash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const PATCHED = new WeakSet<Material>();

/** Makes `material` dissolve with `uniforms`. Safe to call once per material; chains an existing onBeforeCompile. */
export function makeDissolvable(material: Material, uniforms: DissolveUniforms): void {
  if (PATCHED.has(material)) return;
  PATCHED.add(material);
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey?.bind(material);
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
    previous?.call(material, shader, renderer);
    shader.uniforms.uDissolveCenter = uniforms.center;
    shader.uniforms.uDissolveRadius = uniforms.radius;
    shader.uniforms.uDissolveEdge = uniforms.edge;
    shader.uniforms.uDissolveActive = uniforms.active;
    shader.uniforms.uDissolveReverse = uniforms.reverse;
    shader.uniforms.uDissolveColor = uniforms.color;
    shader.vertexShader = shader.vertexShader.replace("void main() {", "varying vec3 vDissolvePos;\nvoid main() {").replace("#include <begin_vertex>", "#include <begin_vertex>\n  vDissolvePos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", FRAGMENT_HEAD + "void main() {\n  float dissolveGlow = 0.0;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  if (uDissolveActive > 0.5) {
    float dd = distance(vDissolvePos, uDissolveCenter);
    float dn = dnoise(vDissolvePos * 2.1) * 0.75 + dnoise(vDissolvePos * 6.3) * 0.35;
    float front = uDissolveRadius + (dn - 0.55) * uDissolveEdge * 1.6;
    // forward: gone where the front has passed (nearer than it); reverse: gone where it has not yet arrived (farther than it)
    float gone = uDissolveReverse > 0.5 ? dd - front : front - dd;
    if (gone > 0.0) discard;
    dissolveGlow = 1.0 - smoothstep(0.0, uDissolveEdge * 0.6, -gone);
  }`,
      )
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  gl_FragColor.rgb += uDissolveColor * dissolveGlow * dissolveGlow * 2.2;");
  };
  material.customProgramCacheKey = () => `${previousKey?.() ?? ""}|dissolve`;
  material.needsUpdate = true;
}

/** Writes the encounter's live dissolve into the shared uniforms. */
export function applyDissolve(u: DissolveUniforms, d: { active: boolean; center: [number, number, number]; radius: number; edge: number; reverse: boolean }): void {
  u.active.value = d.active ? 1 : 0;
  u.reverse.value = d.reverse ? 1 : 0;
  u.radius.value = d.radius;
  u.edge.value = d.edge;
  u.center.value.set(d.center[0], d.center[1], d.center[2]);
}
