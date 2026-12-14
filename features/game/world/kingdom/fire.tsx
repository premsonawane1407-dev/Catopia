/* eslint-disable react-hooks/immutability -- the flames, embers, smoke and lights are driven in place every frame */

// Fire. Each flame is a camera-facing flame shape drawn by a shader (a teardrop that sways up its length on moving noise, white-hot at its heart, yellow, orange
// and then red at its tips, brighter than white so it blooms), leaning over and pulsing as the simulation says (flame-sim.ts: a spring the draught pushes, a pulse
// whose speed follows its size); round it a soft halo; off it rise embers that the hot air lifts and the eddies turn, and sparks that are thrown out of the
// braziers, fall and bounce on the floor; smoke climbs warm at the base, spreads and goes dark; and on the stone near it lies a pool of warm light that breathes with the flame. A few
// flames (the braziers, the stair torches) also carry a real flickering light; the rest light the stone with their pools. Everything is instanced, so all the
// flames of a place are a handful of draw calls, and what each quality tier draws is cut back in steps.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { AdditiveBlending, BufferGeometry, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, type InstancedMesh, Matrix4, NormalBlending, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type PointLight } from "three";
import type { TierSpec } from "../../quality/tiers";
import type { Vec3 } from "../stage-constants";
import { hallAtmosphere } from "./atmosphere-state";
import { flicker, sourcesFrom, type FlameSource } from "./fire-sources";
import { FlameSim, type Emitter } from "./flame-sim";
import type { Fire } from "./layout";

const NOISE = /* glsl */ `
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`;

/** Fades a thing drawn between the camera and the cat, round the cat on the screen, so a flame in front of it never hides it (the same cut-away as the stone's). */
const SEE = /* glsl */ `
  uniform vec3 uFocus;
  varying float vFade;
  float seeFade(vec3 viewPos) {
    vec3 catView = (viewMatrix * vec4(uFocus, 1.0)).xyz;
    float cover = 1.0 - smoothstep(1.7, 4.4, length(viewPos.xy - catView.xy));
    return viewPos.z > catView.z + 0.2 ? 1.0 - cover * 0.92 : 1.0;
  }
`;
const SEE_FRAGMENT = /* glsl */ `varying float vFade;`;

// ---------------------------------------------------------------- flames
const FLAME_VERTEX = /* glsl */ `
  attribute vec3 aPos;
  attribute vec3 aSize; // half width, height, seed
  attribute vec3 aState; // lean to the side, pulse, lean toward the camera (from the simulation)
  uniform float uTime;
  uniform float uGust;
  varying vec2 vUv;
  varying float vSeed;
  ${SEE}
  void main() {
    vUv = uv;
    vSeed = aSize.z;
    float flick = 0.9 + 0.1 * sin(uTime * (8.0 + aSize.z * 3.0) + aSize.z * 20.0) * sin(uTime * (3.1 + aSize.z) + aSize.z * 5.0);
    vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
    // leaning bends the tip over (more toward the tip than the foot); a pulse stretches it; leaning at the camera shortens it
    float bend = position.y * position.y * 0.5 + position.y * 0.5;
    mv.xy += vec2(position.x * aSize.x * 2.4 + bend * aState.x * aSize.y * 1.25, position.y * aSize.y * 1.55 * flick * clamp(1.0 + aState.y, 0.55, 1.5) * (1.0 - min(abs(aState.z), 0.6) * 0.18));
    vFade = seeFade(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const FLAME_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vSeed;
  ${NOISE}
  ${SEE_FRAGMENT}
  void main() {
    vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
    float t = uTime * 3.0 + vSeed * 11.0;
    float sway = (vnoise(vec2(p.y * 2.2 - t * 1.1, vSeed * 9.0)) - 0.5) * 1.05 * p.y;
    float turb = (vnoise(vec2(p.x * 3.0 + vSeed * 4.0, p.y * 4.5 - t * 2.6)) - 0.5) * 0.5;
    float x = p.x - sway + turb * p.y * 0.8;
    // a teardrop: rounded at the foot, widest low down, drawn to a flickering point
    float w = pow(max(1.0 - p.y, 0.0), 0.85) * (0.45 + 0.55 * smoothstep(0.0, 0.3, p.y));
    float d = abs(x) / max(w, 0.001);
    float body = 1.0 - smoothstep(0.5, 1.0, d);
    body *= smoothstep(0.0, 0.06, p.y) * (1.0 - smoothstep(0.82, 1.0, p.y + turb * 0.35));
    float core = 1.0 - smoothstep(0.0, 0.75, d * 1.4 + p.y * 1.35);
    vec3 col = mix(vec3(1.0, 0.2, 0.03), vec3(1.0, 0.55, 0.1), smoothstep(0.0, 0.7, body));
    col = mix(col, vec3(1.0, 0.86, 0.4), core * 0.9);
    col = mix(col, vec3(1.0, 0.97, 0.82), core * core);
    // a darker, redder lick at the very tip
    col = mix(col, vec3(0.8, 0.1, 0.02), smoothstep(0.62, 0.95, p.y) * 0.55);
    gl_FragColor = vec4(col * (1.0 + 1.6 * core), body);
    gl_FragColor.rgb *= vFade;
    gl_FragColor.a *= vFade;
  }
`;

// ---------------------------------------------------------------- halos
const HALO_VERTEX = /* glsl */ `
  attribute vec3 aPos;
  attribute vec3 aSize; // size, seed, strength
  uniform float uTime;
  varying vec2 vUv;
  varying float vFlicker;
  varying float vStrength;
  varying float vNear;
  ${SEE}
  void main() {
    vUv = uv;
    vStrength = aSize.z;
    vFlicker = 0.82 + 0.18 * (sin(uTime * 9.1 + aSize.y * 40.0) * 0.45 + sin(uTime * 5.3 + aSize.y * 68.0) * 0.35 + sin(uTime * 17.3 + aSize.y * 24.0) * 0.2);
    vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
    // a halo is a glow seen from outside it: when the eye comes within its own radius (the camera stands among the braziers) it thins to nothing instead of fogging the screen
    float radius = 2.0 * aSize.x;
    vNear = smoothstep(radius * 0.7, radius * 2.2, length(mv.xyz));
    mv.xy += position.xy * 2.0 * aSize.x * (0.95 + 0.05 * vFlicker);
    vFade = seeFade(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const HALO_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying float vFlicker;
  varying float vStrength;
  varying float vNear;
  ${SEE_FRAGMENT}
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = pow(max(1.0 - d, 0.0), 2.4) * vNear;
    gl_FragColor = vec4(vec3(1.0, 0.5, 0.18) * a * vStrength * vFlicker, 1.0);
    gl_FragColor.rgb *= vFade;
    gl_FragColor.a *= vFade;
  }
`;

// ---------------------------------------------------------------- embers and sparks
const EMBER_VERTEX = /* glsl */ `
  attribute vec3 aPos;
  attribute vec3 aVel;
  attribute vec3 aState; // age (0 to 1), size, kind (0 ember, 1 spark)
  uniform float uScale;
  varying vec2 vUv;
  varying float vLife;
  varying float vAlpha;
  varying float vKind;
  ${SEE}
  void main() {
    vUv = uv + 0.5;
    float age = aState.x;
    vKind = aState.z;
    vLife = age;
    vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
    vec2 corner = position.xy * 2.0;
    float size = aState.y * uScale;
    if (aState.z > 0.5) {
      // a spark is a streak: stretched along its own velocity as it is seen
      vec3 vv = (modelViewMatrix * vec4(aVel, 0.0)).xyz;
      float speed = length(vv.xy);
      vec2 dir = speed > 0.001 ? vv.xy / speed : vec2(0.0, 1.0);
      mv.xy += dir * corner.x * size * (1.0 + speed * 0.28) + vec2(-dir.y, dir.x) * corner.y * size * 0.55;
      vAlpha = 1.0 - age * 0.8;
    } else {
      mv.xy += corner * size;
      vAlpha = smoothstep(0.0, 0.07, age) * (1.0 - age);
    }
    vFade = seeFade(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const EMBER_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying float vLife;
  varying float vAlpha;
  varying float vKind;
  ${SEE_FRAGMENT}
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.15, 1.0, d)) * vAlpha;
    vec3 ember = mix(vec3(1.0, 0.72, 0.22), vec3(0.85, 0.12, 0.02), vLife) * 4.0;
    vec3 spark = mix(vec3(1.0, 0.92, 0.55), vec3(1.0, 0.36, 0.06), vLife) * 5.0;
    vec3 col = vKind > 0.5 ? spark : ember;
    gl_FragColor = vec4(col * a, 1.0);
    gl_FragColor.rgb *= vFade;
    gl_FragColor.a *= vFade;
  }
`;

// ---------------------------------------------------------------- smoke
const SMOKE_VERTEX = /* glsl */ `
  attribute vec3 aPos;
  attribute vec3 aState; // age (0 to 1), size, seed
  varying vec2 vUv;
  varying float vLife;
  varying float vAlpha;
  ${SEE}
  void main() {
    vUv = uv + 0.5;
    float life = aState.x;
    vLife = life;
    vAlpha = sin(life * 3.14159) * 0.2 * (1.0 - life * 0.3);
    float size = aState.y * (0.45 + life * 1.9);
    vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
    mv.xy += position.xy * 2.0 * size;
    vFade = seeFade(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const SMOKE_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying float vLife;
  varying float vAlpha;
  ${NOISE}
  ${SEE_FRAGMENT}
  void main() {
    vec2 q = vUv - 0.5;
    float d = length(q) * 2.0;
    float n = vnoise(q * 5.0 + vLife * 3.0);
    float a = exp(-d * d * 3.2) * (0.55 + 0.45 * n) * vAlpha;
    // lit warm from the flame below it, then a cold dark grey
    vec3 col = mix(vec3(0.62, 0.3, 0.12), vec3(0.075, 0.072, 0.085), smoothstep(0.0, 0.3, vLife));
    gl_FragColor = vec4(col, a);
    gl_FragColor.rgb *= vFade;
    gl_FragColor.a *= vFade;
  }
`;

// ---------------------------------------------------------------- pools of light on the stone
const POOL_VERTEX = /* glsl */ `
  attribute vec2 aParam; // seed, strength
  uniform float uTime;
  varying vec2 vUv;
  varying float vStrength;
  varying float vFlicker;
  void main() {
    vUv = uv;
    vStrength = aParam.y;
    vFlicker = 0.8 + 0.2 * (sin(uTime * 9.1 + aParam.x * 40.0) * 0.45 + sin(uTime * 5.3 + aParam.x * 68.0) * 0.35 + sin(uTime * 17.3 + aParam.x * 24.0) * 0.2);
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const POOL_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying float vStrength;
  varying float vFlicker;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = pow(max(1.0 - d, 0.0), 2.0);
    gl_FragColor = vec4(vec3(1.0, 0.46, 0.14) * a * vStrength * vFlicker * 0.7, 1.0);
  }
`;

function instanced(base: BufferGeometry, count: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute("position", base.getAttribute("position"));
  g.setAttribute("uv", base.getAttribute("uv"));
  g.instanceCount = count;
  return g;
}
const attr = (g: InstancedBufferGeometry, name: string, size: number, values: number[]) => g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), size));

interface Layers {
  flames: InstancedBufferGeometry;
  halos: InstancedBufferGeometry;
  embers: InstancedBufferGeometry | null;
  smoke: InstancedBufferGeometry | null;
  pools: { geometry: BufferGeometry; count: number } | null;
  sim: FlameSim;
  /** The attributes the simulation rewrites each frame. */
  dynamic: InstancedBufferAttribute[];
  flameState: Float32Array;
}

function emittersOf(sources: readonly FlameSource[]): Emitter[] {
  return sources.map((s) => ({ x: s.position[0], y: s.position[1], z: s.position[2], width: s.width, height: s.height, embers: s.embers, sparks: s.sparks, smoke: s.smoke, seed: s.seed, floorY: s.floorY }));
}

/** A dynamic instanced attribute that shares its numbers with the simulation (it is rewritten in place every frame). */
function live(g: InstancedBufferGeometry, name: string, array: Float32Array, size: number, dynamic: InstancedBufferAttribute[]): void {
  const a = new InstancedBufferAttribute(array, size);
  a.setUsage(DynamicDrawUsage);
  g.setAttribute(name, a);
  dynamic.push(a);
}

/** Everything the flames of a set of sources draw, as instanced geometry. `detail` thins the embers and smoke for the cheaper tiers. */
function buildLayers(sources: readonly FlameSource[], detail: number): Layers {
  const plane = new PlaneGeometry(1, 1);
  const flat = plane.clone().translate(0, 0.5, 0);
  const dynamic: InstancedBufferAttribute[] = [];
  const sim = new FlameSim(emittersOf(sources), detail, 7);
  const flames = instanced(flat, sources.length);
  attr(flames, "aPos", 3, sources.flatMap((s) => s.position));
  attr(flames, "aSize", 3, sources.flatMap((s) => [s.width, s.height, s.seed]));
  const flameState = new Float32Array(sources.length * 3);
  live(flames, "aState", flameState, 3, dynamic);
  const halos = instanced(plane, sources.length);
  attr(halos, "aPos", 3, sources.flatMap((s) => [s.position[0], s.position[1] + s.height * 0.35, s.position[2]]));
  attr(halos, "aSize", 3, sources.flatMap((s) => [s.halo, s.seed, 0.55 * Math.min(1.5, 0.35 + s.height * 2.2)]));
  let embers: InstancedBufferGeometry | null = null;
  let smoke: InstancedBufferGeometry | null = null;
  if (sim.blazing > 0) {
    embers = instanced(plane, sim.blazing);
    live(embers, "aPos", sim.pos.subarray(0, sim.blazing * 3), 3, dynamic);
    live(embers, "aVel", sim.vel.subarray(0, sim.blazing * 3), 3, dynamic);
    live(embers, "aState", sim.state.subarray(0, sim.blazing * 3), 3, dynamic);
  }
  if (sim.count > sim.blazing) {
    smoke = instanced(plane, sim.count - sim.blazing);
    live(smoke, "aPos", sim.pos.subarray(sim.blazing * 3), 3, dynamic);
    live(smoke, "aState", sim.state.subarray(sim.blazing * 3), 3, dynamic);
  }
  const withPool = sources.filter((s) => s.pool);
  let pools: Layers["pools"] = null;
  if (withPool.length) {
    const g = plane.clone();
    g.setAttribute("aParam", new InstancedBufferAttribute(new Float32Array(withPool.flatMap((s) => [s.seed, s.pool!.strength])), 2));
    pools = { geometry: g, count: withPool.length };
  }
  sim.flameState(flameState);
  return { flames, halos, embers, smoke, pools, sim, dynamic, flameState };
}

const material = (vertexShader: string, fragmentShader: string, blending: typeof AdditiveBlending | typeof NormalBlending, uniforms: Record<string, { value: number | Vector3 }>) =>
  new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, blending, side: DoubleSide, toneMapped: false });

export interface FireProps {
  fires: readonly Fire[];
  focus: Vec3;
  tier: TierSpec;
  motion: boolean;
}

/** A real, flickering warm light over the fire with the biggest say in a place (the braziers, the first torches). */
export function FireLight({ source, index, motion, intensity, distance }: { source: FlameSource; index: number; motion: boolean; intensity: number; distance: number }) {
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    if (!light.current) return;
    const f = motion ? flicker(clock.elapsedTime, source.seed + index * 0.13) : 1;
    // a gust bends the flame and dips the light; lightning makes no difference to a fire
    light.current.intensity = intensity * f * (1 - hallAtmosphere.gust * 0.12);
    if (motion) light.current.position.x = source.position[0] + Math.sin(clock.elapsedTime * 3.1 + index) * 0.04;
  });
  return <pointLight ref={light} color="#ff9a3c" intensity={intensity} distance={distance} decay={2} position={[source.position[0], source.position[1] + source.height * 0.55, source.position[2]]} />;
}

export interface FlameLayersProps {
  sources: readonly FlameSource[];
  /** The cat's focus point (the shared, live one): flames in front of it fade away round it. */
  focus: Vec3;
  tier: TierSpec;
  motion: boolean;
  children?: ReactNode;
}

/** The drawing of a set of flames (the flames, halos, embers, smoke and pools of light), in the local space of whatever it is placed in. */
export function FlameLayers({ sources, focus, tier, motion, children }: FlameLayersProps) {
  const detail = tier.particleScale >= 1 ? 1 : tier.particleScale >= 0.5 ? 0.6 : 0.25;
  const layers = useMemo(() => buildLayers(sources, detail), [sources, detail]);
  const shared = useMemo(() => ({ uTime: { value: 0 }, uGust: { value: 0 }, uScale: { value: 1 }, uFocus: { value: new Vector3() } }), []);
  const materials = useMemo(
    () => ({
      flame: material(FLAME_VERTEX, FLAME_FRAGMENT, AdditiveBlending, { uTime: shared.uTime, uGust: shared.uGust, uFocus: shared.uFocus }),
      halo: material(HALO_VERTEX, HALO_FRAGMENT, AdditiveBlending, { uTime: shared.uTime, uFocus: shared.uFocus }),
      ember: material(EMBER_VERTEX, EMBER_FRAGMENT, AdditiveBlending, { uScale: shared.uScale, uFocus: shared.uFocus }),
      smoke: material(SMOKE_VERTEX, SMOKE_FRAGMENT, NormalBlending, { uFocus: shared.uFocus }),
      pool: material(POOL_VERTEX, POOL_FRAGMENT, AdditiveBlending, { uTime: shared.uTime }),
    }),
    [shared],
  );
  const poolMesh = useRef<InstancedMesh>(null);
  useEffect(
    () => () => {
      layers.flames.dispose();
      layers.halos.dispose();
      layers.embers?.dispose();
      layers.smoke?.dispose();
      layers.pools?.geometry.dispose();
    },
    [layers],
  );
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);

  // Lay each pool on its surface: a disc turned to face along its normal, `radius` across.
  useEffect(() => {
    const mesh = poolMesh.current;
    if (!mesh) return;
    const m = new Matrix4();
    const q = new Quaternion();
    sources
      .filter((s) => s.pool)
      .forEach((s, i) => {
        const pool = s.pool!;
        q.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...pool.normal).normalize());
        m.compose(new Vector3(...pool.center).addScaledVector(new Vector3(...pool.normal), 0.012), q, new Vector3(pool.radius * 2, pool.radius * 2, 1));
        mesh.setMatrixAt(i, m);
      });
    mesh.instanceMatrix.needsUpdate = true;
  }, [sources, layers]);

  useFrame(({ clock }, delta) => {
    shared.uTime.value = motion ? clock.elapsedTime : 0;
    shared.uGust.value = hallAtmosphere.gust;
    shared.uFocus.value.set(focus[0], focus[1], focus[2]);
    if (!motion) return;
    // the draught: a slowly turning direction as strong as the hall's gust is (and a small breath always)
    const dir = clock.elapsedTime * 0.05;
    const strength = 0.12 + hallAtmosphere.gust * 0.75;
    layers.sim.advance(delta, { x: Math.cos(dir) * strength, z: Math.sin(dir) * strength });
    layers.sim.flameState(layers.flameState);
    for (const a of layers.dynamic) a.needsUpdate = true;
  });

  return (
    <group>
      {layers.pools && (
        <instancedMesh ref={poolMesh} args={[layers.pools.geometry, materials.pool, layers.pools.count]} frustumCulled={false} renderOrder={4} />
      )}
      <mesh geometry={layers.halos} material={materials.halo} frustumCulled={false} renderOrder={5} layers-mask={3} />
      {layers.smoke && <mesh geometry={layers.smoke} material={materials.smoke} frustumCulled={false} renderOrder={5} />}
      <mesh geometry={layers.flames} material={materials.flame} frustumCulled={false} renderOrder={6} layers-mask={3} />
      {layers.embers && <mesh geometry={layers.embers} material={materials.ember} frustumCulled={false} renderOrder={7} layers-mask={3} />}
      {children}
    </group>
  );
}

export function Fire({ fires, focus, tier, motion }: FireProps) {
  const sources = useMemo(() => sourcesFrom(fires), [fires]);
  const lit = useMemo(() => fires.filter((f) => f.light && f.kind !== "chandelier").slice(0, tier.pointLights).map((f) => ({ fire: f, source: sourcesFrom([f])[0] })), [fires, tier.pointLights]);
  return (
    <FlameLayers sources={sources} focus={focus} tier={tier} motion={motion}>
      {lit.map(({ fire, source }, i) => (
        <FireLight key={fire.id} source={source} index={i} motion={motion} intensity={fire.kind === "brazier" ? 30 * fire.scale : 16} distance={fire.kind === "brazier" ? 17 : 11} />
      ))}
    </FlameLayers>
  );
}
