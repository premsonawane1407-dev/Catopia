// The ground, drawn from the map's terrain grid. One plane, one shader: for every pixel it looks up which surface
// the square under it is (cobbles, road, paving, grass, earth, flower bed or water), draws that surface's pixel
// tile, and then looks at the four neighbouring squares to draw the edges between surfaces by hand, in whole
// texels: a stone kerb where a built surface meets grass, earth or a flower bed, a wide kerb and a dark wet line
// where land meets water, ragged tufts where grass meets stone. Water is the same pixel water as the fountain's.
import { DataTexture, MeshStandardMaterial, NearestFilter, RGFormat, UnsignedByteType, type Texture } from "three";
import { shoreDistances, type TerrainGrid } from "../world/map/terrain";
import { makeBedTexture, makeDirtTexture, makeGrassTexture, makePavingTexture, makePlanksTexture, makeRoadTexture, makeRockTexture, makeSandTexture } from "./ground-textures";
import { TEXELS_PER_UNIT, makeCobblePixel } from "./pixel-textures";
import { WATER_PIXEL_GLSL, waterUniforms } from "./water-material";

export interface GroundTextures {
  cobbles: Texture;
  road: Texture;
  paving: Texture;
  grass: Texture;
  dirt: Texture;
  bed: Texture;
  sand: Texture;
  rock: Texture;
  planks: Texture;
  dispose(): void;
}

export function createGroundTextures(): GroundTextures {
  const t = { cobbles: makeCobblePixel(), road: makeRoadTexture(), paving: makePavingTexture(), grass: makeGrassTexture(), dirt: makeDirtTexture(), bed: makeBedTexture(), sand: makeSandTexture(), rock: makeRockTexture(), planks: makePlanksTexture() };
  return { ...t, dispose: () => Object.values(t).forEach((x) => x.dispose()) };
}

/** Two bytes a square: which surface it is, and how far it is from the other side of the shore (see shoreDistances). */
/** Steps of the shore distance per world unit: fine for a canal, coarser (and so reaching farther, 10 units) for a sea. */
export const shoreSteps = (sea: boolean): number => (sea ? 25 : 100);

export function createTerrainTexture(grid: TerrainGrid, sea = false): DataTexture {
  const shore = shoreDistances(grid, shoreSteps(sea));
  const packed = new Uint8Array(grid.cols * grid.rows * 2);
  for (let i = 0; i < grid.data.length; i++) {
    packed[i * 2] = grid.data[i];
    packed[i * 2 + 1] = shore[i];
  }
  const texture = new DataTexture(packed, grid.cols, grid.rows, RGFormat, UnsignedByteType);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const TEXELS = TEXELS_PER_UNIT.toFixed(1);

const FRAGMENT_COMMON = /* glsl */ `
varying vec3 vGroundWorld;
uniform sampler2D uCobbles;
uniform sampler2D uRoad;
uniform sampler2D uPaving;
uniform sampler2D uGrass;
uniform sampler2D uDirt;
uniform sampler2D uBed;
uniform sampler2D uSand;
uniform sampler2D uRock;
uniform sampler2D uPlanks;
uniform float uSea;
uniform float uShoreRange;
uniform sampler2D uTerrain;
uniform vec4 uTerrainInfo; // minX, minZ, columns, rows
uniform float uCell;
uniform float uTile;
uniform float uGroundTime;
${WATER_PIXEL_GLSL}

float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 gLin(vec3 c) { return pow(c, vec3(2.2)); }
ivec2 gClamp(ivec2 c) { return clamp(c, ivec2(0), ivec2(int(uTerrainInfo.z) - 1, int(uTerrainInfo.w) - 1)); }
int gCell(ivec2 c) { return int(texelFetch(uTerrain, gClamp(c), 0).r * 255.0 + 0.5); }
// How far this square is from the other side of the shore, in world units.
float gShore(ivec2 c) { return texelFetch(uTerrain, gClamp(c), 0).g * uShoreRange; }
bool gSoft(int s) { return s == 3 || s == 4 || s == 5; }
int gRank(int s) { return s == 6 ? 0 : ((gSoft(s) || s == 7 || s == 8) ? 1 : (s == 1 ? 5 : 4)); }

// One exit, and a colour that is set before the branches: several returns inside the branches made the Windows (Direct3D) shader
// compiler warn "use of potentially uninitialized variable (f_gSurface_int)" on every load. Still one texture fetch a pixel.
vec3 gSurface(int s, vec2 uv, vec2 xz) {
  vec3 c = vec3(0.0);
  if (s == 1) c = textureLod(uRoad, uv, 0.0).rgb;
  else if (s == 2) c = textureLod(uPaving, uv, 0.0).rgb;
  else if (s == 3) c = textureLod(uGrass, uv, 0.0).rgb;
  else if (s == 4) c = textureLod(uDirt, uv, 0.0).rgb;
  else if (s == 5) c = textureLod(uBed, uv, 0.0).rgb;
  else if (s == 6) c = waterPixel(xz, uGroundTime);
  else if (s == 7) c = textureLod(uSand, uv, 0.0).rgb;
  else if (s == 8) c = textureLod(uRock, uv, 0.0).rgb;
  else if (s == 9) c = textureLod(uPlanks, uv, 0.0).rgb;
  else c = textureLod(uCobbles, uv, 0.0).rgb;
  return c;
}

// The edge between this square and a neighbour, dist world units from it, drawn in whole texels.
void gEdge(int self, int other, float dist, vec2 px, inout vec3 col) {
  if (self == other || dist > 0.1) return;
  float h = gHash(floor(px * ${TEXELS}));
  if (self == 6) {
    // Water: a dark line under the bank.
    if (dist < 0.03 && other != 7 && other != 8) col *= 0.6;
    return;
  }
  if (self == 7 || self == 8) {
    // Sand and rock: no kerb. Where it meets grass the grass is ragged over it (below); where it meets stone it just stops.
    return;
  }
  if (gSoft(self)) {
    if (other == 6) {
      // A muddy bank where grass or earth meets the water.
      if (dist < 0.05) col = mix(col, gLin(vec3(0.36, 0.28, 0.2)), 0.75);
    } else if (!gSoft(other) && dist < 0.045 && h > 0.5) {
      // Tufts of darker grass crowd the stone.
      col = gLin(vec3(0.2, 0.4, 0.18));
    }
    return;
  }
  float wide = other == 6 ? 0.09 : (gSoft(other) ? 0.05 : (gRank(self) > gRank(other) ? 0.045 : 0.0));
  if (wide > 0.0 && dist < wide) {
    // A stone kerb: a bright top edge, then a mid stone with a little grain.
    vec3 stone = dist < 0.026 ? vec3(0.8, 0.75, 0.66) : vec3(0.62, 0.58, 0.52);
    if (other == 6 && dist > wide - 0.02) stone = vec3(0.42, 0.4, 0.38);
    col = gLin(stone * (0.94 + 0.12 * h));
  }
}
`;

const FRAGMENT_COLOR = /* glsl */ `
  vec2 gq = (floor(vGroundWorld.xz * ${TEXELS}) + 0.5) / ${TEXELS};
  vec2 gcp = (gq - uTerrainInfo.xy) / uCell;
  ivec2 gc = ivec2(floor(gcp));
  vec2 gf = fract(gcp);
  int gs = gCell(gc);
  vec3 gcol = gSurface(gs, vGroundWorld.xz * uTile, gq);
  vec2 gd0 = gf * uCell;
  vec2 gd1 = (1.0 - gf) * uCell;
  // The squares are fine, so an edge looks one and two squares out.
  gEdge(gs, gCell(gc + ivec2(-1, 0)), gd0.x, gq, gcol);
  gEdge(gs, gCell(gc + ivec2(1, 0)), gd1.x, gq, gcol);
  gEdge(gs, gCell(gc + ivec2(0, -1)), gd0.y, gq, gcol);
  gEdge(gs, gCell(gc + ivec2(0, 1)), gd1.y, gq, gcol);
  gEdge(gs, gCell(gc + ivec2(-2, 0)), gd0.x + uCell, gq, gcol);
  gEdge(gs, gCell(gc + ivec2(2, 0)), gd1.x + uCell, gq, gcol);
  gEdge(gs, gCell(gc + ivec2(0, -2)), gd0.y + uCell, gq, gcol);
  gEdge(gs, gCell(gc + ivec2(0, 2)), gd1.y + uCell, gq, gcol);
  // The shore itself: water goes from pale shallows to deep blue with foam lapping the bank, and a bank of grass or earth gets a
  // ragged fringe of sand and pebbles where it meets the water.
  float gsd = gShore(gc);
  float gh = gHash(floor(gq * ${TEXELS}) + 7.0);
  if (gs == 6 && uSea > 0.5) {
    // The sea: turquoise shallows over pale sand, then azure, then deep blue. The ripples of the water pixel still shimmer over it.
    vec3 turq = vec3(0.34, 0.74, 0.72);
    vec3 azure = vec3(0.15, 0.47, 0.68);
    vec3 abyss = vec3(0.07, 0.27, 0.5);
    vec3 tone = mix(turq, mix(azure, abyss, smoothstep(2.6, 8.0, gsd)), smoothstep(0.25, 2.6, gsd));
    float shimmer = dot(gcol, vec3(0.3, 0.59, 0.11)) / 0.37;
    gcol = tone * mix(1.0, shimmer, 0.5);
    // Waves roll in toward the shore as lines of foam: broken, fading with distance, and following the coast.
    float wavePhase = gsd * 0.62 + uGroundTime * 0.1;
    float crest = fract(wavePhase);
    float reach = 1.0 - smoothstep(0.4, 3.4, gsd);
    float broken = gHash(floor(gq * ${TEXELS} * 0.5) + floor(uGroundTime * 0.3));
    if (crest < 0.07 && broken < 0.55 + 0.4 * reach && gsd < 3.4) gcol = mix(gcol, gLin(vec3(0.96, 0.99, 1.0)), 0.55 * reach + 0.2);
    float lap = 0.1 + 0.07 * sin(uGroundTime * 1.1 + gq.x * 2.3 + gq.y * 1.7);
    if (gsd < lap * (0.6 + 0.9 * gh)) gcol = mix(gcol, gLin(vec3(0.97, 0.99, 1.0)), 0.85);
  } else if (gs == 6) {
    float depth = smoothstep(0.08, 1.5, gsd);
    vec3 shallow = gcol * vec3(1.12, 1.1, 0.96) + gLin(vec3(0.05, 0.1, 0.07));
    vec3 deep = gcol * vec3(0.72, 0.82, 1.0);
    gcol = mix(shallow, deep, depth);
    float lap = 0.075 + 0.04 * sin(uGroundTime * 1.4 + gq.x * 4.0 + gq.y * 3.0);
    if (gsd < lap * (0.55 + 0.9 * gh)) gcol = mix(gcol, gLin(vec3(0.92, 0.97, 1.0)), 0.7);
  } else if (gs == 7 && uSea > 0.5) {
    // The tide line: the sand is dark and shiny where the last wave wet it, drying lighter up the beach, with a thin line of seaweed and foam bubbles.
    float tide = 0.55 + 0.22 * sin(uGroundTime * 0.35 + gq.x * 0.6 + gq.y * 0.4);
    if (gsd < tide) {
      float wet = 1.0 - smoothstep(tide * 0.3, tide, gsd);
      gcol = mix(gcol, gcol * vec3(0.66, 0.58, 0.48), 0.35 + 0.5 * wet);
    }
    if (gsd > tide && gsd < tide + 0.05 && gh > 0.35) gcol = mix(gcol, gLin(vec3(0.97, 0.95, 0.9)), 0.6);
    if (gsd > tide + 0.1 && gsd < tide + 0.26 && gh > 0.93) gcol = gLin(vec3(0.3, 0.34, 0.2));
  } else if (gSoft(gs) && gsd < 0.46) {
    float reach = 0.14 + 0.3 * gHash(floor(gq * ${TEXELS} * 0.45) + 3.0);
    if (gsd < reach) {
      vec3 sand = gh > 0.86 ? gLin(vec3(0.62, 0.6, 0.56)) : gLin(vec3(0.78, 0.7, 0.5)) * (0.9 + 0.2 * gh);
      gcol = mix(gcol, sand, gsd < reach * 0.7 ? 0.95 : 0.55);
    }
  }
  diffuseColor.rgb = gcol;
`;

export interface GroundMaterialOptions {
  textures: GroundTextures;
  terrain: DataTexture;
  grid: TerrainGrid;
  /** Repeats of the 128-texel tile per world unit. */
  tile: number;
  /** A seaside map: the sea and the tide line are drawn. */
  sea?: boolean;
}

export function createGroundMaterial({ textures, terrain, grid, tile, sea = false }: GroundMaterialOptions): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uCobbles: { value: textures.cobbles },
      uRoad: { value: textures.road },
      uPaving: { value: textures.paving },
      uGrass: { value: textures.grass },
      uDirt: { value: textures.dirt },
      uBed: { value: textures.bed },
      uSand: { value: textures.sand },
      uRock: { value: textures.rock },
      uPlanks: { value: textures.planks },
      uSea: { value: sea ? 1 : 0 },
      uShoreRange: { value: 255 / shoreSteps(sea) },
      uTerrain: { value: terrain },
      uTerrainInfo: { value: [grid.minX, grid.minZ, grid.cols, grid.rows] },
      uCell: { value: grid.cell },
      uTile: { value: tile },
      uGroundTime: waterUniforms.uWaterTime,
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGroundWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${FRAGMENT_COMMON}`).replace("#include <color_fragment>", `#include <color_fragment>\n${FRAGMENT_COLOR}`);
  };
  material.customProgramCacheKey = () => sea ? "ground-3-sea" : "ground-3";
  return material;
}
