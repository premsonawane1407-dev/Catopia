// The materials the fighters are drawn with. Solid parts use a stepped (toon) light ramp over their baked vertex colours, so the shading reads as bands
// and sits with the game's pixel-3D look; glow parts are unlit and brighter than white, so the post stack's bloom picks them up. Shared by every fighter.
import { Color, DataTexture, DoubleSide, MeshBasicMaterial, MeshToonMaterial, NearestFilter, RedFormat, type Material, type Texture } from "three";

let ramp: DataTexture | null = null;

/** Four light steps, hard-edged: shadow, half-shadow, lit, highlight. */
function lightRamp(): DataTexture {
  if (!ramp) {
    const data = new Uint8Array([70, 130, 200, 255]);
    ramp = new DataTexture(data, data.length, 1, RedFormat);
    ramp.minFilter = NearestFilter;
    ramp.magFilter = NearestFilter;
    ramp.generateMipmaps = false;
    ramp.needsUpdate = true;
  }
  return ramp;
}

export interface FighterMaterials {
  solid: MeshToonMaterial;
  glow: MeshBasicMaterial;
  /** Makes a material for simulated cloth: double-sided, shaded the same way, wearing `map` (whose transparent parts are cut out). */
  cloth: (map: Texture) => MeshToonMaterial;
  /** Every material made, so the owner can dispose them. */
  all: Material[];
}

/**
 * A thin coloured light along the edges that face away from the camera. Against a dark background a black cat in dark armour would vanish; the rim is what
 * keeps the silhouette readable (the concept sheet does the same with a thin cold or hot edge light).
 */
function addRim(material: MeshToonMaterial, color: Color, strength: number): void {
  const uniform = { value: color };
  const power = { value: strength };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = uniform;
    shader.uniforms.uRimStrength = power;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;")
      .replace("#include <opaque_fragment>", "float rimDot = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));\noutgoingLight += uRimColor * pow(rimDot, 2.6) * uRimStrength;\n#include <opaque_fragment>");
  };
  material.customProgramCacheKey = () => "fighter-rim";
}

export function createFighterMaterials(rim: { color: string; strength?: number } = { color: "#7fb8ff" }): FighterMaterials {
  const solid = new MeshToonMaterial({ vertexColors: true, gradientMap: lightRamp() });
  const glow = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new Color(2.4, 2.4, 2.4) });
  addRim(solid, new Color(rim.color), rim.strength ?? 0.9);
  const all: Material[] = [solid, glow];
  const cloth = (map: Texture) => {
    const m = new MeshToonMaterial({ vertexColors: true, gradientMap: lightRamp(), side: DoubleSide, alphaTest: 0.5, map });
    addRim(m, new Color(rim.color), (rim.strength ?? 0.9) * 0.7);
    m.userData.keepWhole = true;
    all.push(m);
    return m;
  };
  // The world's dissolve leaves the fighters whole.
  for (const m of [solid, glow]) m.userData.keepWhole = true;
  return { solid, glow, cloth, all };
}
