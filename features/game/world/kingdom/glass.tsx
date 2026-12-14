/* eslint-disable react-hooks/immutability -- the glass, the light patches and the shafts follow the sun in place every frame */

// Stained glass and the coloured light it throws. Each window's panes are drawn lit from behind (the picture of `glass-texture.ts`, brighter than white so it
// blooms); each window that "casts" also lays that same picture on the floor where its light falls, and fills the air between the glass and the floor with a faint
// tinted shaft with dust drifting in it. The light's direction is the day's own (the sun's or the moon's, from the live look), so the patches slide across the floor
// as the hours go by, come in through the windows on the side the sun is on, are warm gold at noon and cold blue at night, and are gone when the sun is behind
// the wall or below the horizon. Lightning makes it all flare for a moment.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Vector3, type Texture } from "three";
import type { TierSpec } from "../../quality/tiers";
import type { TimePreset } from "../../render/time-presets";
import { hallAtmosphere } from "./atmosphere-state";
import { makeGlassTexture, paletteTint } from "./glass-texture";
import { archPoints } from "./kit";
import type { GlassWindow } from "./layout";
import { HALL } from "./plan";
import { glassGeometry, panesOf } from "./windows";

const FLOOR_Y = 0.05;
/** The most windows whose shafts one draw can carry (a uniform array in the shader). */
const MAX_WINDOWS = 48;
/** How much of the light a shaft's air holds (its brightest alpha, at the glass): enough to see the beam against dark stone, not enough to fog the room. */
const SHAFT_STRENGTH = 0.1;

/** The room a window's light falls into: its floor's rectangle, in the hall's frame. */
export interface LightRoom {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const NAVE: LightRoom = { x0: -HALL.halfWidth, x1: HALL.halfWidth, z0: HALL.north, z1: HALL.south };

const windowMatrix = (win: GlassWindow) => new Matrix4().makeTranslation(win.position[0], win.position[1] - win.height / 2, win.position[2]).multiply(new Matrix4().makeRotationY(win.facing));

/** A window's panes in the hall's frame, keeping each corner's picture coordinates: the shader carries them down the light onto the floor. */
function patchGeometry(win: GlassWindow): BufferGeometry {
  const g = glassGeometry(win);
  g.applyMatrix4(windowMatrix(win));
  return g;
}

/** The ribbons that make the sides of the shafts of light: for each pointed pane, from the glass's outline (along 0) to the same outline on the floor (along 1). */
function shaftGeometry(windows: readonly GlassWindow[]): { geometry: BufferGeometry; indexOfWindow: number[] } | null {
  const positions: number[] = [];
  const along: number[] = [];
  const colors: number[] = [];
  const seeds: number[] = [];
  const which: number[] = [];
  const indexOfWindow: number[] = [];
  windows.forEach((win, wi) => {
    if (!win.casts) return;
    const slot = indexOfWindow.length;
    indexOfWindow.push(wi);
    const m = windowMatrix(win);
    const tint = paletteTint(win.palette);
    for (const p of panesOf(win)) {
      if (p.kind !== "arch") continue;
      const outline = archPoints(p.w, p.spring).map((q) => new Vector3(q.x + p.x, q.y + p.y, 0).applyMatrix4(m));
      for (let i = 0; i < outline.length; i++) {
        const a = outline[i];
        const b = outline[(i + 1) % outline.length];
        for (const [v, t] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]] as const) {
          positions.push(v.x, v.y, v.z);
          along.push(t);
          colors.push(tint.r, tint.g, tint.b);
          seeds.push(win.seed % 97);
          which.push(slot);
        }
      }
    }
  });
  if (positions.length === 0) return null;
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("aAlong", new Float32BufferAttribute(along, 1));
  g.setAttribute("aColor", new Float32BufferAttribute(colors, 3));
  g.setAttribute("aSeed", new Float32BufferAttribute(seeds, 1));
  g.setAttribute("aWin", new Float32BufferAttribute(which, 1));
  return { geometry: g, indexOfWindow };
}

const SHAFT_VERTEX = /* glsl */ `
  attribute float aAlong;
  attribute vec3 aColor;
  attribute float aSeed;
  attribute float aWin;
  uniform vec3 uLight;
  uniform float uFloorY;
  uniform float uVis[${MAX_WINDOWS}];
  varying float vAlong;
  varying vec3 vColor;
  varying vec3 vWorld;
  varying float vSeed;
  varying float vVis;
  void main() {
    vAlong = aAlong;
    vColor = aColor;
    vSeed = aSeed;
    vVis = uVis[int(aWin + 0.5)];
    // the glass's outline carried down the light to the floor (a shaft that points up, or at the sun's back, has no visibility and no length)
    float len = vVis > 0.001 ? (uFloorY - position.y) / min(uLight.y, -0.05) : 0.0;
    vec3 p = position + uLight * len * aAlong;
    vec4 w = modelMatrix * vec4(p, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const SHAFT_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uTint;
  varying float vAlong;
  varying vec3 vColor;
  varying vec3 vWorld;
  varying float vSeed;
  varying float vVis;
  void main() {
    // dust and a haze that drift slowly through the beam, thicker toward the glass and gone by the floor
    float drift = sin(dot(vWorld, vec3(1.3, 2.1, 1.7)) + uTime * 0.11 + vSeed) * 0.5 + 0.5;
    float swirl = sin(vWorld.x * 1.9 + uTime * 0.07 + vSeed) * sin(vWorld.z * 1.5 - uTime * 0.05) * 0.5 + 0.5;
    float haze = clamp(0.35 + 0.65 * drift * (0.5 + swirl), 0.15, 1.0);
    // a shaft is a volume, drawn here as its sides: a side that faces the eye is thick with light, and toward the edges, where the sides turn away, it thins to nothing
    vec3 across = cross(dFdx(vWorld), dFdy(vWorld));
    float facing = length(across) > 1e-9 ? abs(dot(normalize(across), normalize(cameraPosition - vWorld))) : 1.0;
    float soft = smoothstep(0.03, 0.75, facing);
    float a = pow(max(1.0 - vAlong, 0.0), 1.4) * uIntensity * vVis * haze * soft * ${SHAFT_STRENGTH.toFixed(3)};
    gl_FragColor = vec4(vColor * uTint * 1.4, a);
  }
`;

/**
 * Motes of dust in the beams. Each belongs to one window: it starts somewhere in that window's glass, and drifts slowly down the shaft along the live light,
 * turning a little as it goes, fading in from the glass and out toward the floor, glinting now and then. They exist only where there is a beam (a window the light
 * is not entering has none), so a sunbeam shows its dust and the dark air beside it does not.
 */
function dustGeometry(windows: readonly GlassWindow[], indexOfWindow: readonly number[], perWindow: number): InstancedBufferGeometry {
  const base = new PlaneGeometry(1, 1);
  const g = new InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute("position", base.getAttribute("position"));
  const origin: number[] = [];
  const axis: number[] = [];
  const half: number[] = [];
  const color: number[] = [];
  const key: number[] = [];
  indexOfWindow.forEach((wi, slot) => {
    const win = windows[wi];
    const tint = paletteTint(win.palette);
    for (let k = 0; k < perWindow; k++) {
      origin.push(win.position[0], win.position[1] - win.height / 2, win.position[2]);
      // the window's own x axis in the hall's frame (a turn of `facing` about y)
      axis.push(Math.cos(win.facing), 0, -Math.sin(win.facing));
      half.push((win.width / 2) * 0.8, win.height / 2);
      color.push(tint.r, tint.g, tint.b);
      key.push(slot, (((win.seed % 89) + 1) * 0.6180339 + k * 0.7548777) % 1);
    }
  });
  g.setAttribute("aOrigin", new InstancedBufferAttribute(new Float32Array(origin), 3));
  g.setAttribute("aAxis", new InstancedBufferAttribute(new Float32Array(axis), 3));
  g.setAttribute("aHalf", new InstancedBufferAttribute(new Float32Array(half), 2));
  g.setAttribute("aColor", new InstancedBufferAttribute(new Float32Array(color), 3));
  g.setAttribute("aKey", new InstancedBufferAttribute(new Float32Array(key), 2));
  g.instanceCount = key.length / 2;
  return g;
}

const DUST_VERTEX = /* glsl */ `
  attribute vec3 aOrigin;
  attribute vec3 aAxis;
  attribute vec2 aHalf;
  attribute vec3 aColor;
  attribute vec2 aKey;
  uniform float uTime;
  uniform vec3 uLight;
  uniform float uFloorY;
  uniform float uIntensity;
  uniform float uVis[${MAX_WINDOWS}];
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float seed = aKey.y;
    float vis = uVis[int(aKey.x + 0.5)];
    // where in the glass it starts (the straight lower part of the lancet, inside its outline), and how far down the beam it has drifted
    vec2 q = vec2(fract(seed * 7.31 + 0.17), fract(seed * 13.17 + 0.61));
    vec3 start = aOrigin + aAxis * (q.x * 2.0 - 1.0) * aHalf.x + vec3(0.0, (q.y * 1.1 - 0.85) * aHalf.y, 0.0);
    float len = vis > 0.001 ? (uFloorY - start.y) / min(uLight.y, -0.05) : 0.0;
    float s = fract(seed * 3.7 + uTime * (0.010 + seed * 0.010));
    vec3 p = start + uLight * len * s;
    p += vec3(sin(uTime * 0.31 + seed * 40.0), sin(uTime * 0.23 + seed * 23.0) * 0.5, cos(uTime * 0.27 + seed * 31.0)) * 0.16;
    float glint = pow(sin(uTime * 0.8 + seed * 90.0) * 0.5 + 0.5, 2.0);
    vAlpha = vis * sin(3.14159 * s) * (0.35 + 0.65 * glint) * min(uIntensity, 2.5);
    vColor = aColor;
    vUv = position.xy;
    vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
    mv.xy += position.xy * (0.05 + seed * 0.05);
    gl_Position = projectionMatrix * mv;
  }
`;
const DUST_FRAGMENT = /* glsl */ `
  uniform vec3 uTint;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(vUv) * 2.0;
    float a = 1.0 - smoothstep(0.0, 1.0, d);
    a *= a * vAlpha;
    gl_FragColor = vec4(vColor * uTint * 2.4 * a, 1.0);
  }
`;

export interface GlassProps {
  windows: readonly GlassWindow[];
  /** "hall": lit by the sun or moon from outside, flares with the lightning, throws light patterns. "gate": glows with the day's windows. */
  kind: "hall" | "gate";
  /** The live look: the sun's direction, colour and strength; the gate's glow follows `windowGlow`. */
  preset: TimePreset;
  tier: TierSpec;
  motion: boolean;
  /** The floor each window's light falls on (a window with no room listed throws its light into the nave). */
  roomOf?: (win: GlassWindow) => LightRoom;
}

const sun = new Vector3();
const tint = new Color();

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A patch's material: the glass picture, carried along the live light onto the floor, and cut off at the walls of the room it falls in. */
function patchMaterial(light: { value: Vector3 }, room: LightRoom): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLight = light;
    shader.uniforms.uFloorY = { value: FLOOR_Y };
    shader.uniforms.uRoom = { value: [room.x0, room.x1, room.z0, room.z1] };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uLight;\nuniform float uFloorY;\nvarying vec3 vFloor;")
      .replace("#include <begin_vertex>", "vec3 transformed = position;\n  transformed += uLight * ((uFloorY - transformed.y) / min(uLight.y, -0.05));\n  transformed.y = uFloorY;\n  vFloor = transformed;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uRoom[4];\nvarying vec3 vFloor;")
      .replace("#include <map_fragment>", "if (vFloor.x < uRoom[0] || vFloor.x > uRoom[1] || vFloor.z < uRoom[2] || vFloor.z > uRoom[3]) discard;\n#include <map_fragment>");
  };
  m.customProgramCacheKey = () => "glass-patch-2";
  return m;
}

export function StainedGlass({ windows, kind, preset, tier, motion, roomOf }: GlassProps) {
  const textures = useMemo<Texture[]>(() => windows.map((w) => makeGlassTexture(w, kind === "hall" ? 130 : 100)), [windows, kind]);
  const panes = useMemo(() => windows.map((w) => ({ geometry: glassGeometry(w), material: new MeshBasicMaterial({ toneMapped: false, side: DoubleSide }) })), [windows]);
  const light = useMemo(() => ({ value: new Vector3(0, -1, 0) }), []);
  const patches = useMemo(
    () =>
      kind === "hall" && tier.post
        ? windows.map((w, index) => ({ w, index })).filter(({ w }) => w.casts).map(({ w, index }) => ({ id: w.id, win: w, geometry: patchGeometry(w), material: patchMaterial(light, roomOf?.(w) ?? NAVE), index }))
        : [],
    [windows, kind, tier.post, light, roomOf],
  );
  const shafts = useMemo(() => (kind === "hall" && tier.post ? shaftGeometry(windows) : null), [windows, kind, tier.post]);
  const shaftMaterial = useMemo(
    () => new ShaderMaterial({ uniforms: { uTime: { value: 0 }, uIntensity: { value: 1 }, uTint: { value: new Color(1, 1, 1) }, uLight: light, uFloorY: { value: FLOOR_Y }, uVis: { value: new Array(MAX_WINDOWS).fill(0) } }, vertexShader: SHAFT_VERTEX, fragmentShader: SHAFT_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }),
    [light],
  );
  // dust in the beams: it shares the shafts' uniforms (the live light, which windows are lit, how bright), so it follows them with nothing more to drive
  const dust = useMemo(() => (shafts ? dustGeometry(windows, shafts.indexOfWindow, tier.particleScale >= 1 ? 14 : 7) : null), [shafts, windows, tier.particleScale]);
  const dustMaterial = useMemo(
    () => new ShaderMaterial({ uniforms: { ...shaftMaterial.uniforms }, vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false }),
    [shaftMaterial],
  );

  useEffect(() => {
    panes.forEach((p, i) => (p.material.map = textures[i]));
    patches.forEach((p) => (p.material.map = textures[p.index]));
    panes.forEach((p) => (p.material.needsUpdate = true));
    patches.forEach((p) => (p.material.needsUpdate = true));
  }, [panes, patches, textures]);
  useEffect(
    () => () => {
      textures.forEach((t) => t.dispose());
      panes.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
      patches.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    },
    [textures, panes, patches],
  );
  useEffect(() => () => shaftMaterial.dispose(), [shaftMaterial]);
  useEffect(() => () => void shafts?.geometry.dispose(), [shafts]);
  useEffect(() => () => dustMaterial.dispose(), [dustMaterial]);
  useEffect(() => () => void dust?.dispose(), [dust]);

  useFrame(({ clock }) => {
    const t = motion ? clock.elapsedTime : 0;
    if (kind === "gate") {
      const level = 0.3 + preset.windowGlow * 0.85;
      panes.forEach((p) => p.material.color.setScalar(level));
      return;
    }
    // the light's way: from the sun (or the moon) through the glass, down into the room
    sun.set(preset.sunPosition[0], preset.sunPosition[1], preset.sunPosition[2]);
    const elevation = sun.y / (sun.length() || 1);
    sun.normalize().negate();
    light.value.copy(sun);
    const flash = 1 + hallAtmosphere.lightning * 2.4;
    // how bright the sky is behind the glass: a noon sky is blinding, a moonlit one a deep glow
    const sky = Math.min(2.4, 0.4 + preset.sunIntensity * 0.5) * flash * (motion ? 1 + 0.03 * Math.sin(t * 0.6) : 1);
    const strength = Math.min(1.6, Math.max(0.3, preset.sunIntensity / 2.2));
    const aboveHorizon = smoothstep(0.03, 0.2, elevation);
    const hz = Math.hypot(sun.x, sun.z) || 1;
    tint.set(preset.sunColor);
    panes.forEach((p, i) => {
      const w = windows[i];
      // a panel with no light of the sun's behind it (a chapel's, over its altar) glows by itself
      p.material.color.setScalar(w.casts ? sky : Math.max(sky, 1.25));
    });
    const vis = (shaftMaterial.uniforms.uVis.value as number[]).fill(0);
    patches.forEach((p) => {
      const w = p.win;
      // the light enters a window only from the side of the wall it is outside of
      const into = (sun.x * Math.sin(w.facing) + sun.z * Math.cos(w.facing)) / hz;
      const v = smoothstep(0.04, 0.4, into) * aboveHorizon;
      p.material.color.copy(tint).multiplyScalar(0.8 * strength * v * (1 + hallAtmosphere.lightning * 3.2));
      p.material.visible = v > 0.002;
    });
    if (shafts) {
      shafts.indexOfWindow.forEach((wi, slot) => {
        const w = windows[wi];
        const into = (sun.x * Math.sin(w.facing) + sun.z * Math.cos(w.facing)) / hz;
        vis[slot] = smoothstep(0.04, 0.4, into) * aboveHorizon;
      });
    }
    shaftMaterial.uniforms.uTime.value = t;
    shaftMaterial.uniforms.uIntensity.value = (1 + hallAtmosphere.lightning * 3) * strength;
    (shaftMaterial.uniforms.uTint.value as Color).copy(tint);
  });

  return (
    <group>
      {panes.map((p, i) => {
        const w = windows[i];
        return <mesh key={w.id} geometry={p.geometry} material={p.material} position={[w.position[0], w.position[1] - w.height / 2, w.position[2]]} rotation={[0, w.facing, 0]} renderOrder={1} layers-mask={3} />;
      })}
      {patches.map((p) => (
        <mesh key={`patch-${p.id}`} geometry={p.geometry} material={p.material} renderOrder={2} frustumCulled={false} />
      ))}
      {shafts && <mesh geometry={shafts.geometry} material={shaftMaterial} renderOrder={3} frustumCulled={false} />}
      {dust && <mesh geometry={dust} material={dustMaterial} renderOrder={4} frustumCulled={false} />}
    </group>
  );
}
