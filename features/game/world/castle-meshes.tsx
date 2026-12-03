// Gloomwhisk Castle as it appears in the scene: five merged meshes (stone, slate roofs, wood, plain things like ivy and iron, and the
// windows, which are lit and drawn without lighting so they bloom). Built once per map from the castle's data. The camera looks down from
// the south, so a wall or a tower between the camera and the cat would hide it: anything that would is thinned out in a fine dither
// around the cat, the same way the palm fronds are, so the cat is always seen and the castle stays whole everywhere else.
import { useEffect, useMemo } from "react";
import { BufferGeometry, DoubleSide, MeshBasicMaterial, type Material } from "three";
import { ROOF_WEATHERING, STONE_WEATHERING, WOOD_WEATHERING, weather, type Weathering } from "../render/weathering";
import { Chunked } from "./chunked";
import { createSurfaceMaterial, type SurfaceTextures } from "../render/surface-material";
import { buildCastleGeometries } from "./castle-geometry";
import { hasCastle, type CastleSpecs } from "./map/castle";
import type { Vec3 } from "./stage-constants";

/** How far round the cat on the screen the cut-away reaches: fully open inside the first number, solid beyond the second. */
const SEE_THROUGH_NEAR = 1.7;
const SEE_THROUGH_FAR = 4.2;

function seeThrough(material: Material, focus: Vec3, basic: boolean): void {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.uFocus = { value: focus };
    const where = basic ? "vSeePos" : "(-vViewPosition)";
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform vec3 uFocus;${basic ? "\nvarying vec3 vSeePos;" : ""}`)
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  {
    vec3 fragView = ${where};
    vec3 catView = (viewMatrix * vec4(uFocus, 1.0)).xyz;
    float cover = 1.0 - smoothstep(${SEE_THROUGH_NEAR.toFixed(2)}, ${SEE_THROUGH_FAR.toFixed(2)}, length(fragView.xy - catView.xy));
    if (fragView.z > catView.z + 0.2 && cover > 0.0) {
      float dither = fract(dot(gl_FragCoord.xy, vec2(0.7548776662, 0.5698402910)));
      if (dither < cover * 0.95) discard;
    }
  }`,
      );
    if (basic) {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSeePos;").replace("#include <project_vertex>", "#include <project_vertex>\n  vSeePos = mvPosition.xyz;");
    }
  };
  material.customProgramCacheKey = () => `${previousKey()}|castle-see-through`;
}

export function CastleMeshes({ textures, castle, focus }: { textures: SurfaceTextures; castle: CastleSpecs; focus: Vec3 }) {
  const present = hasCastle(castle);
  const geometries = useMemo(() => (present ? buildCastleGeometries(castle) : null), [castle, present]);
  const materials = useMemo(() => {
    const make = (profile: "stone" | "wood" | "none" | "roof" | "daub", weathering?: Weathering) => {
      const m = createSurfaceMaterial({ profile, textures, vertexColors: true });
      if (weathering) weather(m, weathering);
      seeThrough(m, focus, false);
      return m;
    };
    const glow = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: DoubleSide });
    seeThrough(glow, focus, true);
    return { stone: make("stone", STONE_WEATHERING), slate: make("roof", ROOF_WEATHERING), plaster: make("daub", STONE_WEATHERING), wood: make("wood", WOOD_WEATHERING), plain: make("none"), glow };
  }, [textures, focus]);
  useEffect(() => {
    return () => {
      if (geometries) Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries]);
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  if (!geometries) return null;
  const has = (g: BufferGeometry) => Boolean(g.getAttribute("position"));
  return (
    <group>
      {has(geometries.stone) && <Chunked geometry={geometries.stone} material={materials.stone} castShadow receiveShadow />}
      {has(geometries.slate) && <Chunked geometry={geometries.slate} material={materials.slate} castShadow receiveShadow />}
      {has(geometries.plaster) && <Chunked geometry={geometries.plaster} material={materials.plaster} castShadow receiveShadow />}
      {has(geometries.wood) && <Chunked geometry={geometries.wood} material={materials.wood} castShadow receiveShadow />}
      {has(geometries.plain) && <Chunked geometry={geometries.plain} material={materials.plain} castShadow receiveShadow />}
      {has(geometries.glow) && <Chunked geometry={geometries.glow} material={materials.glow} />}
    </group>
  );
}
