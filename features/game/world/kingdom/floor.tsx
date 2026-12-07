// The hall's polished marble floor, with a real reflection. The slabs (marble-texture.ts) are lit by every flame (render/flame-lights.ts), their polished surface
// catches each flame's highlight, and on top of that the floor shows a mirror image of what is bright above it: the stained-glass windows, the flames, the
// chandeliers, the banners and the cat, and the dark silhouettes of the piers and walls that stand between them. The mirror image is drawn from a camera below the
// floor (three's Reflector) into a small render target that holds only the things on layer 1 (so it costs a few hundred triangles, not the castle's whole
// weight), and the floor's shader adds it with a Fresnel weight: faint looking down, strong at the low, grazing angles of the third-person view, blurred by
// how rough each part of the stone is (the grout does not reflect at all).
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Texture, type Material } from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { TierSpec } from "../../quality/tiers";
import { withFlameLights } from "../../render/flame-lights";
import { HALL } from "./plan";
import type { HallLayout } from "./layout";
import { MARBLE_TILE, makeMarbleTextures, type MarbleTextures } from "./marble-texture";

/** The camera layer the mirror image is drawn from: things that should be reflected enable it (see `REFLECT_MASK`). */
export const REFLECT_LAYER = 1;
/** A mesh that is drawn normally and reflected: layers 0 and 1. A mesh drawn only in the reflection (a stand-in for a dark pier): layer 1 alone. */
export const REFLECT_MASK = 3;
export const REFLECTION_ONLY_MASK = 2;

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
/** The marble at the level of the hall's floor (the nave, and the floor either side of the dais steps), and the dais's platform behind. */
const FLOOR_RECTS: Rect[] = [
  { x0: -HALL.halfWidth, x1: HALL.halfWidth, z0: HALL.daisFoot, z1: HALL.south },
  { x0: -HALL.halfWidth, x1: -3.6, z0: HALL.daisTop, z1: HALL.daisFoot },
  { x0: 3.6, x1: HALL.halfWidth, z0: HALL.daisTop, z1: HALL.daisFoot },
];
const PLATFORM_RECT: Rect = { x0: -HALL.halfWidth, x1: HALL.halfWidth, z0: HALL.north, z1: HALL.daisTop };

/** Quads in the XY plane (x across, y = -z), facing +z, so a mesh turned -90 degrees about x lies flat, facing up, and its plane is the reflector's. */
function floorGeometry(rects: readonly Rect[]): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  rects.forEach((r, i) => {
    const corners: [number, number][] = [[r.x0, r.z1], [r.x1, r.z1], [r.x1, r.z0], [r.x0, r.z0]];
    for (const [x, z] of corners) {
      pos.push(x, -z, 0);
      uv.push(x / MARBLE_TILE, z / MARBLE_TILE);
      nor.push(0, 0, 1);
    }
    const o = i * 4;
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

const REFLECT_PARS = /* glsl */ `
uniform sampler2D tReflect;
uniform float uReflectStrength;
varying vec4 vReflUv;
`;

/**
 * Adds a planar reflection to a standard material: `texture` is the mirror image from below the plane and `matrix` takes a vertex to its coordinates (both belong
 * to the Reflector). It is added to the light leaving the surface, weighted by Fresnel and by how smooth that part of the surface is.
 */
export function withPlanarReflection(material: MeshStandardMaterial, texture: Texture, matrix: Matrix4, strength = 1): void {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.tReflect = { value: texture };
    shader.uniforms.uReflectMatrix = { value: matrix };
    shader.uniforms.uReflectStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 uReflectMatrix;\nvarying vec4 vReflUv;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvReflUv = uReflectMatrix * vec4(transformed, 1.0);");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${REFLECT_PARS}`).replace(
      "#include <opaque_fragment>",
      `{
  vec2 ruv = vReflUv.xy / vReflUv.w;
  // the bump of the grout and the slabs bends the mirror a little
  ruv += (normal.xy - normalize(vNormal).xy) * 0.05;
  float spread = 0.0018 + roughnessFactor * 0.05;
  vec3 rc = texture2D(tReflect, ruv).rgb * 0.26;
  for (int ri = 0; ri < 3; ri++) {
    float ra = float(ri) * 2.0943951 + 0.5;
    rc += texture2D(tReflect, ruv + vec2(cos(ra), sin(ra) * 1.6) * spread).rgb * 0.2467;
  }
  float reflNoV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  float reflF = 0.06 + 0.94 * pow(1.0 - reflNoV, 4.0);
  float reflGloss = clamp(1.0 - roughnessFactor * 1.15, 0.0, 1.0);
  outgoingLight += rc * (reflF * 2.4 + 0.08) * reflGloss * uReflectStrength;
}
#include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => `${previousKey()}|planar-reflection`;
  material.needsUpdate = true;
}

function marbleMaterial(textures: MarbleTextures): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map: textures.color, roughnessMap: textures.roughness, roughness: 1, metalness: 0, bumpMap: textures.height, bumpScale: 1.6 });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -2;
  withFlameLights(m);
  return m;
}

/** Dark stand-ins for the piers, the walls and the dais, drawn only in the reflection, so the mirror image has the hall's shape and the windows are cut by its piers. */
function proxyGeometry(layout: HallLayout): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (g: BufferGeometry, x: number, y: number, z: number) => {
    g.translate(x, y, z);
    parts.push(g.toNonIndexed());
  };
  for (const p of layout.pillars) add(new CylinderGeometry(p.r, p.r * 1.05, p.height, 10), p.x, p.height / 2, p.z);
  const len = HALL.south - HALL.north;
  for (const side of [-1, 1]) add(new BoxGeometry(0.4, HALL.wallHeight, len), side * (HALL.halfWidth + 0.15), HALL.wallHeight / 2, (HALL.south + HALL.north) / 2);
  add(new BoxGeometry(2 * HALL.halfWidth, HALL.wallHeight, 0.4), 0, HALL.wallHeight / 2, HALL.north - 0.15);
  add(new BoxGeometry(2 * HALL.halfWidth, HALL.wallHeight, 0.4), 0, HALL.wallHeight / 2, HALL.south + 0.15);
  // the dais and the throne's mass
  add(new BoxGeometry(2 * HALL.halfWidth, HALL.daisHeight, HALL.daisTop - HALL.north), 0, HALL.daisHeight / 2, (HALL.daisTop + HALL.north) / 2);
  add(new BoxGeometry(5.6, 8.0, 3.2), 0, HALL.daisHeight + 4, layout.throne.position[2]);
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error("the reflection's proxies would not merge");
  return merged;
}

export function PolishedFloor({ layout, tier }: { layout: HallLayout; tier: TierSpec }) {
  const camera = useThree((s) => s.camera);
  // the mirror's size by tier: none at the lowest (the floor is then only polished, which the flames' highlights still show)
  // A soft mirror needs fewer pixels than the full scene. The downsampled buffer and four taps instead of seven save fragment work.
  const quality = !tier.post ? 0 : tier.particleScale >= 1 ? 0.65 : 0.45;
  const textures = useMemo(() => makeMarbleTextures(), []);
  const built = useMemo(() => {
    const geometry = floorGeometry(FLOOR_RECTS);
    const material = marbleMaterial(textures);
    let reflector: Reflector | null = null;
    let mesh: Mesh;
    if (quality > 0) {
      reflector = new Reflector(geometry, { textureWidth: Math.round(896 * quality), textureHeight: Math.round(504 * quality), clipBias: 0.002, multisample: 0 });
      const own = reflector.material as Material & { uniforms: { textureMatrix: { value: Matrix4 } } };
      const matrix = own.uniforms.textureMatrix.value;
      withPlanarReflection(material, reflector.getRenderTarget().texture, matrix, 1);
      own.dispose();
      reflector.material = material;
      mesh = reflector;
    } else {
      mesh = new Mesh(geometry, material);
    }
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.004;
    mesh.receiveShadow = true;
    // the platform behind the steps: polished too, but at another height, so it takes no reflection of its own
    const platformGeometry = floorGeometry([PLATFORM_RECT]);
    const platformMaterial = marbleMaterial(textures);
    const platform = new Mesh(platformGeometry, platformMaterial);
    platform.rotation.x = -Math.PI / 2;
    platform.position.y = HALL.daisHeight + 0.004;
    platform.receiveShadow = true;
    const proxyMaterial = new MeshBasicMaterial({ color: "#14141b" });
    const proxy = new Mesh(proxyGeometry(layout), proxyMaterial);
    proxy.layers.mask = REFLECTION_ONLY_MASK;
    proxy.frustumCulled = false;
    return { mesh, reflector, geometry, material, platform, platformGeometry, platformMaterial, proxy, proxyMaterial };
  }, [layout, quality, textures]);

  useEffect(() => {
    // the mirror camera draws only layer 1
    if (built.reflector) built.reflector.getReflectionCamera(camera).layers.set(REFLECT_LAYER);
  }, [built, camera]);
  useEffect(
    () => () => {
      built.reflector?.dispose();
      built.geometry.dispose();
      built.material.dispose();
      built.platformGeometry.dispose();
      built.platformMaterial.dispose();
      built.proxy.geometry.dispose();
      built.proxyMaterial.dispose();
    },
    [built],
  );
  useEffect(() => () => textures.dispose(), [textures]);
  return (
    <>
      <primitive object={built.mesh} />
      <primitive object={built.platform} />
      <primitive object={built.proxy} />
    </>
  );
}
