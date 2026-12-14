// Shows only part of a textured sprite, a pixel at a time, with a glowing edge: a character gathers out of light as the amount rises and comes apart as it falls. Every
// painted pixel of the atlas gets a fixed random threshold (a hash of its position in the picture), and the pixel is drawn only while the amount is above it; the pixels
// just inside the front are tinted with the edge colour. It patches the material once and is driven by one uniform.
import { Color, type MeshBasicMaterial } from "three";

export interface Reveal {
  amount: { value: number };
}

const PATCHED = new WeakMap<MeshBasicMaterial, Reveal>();

/** `cells` is how many threshold cells span the atlas (about one per painted pixel); `edge` the colour of the burning rim. */
export function makeRevealable(material: MeshBasicMaterial, edge: number, cells = 420): Reveal {
  const had = PATCHED.get(material);
  if (had) return had;
  const reveal: Reveal = { amount: { value: 1 } };
  const colour = { value: new Color(edge) };
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    shader.uniforms.uReveal = reveal.amount;
    shader.uniforms.uRevealEdge = colour;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform float uReveal;\nuniform vec3 uRevealEdge;\nfloat rvhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nvoid main() {")
      .replace("#include <map_fragment>", `#include <map_fragment>
  float rvn = rvhash(floor(vMapUv * ${cells.toFixed(1)}));
  if (rvn > uReveal) discard;
  if (uReveal < 0.999 && rvn > uReveal - 0.06) diffuseColor.rgb = mix(diffuseColor.rgb, uRevealEdge, 0.92);`);
  };
  material.customProgramCacheKey = () => "revealable";
  material.needsUpdate = true;
  PATCHED.set(material, reveal);
  return reveal;
}
