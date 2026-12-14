/* eslint-disable react-hooks/immutability -- the cloth's points, normals and uniforms are updated in place every frame */

// Cloth. The banners, curtains and the tapestry are real simulated cloth (cloth-sim.ts): a grid of points on stiff links, pulled down by weight, pushed by the
// hall's draught (which rises in gusts and dies away, so the cloth swings out and settles with its own inertia), held off the wall behind it, and pushed aside by the
// cat as it brushes past. The picture's pleats and folds are laid over that in the vertex shader (they come from how the cloth was gathered on its rod, not from
// the air), and the normals follow both, so the folds catch the flames. Each hangs from an iron rod (built into the hall's stone). The carpet is a ribbon of woven
// cloth laid over the floor and draped down every step of the dais stair.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, MeshStandardMaterial, PlaneGeometry, type Texture } from "three";
import type { TierSpec } from "../../quality/tiers";
import { withFlameLights } from "../../render/flame-lights";
import { seeThroughCat } from "../../render/see-through";
import type { Vec3 } from "../stage-constants";
import { hallAtmosphere } from "./atmosphere-state";
import { ClothSim, isWatched, type ClothBall } from "./cloth-sim";
import { makeBannerTexture, makeCarpetTexture, makeCurtainTexture, makeTapestryTexture } from "./cloth-texture";
import type { Banner } from "./layout";

const CLOTH_GLSL = /* glsl */ `
  attribute vec3 aSim;
  uniform float uTime;
  uniform float uFoldAmp;
  uniform float uFoldFreq;
  uniform float uHeight;
  uniform float uPhase;
  uniform float uFlutter;
  float foldAt(vec3 rest) {
    float a = clamp(-rest.y / uHeight, 0.0, 1.0);
    float hang = 0.12 + 0.88 * pow(a, 0.75);
    float fold = sin(rest.x * uFoldFreq + uPhase + a * 0.8) * uFoldAmp * hang;
    fold += sin(rest.x * uFoldFreq * 2.3 + uPhase * 1.7) * uFoldAmp * 0.25 * hang;
    return fold;
  }
  vec3 clothDisp(vec3 rest, vec3 sim) {
    float a = clamp(-rest.y / uHeight, 0.0, 1.0);
    float flutter = sin(uTime * 1.3 + a * 4.5 + rest.x * 1.7 + uPhase) * uFlutter * pow(a, 1.2);
    vec3 p = rest + sim;
    p.z += foldAt(rest) + flutter;
    return p;
  }
  vec3 clothNormalOf(vec3 simNormal, vec3 rest) {
    float e = 0.03;
    float slope = (foldAt(rest + vec3(e, 0.0, 0.0)) - foldAt(rest - vec3(e, 0.0, 0.0))) / (2.0 * e);
    return normalize(simNormal + vec3(-slope, 0.0, 0.0));
  }
`;

interface ClothUniforms {
  uTime: { value: number };
  uFoldAmp: { value: number };
  uFoldFreq: { value: number };
  uHeight: { value: number };
  uPhase: { value: number };
  uFlutter: { value: number };
}

function clothMaterial(map: Texture, uniforms: ClothUniforms, alpha: boolean, focus: Vec3): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, side: DoubleSide, alphaTest: alpha ? 0.5 : 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${CLOTH_GLSL}`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = clothNormalOf(normal, position);")
      .replace("#include <begin_vertex>", "vec3 transformed = clothDisp(position, aSim);");
  };
  m.customProgramCacheKey = () => "hall-cloth-2";
  // A cloth hung across a passage (the tapestry over the way to the vault) stands between the camera and a cat that has gone through it: it is thinned in a fine dither
  // round the cat on the screen, as the stone's walls are (the same reach as theirs: kingdom-meshes.tsx), so the cat is never lost behind it.
  seeThroughCat(m, focus, { near: 1.7, far: 4.4, amount: 0.95, key: "cloth-see-through" });
  withFlameLights(m);
  return m;
}

export interface ClothProps {
  banners: readonly Banner[];
  tier: TierSpec;
  motion: boolean;
  /** Where the cat is now, in the frame the banners are placed in (the hall's), for it to push the cloth aside. */
  cat?: () => { x: number; z: number };
  /** The cat's centre in the world (a live array the game moves every frame), for thinning a cloth that hangs between it and the camera. */
  focus: Vec3;
}

/** Cloth farther than this from the cat is left as it hangs (it could not be seen to move, and its simulation is not free). */
const SIMULATED_WITHIN = 38;
const CAT_BALL_RADIUS = 0.42;
const CAT_BALL_HEIGHT = 0.4;

export function Cloth({ banners, tier, motion, cat, focus }: ClothProps) {
  const textures = useMemo(() => ({ banner: [makeBannerTexture(0), makeBannerTexture(1)], curtain: makeCurtainTexture(), tapestry: makeTapestryTexture() }), []);
  const cells = tier.post ? (tier.particleScale >= 1 ? 1 : 0.7) : 0.5;
  const items = useMemo(
    () =>
      banners.map((b, i) => {
        const curtain = b.kind === "curtain";
        const tapestry = b.kind === "tapestry";
        const cols = Math.max(5, Math.round((curtain ? 14 : tapestry ? 12 : 9) * cells));
        const rows = Math.max(10, Math.round((curtain ? 30 : tapestry ? 18 : 24) * cells));
        const geometry = new PlaneGeometry(b.width, b.height, cols, rows);
        geometry.translate(0, -b.height / 2, 0);
        const count = (cols + 1) * (rows + 1);
        const aSim = new Float32BufferAttribute(new Float32Array(count * 3), 3);
        aSim.setUsage(DynamicDrawUsage);
        geometry.setAttribute("aSim", aSim);
        const normal = new Float32BufferAttribute(new Float32Array(count * 3), 3);
        normal.setUsage(DynamicDrawUsage);
        geometry.setAttribute("normal", normal);
        geometry.computeBoundingSphere();
        if (geometry.boundingSphere) geometry.boundingSphere.radius += 2.2;
        // a heavy curtain hangs still and swings slowly; a thin banner billows; a tapestry is light and has a draught behind it
        const sim = new ClothSim(cols, rows, b.width, b.height, { iterations: 3, damping: curtain ? 0.975 : 0.985, windGain: curtain ? 0.55 : tapestry ? 1.5 : 1.0, gravity: 9.8 });
        // the first settle: a few seconds of hanging, so the cloth is at rest when first seen
        for (let k = 0; k < 40; k++) sim.advance(1 / 30, { x: 0, z: 0 }, []);
        const uniforms: ClothUniforms = {
          uTime: { value: 0 },
          uFoldAmp: { value: curtain ? 0.075 : tapestry ? 0.012 : 0.032 },
          uFoldFreq: { value: curtain ? (Math.PI * 2 * 4) / b.width : tapestry ? (Math.PI * 2) / (b.width / 3) : (Math.PI * 2) / (b.width / 1.5) },
          uHeight: { value: b.height },
          uPhase: { value: (b.seed % 31) * 0.7 },
          uFlutter: { value: curtain ? 0.01 : tapestry ? 0.02 : 0.014 },
        };
        const texture = tapestry ? textures.tapestry : curtain ? textures.curtain : textures.banner[i % 2];
        return { banner: b, geometry, sim, aSim, normal, uniforms, material: clothMaterial(texture, uniforms, !curtain && !tapestry, focus), phase: (b.seed % 17) * 0.37, cos: Math.cos(b.facing), sin: Math.sin(b.facing), balls: [] as ClothBall[], drawn: 0 };
      }),
    [banners, textures, cells, focus],
  );
  useEffect(
    () => () => {
      items.forEach((it) => {
        it.geometry.dispose();
        it.material.dispose();
      });
    },
    [items],
  );
  useEffect(
    () => () => {
      textures.banner.forEach((t) => t.dispose());
      textures.curtain.dispose();
      textures.tapestry.dispose();
    },
    [textures],
  );

  // The frame count, for telling which cloths were drawn lately: a cloth that neither the camera nor the floor's mirror can see is left as it hangs. The hall's eleven
  // cloths cost about 1.8 ms for each 1/60 s step of simulation (a profile at the hall's middle, Full tier), and how many are drawn at once depends on where the cat
  // is: 9 of the 11 at the hall's middle, in the relic gallery and in the library, 4 at the throne, all 11 at the doors (counted through each mesh's onBeforeRender,
  // 2026-12-05). So this saves a share of that cost, most at the throne, and none where everything is in view.
  const frame = useRef(0);
  useFrame(({ clock }, delta) => {
    frame.current++;
    const t = motion ? clock.elapsedTime : 0;
    const where = cat?.() ?? null;
    for (const it of items) {
      it.uniforms.uTime.value = t;
      const b = it.banner;
      const dx = where ? where.x - b.position[0] : 1e3;
      const dz = where ? where.z - b.position[2] : 1e3;
      if (Math.hypot(dx, dz) > SIMULATED_WITHIN) continue;
      if (!isWatched(it.drawn, frame.current)) continue;
      // the draught: a slowly turning direction, as strong as the hall's gust is (and a small breath always); rotated into the cloth's own frame
      const strength = motion ? 0.35 + hallAtmosphere.gust * 2.4 : 0;
      const dir = t * 0.05 + it.phase * 3;
      const wx = Math.cos(dir) * strength;
      const wz = Math.sin(dir) * strength;
      // (the tapestry has air coming through it from the hidden vault behind: a steady push out of the wall)
      const out = b.kind === "tapestry" && motion ? 1.1 + 0.6 * Math.sin(t * 0.9 + it.phase) : 0;
      const wind = { x: wx * it.cos - wz * it.sin, z: wx * it.sin + wz * it.cos + out };
      // the cat, as a ball, in the cloth's frame
      it.balls.length = 0;
      if (where && Math.hypot(dx, dz) < 6) {
        const lx = dx * it.cos - dz * it.sin;
        const lz = dx * it.sin + dz * it.cos;
        it.balls.push({ x: lx, y: CAT_BALL_HEIGHT - b.position[1], z: lz, r: CAT_BALL_RADIUS });
      }
      it.sim.advance(delta, wind, it.balls);
      it.sim.displacement(it.aSim.array as Float32Array);
      it.sim.normals(it.normal.array as Float32Array);
      it.aSim.needsUpdate = true;
      it.normal.needsUpdate = true;
    }
  });

  return (
    <group>
      {items.map((it) => (
        <mesh
          key={it.banner.id}
          geometry={it.geometry}
          material={it.material}
          position={[it.banner.position[0], it.banner.position[1] - 0.04, it.banner.position[2]]}
          rotation={[0, it.banner.facing, 0]}
          receiveShadow
          layers-mask={3}
          onBeforeRender={() => {
            it.drawn = frame.current;
          }}
        />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- the carpet
const CARPET_HALF = 1.55;
const CARPET_LIFT = 0.03;
const TILE_LENGTH = 6.2;

/** A ribbon laid on the floor from `fromZ` to `toZ` that follows the ground's height and drops down each step in a vertical riser. */
export function buildCarpet(groundAt: (x: number, z: number) => number, fromZ: number, toZ: number): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const step = 0.04;
  const dir = Math.sign(toZ - fromZ);
  const n = Math.ceil(Math.abs(toZ - fromZ) / step);
  const xs = [-CARPET_HALF, -CARPET_HALF / 2, 0, CARPET_HALF / 2, CARPET_HALF];
  const heightAt = (z: number) => Math.max(...xs.map((x) => groundAt(x, z))) + CARPET_LIFT;
  let along = 0;
  let lastY = heightAt(fromZ);
  let lastZ = fromZ;
  let count = 0;
  const addRow = (z: number, y: number) => {
    positions.push(-CARPET_HALF, y, z, CARPET_HALF, y, z);
    uvs.push(0, along / TILE_LENGTH, 1, along / TILE_LENGTH);
    count++;
    if (count > 1) {
      const a = (count - 2) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  addRow(fromZ, lastY);
  for (let i = 1; i <= n; i++) {
    const z = fromZ + dir * Math.min(i * step, Math.abs(toZ - fromZ));
    const y = heightAt(z);
    if (Math.abs(y - lastY) > 0.03) {
      // a step: down (or up) the riser at this z, then on along the tread
      along += Math.abs(y - lastY);
      addRow(lastZ, lastY);
      addRow(lastZ, y);
    }
    along += Math.abs(z - lastZ);
    addRow(z, y);
    lastY = y;
    lastZ = z;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function Carpet({ groundAt, fromZ, toZ }: { groundAt: (x: number, z: number) => number; fromZ: number; toZ: number }) {
  const geometry = useMemo(() => buildCarpet(groundAt, fromZ, toZ), [groundAt, fromZ, toZ]);
  const texture = useMemo(() => makeCarpetTexture(), []);
  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ map: texture, bumpMap: texture, bumpScale: 0.7, roughness: 0.96, metalness: 0, side: DoubleSide });
    withFlameLights(m);
    return m;
  }, [texture]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(
    () => () => {
      texture.dispose();
      material.dispose();
    },
    [texture, material],
  );
  return <mesh geometry={geometry} material={material} receiveShadow />;
}
