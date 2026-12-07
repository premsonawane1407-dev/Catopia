/* eslint-disable react-hooks/immutability -- the weather, the dust and the mist are driven in place every frame */

// The hall's air. A slow draught that comes in gusts and settles (the cloth, the chandeliers and the flames all lean on it); now and then lightning, seen only
// through the glass and as a cold flash on the stone (a short flicker of light and a roll of thunder a moment after); a few motes of dust turning in the
// moonlight, and a low cold mist lying along the floor. Restrained: the gusts are mostly mild, the lightning rare, the dust sparse, the mist faint.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, NormalBlending, PlaneGeometry, ShaderMaterial, type AmbientLight } from "three";
import type { TierSpec } from "../../quality/tiers";
import { HALL } from "./layout";
import { hallAtmosphere } from "./atmosphere-state";

const DUST_VERTEX = /* glsl */ `
  attribute vec3 aPos;
  attribute float aSeed;
  uniform float uTime;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vUv = uv + 0.5;
    float t = uTime;
    vec3 p = aPos + vec3(sin(t * 0.09 + aSeed * 40.0) * 0.6, sin(t * 0.07 + aSeed * 23.0) * 0.4 - mod(t * 0.012 + aSeed * 7.0, 1.0) * 0.8, cos(t * 0.08 + aSeed * 31.0) * 0.6);
    float twinkle = pow(sin(t * 0.55 + aSeed * 90.0) * 0.5 + 0.5, 3.0);
    vAlpha = 0.1 + 0.55 * twinkle;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    mv.xy += position.xy * 2.0 * (0.016 + aSeed * 0.014);
    gl_Position = projectionMatrix * mv;
  }
`;
const DUST_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.1, 1.0, d)) * vAlpha;
    gl_FragColor = vec4(vec3(0.8, 0.85, 1.0) * 1.6 * a, 1.0);
  }
`;
const MIST_VERTEX = /* glsl */ `
  varying vec2 vXZ;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vXZ = w.xz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const MIST_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uAmount;
  uniform float uPhase;
  varying vec2 vXZ;
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    vec2 q = vXZ * 0.22 + vec2(uTime * 0.012 + uPhase, -uTime * 0.008);
    float n = vnoise(q) * 0.55 + vnoise(q * 2.3 + 7.0) * 0.3 + vnoise(q * 5.1 - 3.0) * 0.15;
    float cloud = smoothstep(0.38, 0.8, n);
    // thin out toward the walls and the ends of the hall
    float edge = smoothstep(7.8, 5.5, abs(vXZ.x)) * smoothstep(${HALL.north.toFixed(1)}, ${(HALL.north + 3).toFixed(1)}, vXZ.y) * smoothstep(${HALL.south.toFixed(1)}, ${(HALL.south - 3).toFixed(1)}, vXZ.y);
    gl_FragColor = vec4(vec3(0.2, 0.25, 0.4), cloud * edge * uAmount);
  }
`;

/** A schedule of lightning: the gap to the next strike and the strike's shape, as the strength of the flash over time since it began. */
export function strikeEnvelope(t: number): number {
  // two quick flashes with a dark gap, then a long fall
  if (t < 0) return 0;
  if (t < 0.07) return 1;
  if (t < 0.15) return 0.12;
  if (t < 0.27) return 0.75;
  return 0.75 * Math.exp(-(t - 0.27) * 5.5);
}

export function nextStrikeGap(rand: () => number, first: boolean): number {
  return first ? 7 + rand() * 6 : 22 + rand() * 32;
}

/** The target of the draught: mostly a breath, now and then a real gust. */
export function nextGust(rand: () => number): { target: number; hold: number } {
  const r = rand();
  if (r < 0.62) return { target: 0.05 + rand() * 0.2, hold: 3 + rand() * 5 };
  if (r < 0.9) return { target: 0.35 + rand() * 0.3, hold: 1.6 + rand() * 2.4 };
  return { target: 0.8 + rand() * 0.25, hold: 1.2 + rand() * 1.6 };
}

export interface HallAirProps {
  tier: TierSpec;
  motion: boolean;
  /** Called when a strike begins, with the seconds until its thunder is heard (the audio plays it). */
  onThunder?: (delay: number) => void;
}

export function HallAir({ tier, motion, onThunder }: HallAirProps) {
  const ambient = useRef<AmbientLight>(null);
  const sim = useRef({ gustTarget: 0.1, gustHold: 2, nextStrike: 0, strikeAt: -1, rng: 12345, started: false });
  const rand = useMemo(() => {
    return () => {
      sim.current.rng = (sim.current.rng * 1664525 + 1013904223) >>> 0;
      return sim.current.rng / 4294967296;
    };
  }, []);

  const dustCount = tier.post ? (tier.particleScale >= 1 ? 150 : 70) : 0;
  const dust = useMemo(() => {
    if (!dustCount) return null;
    const base = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    g.instanceCount = dustCount;
    let s = 99;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const pos: number[] = [];
    const seed: number[] = [];
    for (let i = 0; i < dustCount; i++) {
      pos.push((r() - 0.5) * 13, 0.6 + r() * 7.5, HALL.north + 2 + r() * 28);
      seed.push(r());
    }
    g.setAttribute("aPos", new InstancedBufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(seed), 1));
    return g;
  }, [dustCount]);
  const shared = useMemo(() => ({ uTime: { value: 0 } }), []);
  const dustMaterial = useMemo(() => new ShaderMaterial({ vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT, uniforms: shared, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false }), [shared]);
  const mist = useMemo(() => {
    if (!tier.post) return null;
    const g = new PlaneGeometry(HALL.halfWidth * 2, HALL.south - HALL.north);
    g.rotateX(-Math.PI / 2);
    const levels = tier.particleScale >= 1 ? [0.14, 0.42, 0.78] : [0.3];
    return { geometry: g as BufferGeometry, levels, materials: levels.map((_, i) => new ShaderMaterial({ vertexShader: MIST_VERTEX, fragmentShader: MIST_FRAGMENT, uniforms: { uTime: shared.uTime, uAmount: { value: 0.085 - i * 0.015 }, uPhase: { value: i * 3.7 } }, transparent: true, depthWrite: false, blending: NormalBlending, side: DoubleSide })) };
  }, [tier.post, tier.particleScale, shared]);
  useEffect(() => () => void dust?.dispose(), [dust]);
  useEffect(() => () => dustMaterial.dispose(), [dustMaterial]);
  useEffect(
    () => () => {
      mist?.geometry.dispose();
      mist?.materials.forEach((m) => m.dispose());
    },
    [mist],
  );
  useEffect(
    () => () => {
      hallAtmosphere.lightning = 0;
      hallAtmosphere.gust = 0;
    },
    [],
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    shared.uTime.value = motion ? t : 0;
    if (!motion) {
      hallAtmosphere.gust = 0;
      hallAtmosphere.lightning = 0;
      if (ambient.current) ambient.current.intensity = 0;
      return;
    }
    const s = sim.current;
    if (!s.started) {
      s.started = true;
      s.nextStrike = t + nextStrikeGap(rand, true);
    }
    // the draught: rises quickly toward its target, falls away slowly, then picks a new target
    s.gustHold -= dt;
    if (s.gustHold <= 0) {
      const g = nextGust(rand);
      s.gustTarget = g.target;
      s.gustHold = g.hold;
    }
    const rate = s.gustTarget > hallAtmosphere.gust ? 1 / 1.1 : 1 / 2.8;
    hallAtmosphere.gust += (s.gustTarget - hallAtmosphere.gust) * (1 - Math.exp(-dt * rate));
    // lightning
    if (s.strikeAt < 0 && t >= s.nextStrike) {
      s.strikeAt = t;
      onThunder?.(0.5 + rand() * 1.6);
    }
    if (s.strikeAt >= 0) {
      const e = strikeEnvelope(t - s.strikeAt);
      hallAtmosphere.lightning = e;
      if (t - s.strikeAt > 2.2) {
        s.strikeAt = -1;
        hallAtmosphere.lightning = 0;
        s.nextStrike = t + nextStrikeGap(rand, false);
      }
    }
    if (ambient.current) ambient.current.intensity = hallAtmosphere.lightning * 2.4;
  });

  return (
    <group>
      <ambientLight ref={ambient} color="#a9c0ff" intensity={0} />
      {dust && <mesh geometry={dust} material={dustMaterial} frustumCulled={false} renderOrder={8} />}
      {mist?.levels.map((y, i) => (
        <mesh key={y} geometry={mist.geometry} material={mist.materials[i]} position={[0, y, (HALL.south + HALL.north) / 2]} frustumCulled={false} renderOrder={4 + i} />
      ))}
    </group>
  );
}
