// A cut-away round the cat on the screen: anything that stands between the camera and the cat is thinned out in a fine dither, so the cat
// is never lost behind a tree and the tree stays whole everywhere else. The camera looks down from the south, so the woods to the south of
// the cat are exactly what would hide it. (Shadows are drawn by another material, so they stay solid.) The palms' fronds and Gloomwhisk's walls
// do the same thing with a copy of this in their own files; trees use this one.
import type { Material } from "three";
import type { Vec3 } from "../world/stage-constants";

export interface SeeThroughOptions {
  /** How far round the cat on the screen (in world units) the cut-away is fully open... */
  near: number;
  /** ...and where it has closed up again. */
  far: number;
  /** How much of the covering surface is cut away at the very middle (0 to 1; below 1 leaves a faint ghost of it). */
  amount: number;
  /** Tells this material's shader apart from the same material without the cut-away (they must not share a compiled program). */
  key: string;
}

/**
 * Adds the cut-away to a lit material (one with `vViewPosition`, like every standard material). Whatever the material already does to its
 * shader is kept. `focus` is the cat's centre, a live array that the game moves every frame.
 */
export function seeThroughCat(material: Material, focus: Vec3, { near, far, amount, key }: SeeThroughOptions): void {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.uFocus = { value: focus };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uFocus;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  {
    vec3 fragView = -vViewPosition;
    vec3 catView = (viewMatrix * vec4(uFocus, 1.0)).xyz;
    float cover = 1.0 - smoothstep(${near.toFixed(2)}, ${far.toFixed(2)}, length(fragView.xy - catView.xy));
    if (fragView.z > catView.z + 0.2 && cover > 0.0) {
      float dither = fract(dot(gl_FragCoord.xy, vec2(0.7548776662, 0.5698402910)));
      if (dither < cover * ${amount.toFixed(2)}) discard;
    }
  }`,
      );
  };
  material.customProgramCacheKey = () => `${previousKey()}|${key}`;
}
