/* eslint-disable react-hooks/immutability -- three.js materials, textures and objects are mutated by design (uniforms, opacity, offsets, refs in useFrame) */

// The seaside as it appears in the scene: the merged piers, lighthouses, palms and decorations (with the palm fronds
// swaying in the wind), the boats that rock on the water, the animals (gulls, crabs, butterflies) and the lighthouse
// beam that sweeps round at night. The animations all read the water's clock, so they stand still with reduced motion.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, Color, ConeGeometry, DoubleSide, Float32BufferAttribute, Group, MeshBasicMaterial, MeshDepthMaterial, MeshStandardMaterial, PlaneGeometry, RGBADepthPacking, SphereGeometry } from "three";
import { createSurfaceMaterial, type SurfaceTextures } from "../render/surface-material";
import { waterUniforms } from "../render/water-material";
import type { TimePreset } from "../render/time-presets";
import { Chunked } from "./chunked";
import { buildBoatGeometries } from "./boat-geometry";
import { buildCoastGeometries } from "./coast-geometry";
import { buildCreatureGeometries } from "./creature-geometry";
import type { CoastSpecs } from "./map/coast";
import type { CreatureSpec, FishingBoatSpec, NpcSpec } from "./map/map-schema";
import { CAT_FRAME_H, CAT_FRAME_W, CAT_ORIGIN_PX } from "../cat/clips";
import { drawNpcStrip, stripFrame } from "../cat/npc-strip";
import { makeRadialTexture } from "../render/soft-textures";
import { lcg } from "./part-list";
import type { Vec3 } from "./stage-constants";
import { CRUMB_SECONDS, type WorldFx } from "./world-fx";

const SWAY_VERTEX_HEAD = /* glsl */ `
attribute float sway;
uniform float uWindTime;
`;
const SWAY_VERTEX = /* glsl */ `
  float swayPhase = position.x * 0.6 + position.z * 0.8;
  transformed.x += sin(uWindTime * 1.3 + swayPhase) * 0.09 * sway;
  transformed.z += cos(uWindTime * 1.05 + swayPhase * 1.3) * 0.07 * sway;
  transformed.y += sin(uWindTime * 1.7 + swayPhase) * 0.05 * sway;
`;

// Fronds that would hang between the camera and the cat are thinned out in a fine dither, so a palm never hides the cat.
const SEE_THROUGH_HEAD = /* glsl */ `
uniform vec3 uFocus;
`;
const SEE_THROUGH = /* glsl */ `
  vec3 fragView = -vViewPosition;
  vec3 catView = (viewMatrix * vec4(uFocus, 1.0)).xyz;
  float cover = 1.0 - smoothstep(0.8, 2.0, length(fragView.xy - catView.xy));
  if (fragView.z > catView.z + 0.2 && cover > 0.0) {
    float dither = fract(dot(gl_FragCoord.xy, vec2(0.7548776662, 0.5698402910)));
    if (dither < cover * 0.9) discard;
  }
`;

/** Piers, lighthouses, palms and small decorations: four merged meshes (the fronds sway). */
export function CoastMeshes({ textures, coast, focus }: { textures: SurfaceTextures; coast: CoastSpecs; focus: Vec3 }) {
  const geometries = useMemo(() => buildCoastGeometries(coast), [coast]);
  const woodMaterial = useMemo(() => createSurfaceMaterial({ profile: "wood", textures, vertexColors: true }), [textures]);
  const plainMaterial = useMemo(() => createSurfaceMaterial({ profile: "none", textures, vertexColors: true }), [textures]);
  const stoneMaterial = useMemo(() => createSurfaceMaterial({ profile: "stone", textures, vertexColors: true }), [textures]);
  const frondMaterial = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.8, metalness: 0 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = waterUniforms.uWaterTime;
      shader.uniforms.uFocus = { value: focus };
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
${SEE_THROUGH_HEAD}`).replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
${SEE_THROUGH}`);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${SWAY_VERTEX_HEAD}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${SWAY_VERTEX}`);
    };
    m.customProgramCacheKey = () => "palm-fronds-2";
    return m;
  }, [focus]);
  useEffect(() => () => Object.values(geometries).forEach((g) => g.dispose()), [geometries]);
  useEffect(() => () => [woodMaterial, plainMaterial, stoneMaterial, frondMaterial].forEach((m) => m.dispose()), [woodMaterial, plainMaterial, stoneMaterial, frondMaterial]);
  const has = (g: BufferGeometry) => Boolean(g.getAttribute("position"));
  return (
    <group>
      {has(geometries.wood) && <Chunked geometry={geometries.wood} material={woodMaterial} castShadow receiveShadow />}
      {has(geometries.plain) && <Chunked geometry={geometries.plain} material={plainMaterial} castShadow receiveShadow />}
      {has(geometries.stone) && <Chunked geometry={geometries.stone} material={stoneMaterial} castShadow receiveShadow />}
      {has(geometries.fronds) && <Chunked geometry={geometries.fronds} material={frondMaterial} castShadow />}
    </group>
  );
}

/** One boat rocking on the water: it bobs, rolls and swings a little on its own rhythm. */
function Boat({ spec, textures, fx }: { spec: FishingBoatSpec; textures: SurfaceTextures; fx?: WorldFx }) {
  const group = useRef<Group>(null);
  const geometries = useMemo(() => buildBoatGeometries(spec), [spec]);
  const woodMaterial = useMemo(() => createSurfaceMaterial({ profile: "wood", textures, vertexColors: true }), [textures]);
  const plainMaterial = useMemo(() => createSurfaceMaterial({ profile: "none", textures, vertexColors: true }), [textures]);
  useEffect(() => () => [geometries.wood, geometries.plain].forEach((g) => g.dispose()), [geometries]);
  useEffect(() => () => [woodMaterial, plainMaterial].forEach((m) => m.dispose()), [woodMaterial, plainMaterial]);
  const phase = (spec.seed * 1.7) % 6.28;
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const t = waterUniforms.uWaterTime.value;
    // A boat the cat is rowing follows the ride; any other rocks where it is moored.
    const ride = fx?.ride && spec.id && fx.ride.boat === spec.id ? fx.ride : null;
    if (ride) g.position.set(ride.x, spec.position[1], ride.z);
    else g.position.set(spec.position[0], g.position.y, spec.position[2]);
    g.position.y = spec.position[1] + Math.sin(t * 0.9 + phase) * 0.035;
    g.rotation.z = Math.sin(t * 0.75 + phase) * 0.025;
    g.rotation.x = Math.sin(t * 0.55 + phase * 1.7) * 0.018;
    g.rotation.y = (ride ? ride.heading : spec.rotationY) + Math.sin(t * 0.25 + phase) * 0.03;
  });
  return (
    <group ref={group} position={spec.position} rotation-y={spec.rotationY} scale={spec.scale}>
      <mesh geometry={geometries.wood} material={woodMaterial} castShadow receiveShadow />
      <mesh geometry={geometries.plain} material={plainMaterial} castShadow receiveShadow />
    </group>
  );
}

export function Boats({ boats, textures, fx }: { boats: readonly FishingBoatSpec[]; textures: SurfaceTextures; fx?: WorldFx }) {
  return (
    <group>
      {boats.map((b, i) => (
        <Boat key={i} spec={b} textures={textures} fx={fx} />
      ))}
    </group>
  );
}

/** Gulls, crabs and butterflies: each moves on its own little rhythm inside its patch of ground. They are scenery: the cat cannot feed, chase or touch them. */
export function Creatures({ creatures, fx }: { creatures: readonly CreatureSpec[]; fx?: WorldFx }) {
  const geometries = useMemo(() => buildCreatureGeometries(), []);
  const materials = useMemo(() => ({ plain: new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide }), wings: ["#f09ab0", "#f4d03f", "#7ab0e8", "#f4f0e0"].map((c) => new MeshBasicMaterial({ color: new Color(c), side: DoubleSide })) }), []);
  useEffect(() => () => Object.values(geometries).flat().forEach((g) => g.dispose()), [geometries]);
  useEffect(() => () => [materials.plain, ...materials.wings].forEach((m) => m.dispose()), [materials]);
  const animals = useMemo(
    () =>
      creatures.flatMap((c, ci) => {
        const rand = lcg(c.seed * 977 + ci);
        return Array.from({ length: c.count }, (_, i) => ({ kind: c.kind, home: c.position, radius: c.radius, phase: rand() * 40, heading: rand() * 6.28, spread: [(rand() - 0.5) * 2, (rand() - 0.5) * 2] as [number, number], tint: i }));
      }),
    [creatures],
  );
  const refs = useRef<(Group | null)[]>([]);
  useFrame(() => {
    const t = waterUniforms.uWaterTime.value;
    animals.forEach((a, i) => {
      const g = refs.current[i];
      if (!g) return;
      const [hx, hy, hz] = a.home;
      const p = a.phase;
      if (a.kind === "gull") {
        if (a.radius >= 6) {
          // A gull on the wing: a wide slow circle high above, wings beating, banking into the turn.
          const w = 0.12 + (a.tint % 3) * 0.02;
          const ang = t * w + p;
          g.position.set(hx + Math.cos(ang) * a.radius * (0.6 + 0.4 * a.spread[0] * a.spread[0]), hy + 5.5 + Math.sin(t * 0.3 + p) * 0.6 + (a.tint % 4) * 0.5, hz + Math.sin(ang) * a.radius * 0.6);
          g.rotation.y = -ang - Math.PI / 2;
          g.rotation.z = -0.25;
          const flap = Math.sin(t * 7 + p * 3) * 0.55;
          g.children[1]?.rotation.set(flap, 0, 0);
          g.children[2]?.rotation.set(-flap, 0, 0);
        } else {
          // A gull on the ground: it stands about, turns now and then and pecks.
          const baseX = hx + a.spread[0] * a.radius * 0.5 + Math.sin(t * 0.07 + p) * 0.2;
          const baseZ = hz + a.spread[1] * a.radius * 0.5 + Math.cos(t * 0.06 + p) * 0.2;
          // Crumbs on the sand draw the gulls nearby: they hurry over, crowd round and peck, then drift back.
          const crumbs = fx?.crumbs ?? null;
          const age = crumbs ? (performance.now() - crumbs.at) / 1000 : 99;
          const near = crumbs ? Math.hypot(crumbs.x - baseX, crumbs.z - baseZ) < 12 : false;
          const pull = near && age < CRUMB_SECONDS ? Math.min(1, age / 1.4) * Math.min(1, (CRUMB_SECONDS - age) / 2) : 0;
          const tx = crumbs ? crumbs.x + a.spread[0] * 0.5 : baseX;
          const tz = crumbs ? crumbs.z + a.spread[1] * 0.5 + 0.2 : baseZ;
          g.position.set(baseX + (tx - baseX) * pull, hy + (pull > 0.5 ? Math.abs(Math.sin(t * 9 + p)) * 0.02 : 0), baseZ + (tz - baseZ) * pull);
          g.rotation.y = pull > 0.2 && crumbs ? Math.atan2(crumbs.x - g.position.x, crumbs.z - g.position.z) - Math.PI / 2 : a.heading + Math.sin(t * 0.2 + p) * 1.2;
          const peck = Math.max(0, Math.sin(t * (1.3 + pull * 4) + p * 2)) ** (pull > 0.5 ? 2 : 6);
          g.rotation.x = peck * 0.5;
          g.children[1]?.rotation.set(1.35, 0, 0);
          g.children[2]?.rotation.set(-1.35, 0, 0);
        }
      } else if (a.kind === "crab") {
        // A crab scuttles sideways along its patch, stops, and goes back.
        const cycle = Math.sin(t * 0.35 + p);
        const move = Math.abs(Math.cos(t * 0.35 + p)) > 0.35 ? 1 : 0;
        g.position.set(hx + a.spread[0] * a.radius * 0.4 + cycle * a.radius * 0.4, hy, hz + a.spread[1] * a.radius * 0.4 + Math.sin(t * 0.17 + p) * a.radius * 0.15);
        g.rotation.y = a.heading;
        g.position.y = hy + (move ? Math.abs(Math.sin(t * 22 + p)) * 0.006 : 0);
      } else {
        // A butterfly drifts in loops, flapping.
        const ang = t * 0.4 + p;
        g.position.set(hx + Math.cos(ang) * a.radius * 0.7 + Math.sin(t * 0.9 + p) * 0.3, hy + 0.8 + Math.sin(t * 0.7 + p) * 0.35 + (a.tint % 3) * 0.2, hz + Math.sin(ang * 1.3) * a.radius * 0.6);
        g.rotation.y = -ang;
        const flap = 0.2 + Math.abs(Math.sin(t * 9 + p * 5)) * 1.0;
        g.children[0]?.rotation.set(0, 0, flap);
        g.children[1]?.rotation.set(0, 0, -flap);
      }
    });
  });
  return (
    <group>
      {animals.map((a, i) => (
        <group key={i} ref={(el) => void (refs.current[i] = el)}>
          {a.kind === "gull" && (
            <>
              <mesh geometry={geometries.gull[0]} material={materials.plain} castShadow />
              <mesh geometry={geometries.gull[1]} material={materials.plain} position={[0, 0.2, 0.05]} castShadow />
              <mesh geometry={geometries.gull[2]} material={materials.plain} position={[0, 0.2, -0.05]} castShadow />
            </>
          )}
          {a.kind === "crab" && <mesh geometry={geometries.crab[0]} material={materials.plain} castShadow />}
          {a.kind === "butterfly" && (
            <>
              <mesh geometry={geometries.butterfly[0]} material={materials.wings[a.tint % materials.wings.length]} />
              <mesh geometry={geometries.butterfly[1]} material={materials.wings[a.tint % materials.wings.length]} />
            </>
          )}
        </group>
      ))}
    </group>
  );
}

/** Colours a geometry's vertices with a brightness that falls away along +x (full at the lantern, nothing at the far end of the beam). */
function fadeAlongX(g: BufferGeometry, length: number, across: (y: number, z: number) => number = () => 1): BufferGeometry {
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getX(i) / length));
    const k = Math.max(0, (1 - t) ** 0.8) * across(pos.getY(i), pos.getZ(i));
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = k;
  }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return g;
}

/** How dark it is, from how lit the windows are: nothing by day, full at night (read live, since the day goes on while the scene stands). */
export const nightness = (windowGlow: number): number => Math.min(1, Math.max(0, (windowGlow - 0.35) / 2.4));

/**
 * The lighthouse's beam: two long soft cones turning slowly round the lantern at night, a halo at the lantern, and two streaks of
 * light laid on the sea that sweep round with them (the cones are high above the camera's frame; the streaks are what a player on
 * the beach sees go by).
 */
export function LighthouseBeams({ lighthouses, preset, motion }: { lighthouses: CoastSpecs["lighthouses"]; preset: TimePreset; motion: boolean }) {
  const groups = useRef<(Group | null)[]>([]);
  const cone = useMemo(() => {
    const g = new ConeGeometry(1.2, 15, 20, 1, true);
    // Apex at the origin, opening along +x, tipped a little down toward the sea.
    g.rotateZ(Math.PI / 2);
    g.translate(7.5, 0, 0);
    return fadeAlongX(g, 15);
  }, []);
  const streak = useMemo(() => {
    const g = new PlaneGeometry(16, 3.2, 16, 4);
    g.rotateX(-Math.PI / 2);
    g.translate(9.5, 0, 0);
    return fadeAlongX(g, 17.5, (_y, z) => Math.max(0, 1 - (z / 1.6) ** 2));
  }, []);
  const coneMaterial = useMemo(() => new MeshBasicMaterial({ color: "#ffe9b0", vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }), []);
  const streakMaterial = useMemo(() => new MeshBasicMaterial({ color: "#fff0c0", vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }), []);
  const halo = useMemo(() => new SphereGeometry(0.9, 12, 8), []);
  const haloMaterial = useMemo(() => new MeshBasicMaterial({ color: "#ffe6a0", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }), []);
  useEffect(() => () => [cone, streak, halo, coneMaterial, streakMaterial, haloMaterial].forEach((x) => x.dispose()), [cone, streak, halo, coneMaterial, streakMaterial, haloMaterial]);
  useFrame(() => {
    const night = nightness(preset.windowGlow);
    coneMaterial.opacity = 0.3 * night;
    streakMaterial.opacity = 0.42 * night;
    haloMaterial.opacity = 0.35 * night;
    // The beam turns once in about twelve seconds; the sea streaks follow it.
    const angle = motion ? waterUniforms.uWaterTime.value * 0.5 : 0.8;
    for (const g of groups.current) if (g) g.rotation.y = angle;
  });
  return (
    <group>
      {lighthouses.map((l, i) => {
        const lantern = l.position[1] + (0.63 + 7 + 0.1 + 0.55) * l.scale;
        return (
          <group key={i}>
            <group position={[l.position[0], lantern, l.position[2]]}>
              <mesh geometry={halo} material={haloMaterial} />
              <group ref={(el) => void (groups.current[i * 2] = el)} rotation-z={-0.09}>
                <mesh geometry={cone} material={coneMaterial} scale={[l.scale, l.scale, l.scale]} />
                <mesh geometry={cone} material={coneMaterial} scale={[-l.scale, l.scale, l.scale]} />
              </group>
            </group>
            <group position={[l.position[0], 0.04, l.position[2]]} ref={(el) => void (groups.current[i * 2 + 1] = el)}>
              <mesh geometry={streak} material={streakMaterial} scale={[l.scale, 1, l.scale]} />
              <mesh geometry={streak} material={streakMaterial} scale={[-l.scale, 1, l.scale]} />
            </group>
          </group>
        );
      })}
    </group>
  );
}

/** One character cat: a few frames of its sitting loop drawn in its own coat, standing in the scene like the player's sprite (it breathes and blinks). */
function NpcCat({ spec, unitsPerPx, lean, pitchDeg, look, castShadow }: { spec: NpcSpec; unitsPerPx: number; lean: number; pitchDeg: number; look: TimePreset; castShadow: boolean }) {
  const body = useRef<MeshStandardMaterial>(null);
  const strip = useMemo(() => drawNpcStrip(spec.coat, spec.direction, spec.pose), [spec.coat, spec.direction, spec.pose]);
  const depthMaterial = useMemo(() => new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: strip.color, alphaTest: 0.5, side: DoubleSide }), [strip]);
  const blob = useMemo(() => makeRadialTexture(64, [[0, "rgba(255,255,255,0.9)"], [0.55, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]]), []);
  useEffect(() => {
    for (const t of [strip.color, strip.normal]) t.repeat.set(1 / strip.frames, 1);
  }, [strip]);
  useEffect(() => () => [strip.color, strip.normal, depthMaterial, blob].forEach((x) => x.dispose()), [strip, depthMaterial, blob]);
  const phase = (spec.position[0] * 3.1 + spec.position[2] * 1.7) % 5;
  useFrame(() => {
    if (body.current) body.current.emissiveIntensity = look.catGlow;
    const f = stripFrame(waterUniforms.uWaterTime.value, phase, strip.frames);
    for (const t of [strip.color, strip.normal]) t.offset.set(f / strip.frames, 0);
  });
  const s = spec.scale;
  const width = CAT_FRAME_W * unitsPerPx * s;
  const height = CAT_FRAME_H * unitsPerPx * s;
  const lift = (CAT_ORIGIN_PX[1] - CAT_FRAME_H / 2) * unitsPerPx * s;
  return (
    <group position={spec.position}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={2}>
        <planeGeometry args={[30 * unitsPerPx * s, 15 * unitsPerPx * s]} />
        <meshBasicMaterial map={blob} transparent opacity={0.35} depthWrite={false} color="#120c24" toneMapped={false} />
      </mesh>
      <group rotation-x={-((pitchDeg * Math.PI) / 180) * lean}>
        <mesh position-y={lift} castShadow={castShadow} receiveShadow customDepthMaterial={depthMaterial}>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial ref={body} map={strip.color} normalMap={strip.normal} alphaTest={0.5} roughness={1} metalness={0} emissive="#ffffff" emissiveMap={strip.color} emissiveIntensity={look.catGlow} side={DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/** The character cats of a map. */
export function NpcCats({ npcs, unitsPerPx, lean, pitchDeg, look, castShadow }: { npcs: readonly NpcSpec[]; unitsPerPx: number; lean: number; pitchDeg: number; look: TimePreset; castShadow: boolean }) {
  return (
    <group>
      {npcs.map((n) => (
        <NpcCat key={n.id} spec={n} unitsPerPx={unitsPerPx} lean={lean} pitchDeg={pitchDeg} look={look} castShadow={castShadow} />
      ))}
    </group>
  );
}
