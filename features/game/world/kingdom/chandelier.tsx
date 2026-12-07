// The chandeliers: an old iron wheel on a long chain from the vault, two rings of candles (every one with a living flame), curling arms and pendants. The whole
// thing is a pendulum: the draught pushes it (the hall's gust), it swings out slowly and swings back, and never quite stops; its flames and its light move with
// it, so the shadows of the pillars slide a little across the floor.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferGeometry, Matrix4, MeshStandardMaterial, TorusGeometry, SphereGeometry, ConeGeometry, CylinderGeometry, type Group, type PointLight, type Texture } from "three";
import type { TierSpec } from "../../quality/tiers";
import { withFlameLights } from "../../render/flame-lights";
import { seeThroughCat } from "../../render/see-through";
import type { Vec3 } from "../stage-constants";
import { hallAtmosphere } from "./atmosphere-state";
import { flicker, type FlameSource } from "./fire-sources";
import { FlameLayers } from "./fire";
import { BRONZE, IRON, RX, RY, S, T, at, curveOf, lcg, newKit, taperedTube } from "./kit";

/** From the pivot (the ring in the vault) down: the chain, the hub, the rings. */
const CHAIN = 3.5;
const HUB_Y = -CHAIN - 0.2;
const OUTER = { y: -CHAIN - 0.75, r: 1.28, n: 12, candle: 0.3 };
const INNER = { y: -CHAIN - 0.5, r: 0.64, n: 6, candle: 0.22 };

/** Where each candle's flame burns, in the chandelier's own frame. */
export function chandelierFlames(): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const ring of [OUTER, INNER]) {
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * Math.PI * 2 + (ring === INNER ? Math.PI / ring.n : 0);
      out.push([Math.cos(a) * ring.r, ring.y + 0.06 + ring.candle + 0.03, Math.sin(a) * ring.r]);
    }
  }
  return out;
}

function buildChandelier(): BufferGeometry {
  const k = newKit();
  const I = new Matrix4();
  const rand = lcg(2024);
  const iron = IRON[0];
  // the chain: alternating links, and a heavy ring at the top
  const linkLen = 0.14;
  for (let i = 0; i < Math.round(CHAIN / linkLen); i++) k.metal.add(new TorusGeometry(0.05, 0.013, 5, 10), IRON[1], at(I, T(0, -i * linkLen - 0.05, 0), RY(i % 2 ? Math.PI / 2 : 0), S(0.8, 1.35, 1)));
  k.metal.add(new TorusGeometry(0.16, 0.03, 6, 14), IRON[2], at(I, T(0, -0.02, 0)));
  // hub: a ball with a cap and a hanging finial
  k.metal.add(new SphereGeometry(0.2, 12, 9), iron, at(I, T(0, HUB_Y, 0), S(1, 1.1, 1)));
  k.metal.add(new CylinderGeometry(0.1, 0.16, 0.2, 10), IRON[1], at(I, T(0, HUB_Y + 0.22, 0)));
  k.metal.add(new ConeGeometry(0.1, 0.6, 8), IRON[1], at(I, T(0, OUTER.y - 0.52, 0), RX(Math.PI)));
  k.metal.add(new SphereGeometry(0.07, 8, 6), BRONZE[0], at(I, T(0, OUTER.y - 0.84, 0)));
  // the rings, and curling arms from the hub out to the outer ring
  k.metal.add(new TorusGeometry(OUTER.r, 0.04, 7, 40), iron, at(I, T(0, OUTER.y, 0), RX(Math.PI / 2)));
  k.metal.add(new TorusGeometry(OUTER.r * 0.93, 0.02, 5, 40), BRONZE[2], at(I, T(0, OUTER.y + 0.05, 0), RX(Math.PI / 2)));
  k.metal.add(new TorusGeometry(INNER.r, 0.034, 7, 28), iron, at(I, T(0, INNER.y, 0), RX(Math.PI / 2)));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const arm = curveOf([
      [0, HUB_Y - 0.1, 0],
      [c * 0.35, HUB_Y - 0.55, s * 0.35],
      [c * 0.9, HUB_Y - 0.5, s * 0.9],
      [c * OUTER.r * 0.96, OUTER.y + 0.02, s * OUTER.r * 0.96],
    ]);
    k.metal.add(taperedTube(arm, 0.035, 0.022, 14, 6), iron);
    // a scroll at the elbow
    k.metal.add(new TorusGeometry(0.12, 0.014, 5, 12), BRONZE[1], at(I, T(c * 0.55, HUB_Y - 0.62, s * 0.55), RY(-a)));
    // a pendant hanging from the ring between the arms
    const b = a + Math.PI / 6;
    k.metal.add(new ConeGeometry(0.06, 0.3, 6), BRONZE[0], at(I, T(Math.cos(b) * OUTER.r, OUTER.y - 0.18, Math.sin(b) * OUTER.r), RX(Math.PI)));
    k.metal.add(new SphereGeometry(0.045, 6, 5), BRONZE[1], at(I, T(Math.cos(b) * OUTER.r, OUTER.y - 0.36, Math.sin(b) * OUTER.r)));
  }
  // candles: a drip pan, a wax body (cream, a drip down it) and a charred wick, on each ring
  for (const ring of [OUTER, INNER]) {
    for (let i = 0; i < ring.n; i++) {
      const a = (i / ring.n) * Math.PI * 2 + (ring === INNER ? Math.PI / ring.n : 0);
      const x = Math.cos(a) * ring.r;
      const z = Math.sin(a) * ring.r;
      k.metal.add(new CylinderGeometry(0.1, 0.05, 0.035, 8), iron, at(I, T(x, ring.y + 0.05, z)));
      k.metal.add(new CylinderGeometry(0.035, 0.04, ring.candle, 8), rand() < 0.5 ? "#d9cfb2" : "#c9bd9b", at(I, T(x, ring.y + 0.06 + ring.candle / 2, z)));
      k.metal.add(new CylinderGeometry(0.014, 0.01, ring.candle * 0.45, 5), "#e6dcc0", at(I, T(x + 0.032, ring.y + 0.06 + ring.candle * 0.75, z)));
      k.metal.add(new CylinderGeometry(0.004, 0.004, 0.04, 3), "#0e0c0a", at(I, T(x, ring.y + 0.06 + ring.candle + 0.02, z)));
    }
  }
  return k.metal.merge();
}

export interface ChandelierProps {
  id: string;
  position: [number, number, number];
  seed: number;
  /** Carries a real light (the tier decides how many of the hall's chandeliers may). */
  light: boolean;
  focus: Vec3;
  tier: TierSpec;
  motion: boolean;
  /** What its metal reflects (kingdom/shine.ts); none on the lowest tier. */
  environment?: Texture | null;
}

export function Chandelier({ position, seed, light, focus, tier, motion, environment = null }: ChandelierProps) {
  const group = useRef<Group>(null);
  const lamp = useRef<PointLight>(null);
  const geometry = useMemo(() => buildChandelier(), []);
  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.7, envMap: environment, envMapIntensity: 1.15 });
    seeThroughCat(m, focus, { near: 1.7, far: 4.4, amount: 0.95, key: "chandelier-see-through" });
    withFlameLights(m);
    return m;
  }, [focus, environment]);
  const sources = useMemo<FlameSource[]>(
    () => chandelierFlames().map((p, i) => ({ position: p, width: 0.034, height: 0.12, seed: ((seed * 3 + i * 17) % 1000) / 1000, embers: 0, sparks: 0, smoke: false, halo: 0.38, pool: null, floorY: -3.5 })),
    [seed],
  );
  const state = useRef({ ax: 0, az: 0, vx: 0, vz: 0 });
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(({ clock }, delta) => {
    const g = group.current;
    if (!g) return;
    if (!motion) {
      g.rotation.set(0, 0, 0);
      return;
    }
    const t = clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const s = state.current;
    // a pendulum about 3.5 long swings in about 3.7 seconds; the draught pushes it along a slowly turning direction
    const dir = t * 0.07 + seed;
    const push = hallAtmosphere.gust * 0.55 + 0.02 * Math.sin(t * 0.37 + seed) + 0.01 * Math.sin(t * 1.1 + seed * 2);
    s.vx += (-2.9 * s.ax - 0.16 * s.vx + push * Math.cos(dir)) * dt;
    s.vz += (-2.9 * s.az - 0.16 * s.vz + push * Math.sin(dir)) * dt;
    s.ax = Math.max(-0.12, Math.min(0.12, s.ax + s.vx * dt));
    s.az = Math.max(-0.12, Math.min(0.12, s.az + s.vz * dt));
    g.rotation.set(s.ax, 0, s.az);
    if (lamp.current) lamp.current.intensity = 15 * flicker(t, seed * 0.001 + 0.2) * (1 - hallAtmosphere.gust * 0.1);
  });

  return (
    <group ref={group} position={position}>
      <mesh geometry={geometry} material={material} castShadow layers-mask={3} />
      <FlameLayers sources={sources} focus={focus} tier={tier} motion={motion}>
        {light && tier.pointLights > 2 && <pointLight ref={lamp} color="#ffa04a" intensity={15} distance={16} decay={2} position={[0, OUTER.y + 0.5, 0]} />}
      </FlameLayers>
    </group>
  );
}
