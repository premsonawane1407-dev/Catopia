// The void the fight happens in: a night sky of stars, a milky-way band and nebulae, constellations drawn in thin gold and pale blue lines, shooting stars, and a
// boundless sheet of dark water that reflects all of it through ripples (the fighters' footsteps, dashes and blows throw rings across it). The sky is a shader on a
// sphere that follows the camera; the stars are real points (crisp, twinkling), so they stay single pixels at any size; the water computes its reflection analytically
// from the same sky function, so the two always agree. Colours are quantised to a few levels so the whole thing keeps the pixel-art look. `voidMix` fades it all in
// and out.
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LineBasicMaterial, LineSegments, Mesh, PerspectiveCamera, PlaneGeometry, Points, ShaderMaterial, SphereGeometry, Vector3, Vector4 } from "three";

const NOISE = /* glsl */ `
float vh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(vh(i), vh(i + vec3(1,0,0)), f.x), mix(vh(i + vec3(0,1,0)), vh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(vh(i + vec3(0,0,1)), vh(i + vec3(1,0,1)), f.x), mix(vh(i + vec3(0,1,1)), vh(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vn(p); p = p * 2.02 + 3.1; a *= 0.5; } return v; }
`;

/** The sky's colour in a direction: a deep gradient, the milky-way band, two nebulae and a couple of faint galaxies (the stars themselves are points). */
const SKY = /* glsl */ `
vec3 skyColor(vec3 dir) {
  float h = clamp(dir.y, 0.0, 1.0);
  vec3 col = mix(vec3(0.045, 0.085, 0.19), vec3(0.008, 0.012, 0.05), pow(h, 0.42));
  vec3 n = normalize(vec3(0.3, 0.8, 0.45));
  float band = exp(-pow(dot(dir, n) * 4.2, 2.0));
  float cloud = fbm3(dir * 4.5);
  col += band * (0.1 + 0.42 * cloud) * vec3(0.5, 0.48, 0.95);
  float neb = fbm3(dir * 2.3 + 7.0);
  col += smoothstep(0.56, 0.92, neb) * vec3(0.4, 0.07, 0.36) * 0.6 * smoothstep(-0.05, 0.5, dir.y);
  float neb2 = fbm3(dir * 3.2 + 21.0);
  col += smoothstep(0.6, 0.94, neb2) * vec3(0.04, 0.28, 0.55) * 0.55;
  // faint galaxies: smudges along a few fixed directions
  vec3 g1 = normalize(vec3(-0.55, 0.45, 0.7));
  vec3 g2 = normalize(vec3(0.6, 0.35, 0.72));
  col += exp(-pow(acos(clamp(dot(dir, g1), -1.0, 1.0)) * 16.0, 2.0)) * vec3(0.5, 0.45, 0.8) * 0.5;
  col += exp(-pow(acos(clamp(dot(dir, g2), -1.0, 1.0)) * 22.0, 2.0)) * vec3(0.8, 0.5, 0.6) * 0.4;
  return col;
}
`;

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const skyFragment = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uMix;
${NOISE}
${SKY}
void main() {
  vec3 s = sqrt(max(skyColor(normalize(vDir)), 0.0));
  vec3 col = pow(floor(s * 12.0 + 0.5) / 12.0, vec3(2.0));
  gl_FragColor = vec4(col, uMix);
}`;

const waterVertex = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const waterFragment = /* glsl */ `
precision highp float;
varying vec3 vWorld;
uniform vec3 uCam;
uniform float uTime;
uniform float uMix;
uniform vec4 uRip[8];
${NOISE}
${SKY}
void main() {
  vec2 p = vWorld.xz;
  vec2 g = vec2(cos(p.x * 0.8 + uTime * 0.6), cos(p.y * 0.7 - uTime * 0.5)) * 0.016;
  g += vec2(cos(p.x * 2.3 + p.y * 1.7 + uTime), cos(p.x * 1.9 - p.y * 2.6 - uTime * 0.8)) * 0.011;
  for (int i = 0; i < 8; i++) {
    float age = uTime - uRip[i].z;
    if (age > 0.0 && age < 2.6) {
      vec2 d = p - uRip[i].xy;
      float r = length(d);
      float w = r - age * 2.3;
      float a = exp(-w * w * 5.0) * (1.0 - age / 2.6) * uRip[i].w;
      g += normalize(d + vec2(1e-4)) * a * 0.55 * sin(w * 9.0);
    }
  }
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 v = normalize(uCam - vWorld);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.85 + 0.12;
  vec3 col = mix(vec3(0.008, 0.035, 0.065), skyColor(r), fres);
  // glints: the stars, seen in the ripples
  vec3 q = floor(r * 90.0);
  float sp = step(0.987, vh(q)) * smoothstep(0.55, 0.0, length(fract(r * 90.0) - 0.5)) * (0.5 + 0.5 * sin(uTime * 3.0 + vh(q + 4.0) * 40.0));
  col += sp * vec3(0.9, 0.95, 1.0) * fres * 1.4;
  float dist = length(uCam - vWorld);
  vec3 horizon = skyColor(vec3(0.0, 0.0, 1.0));
  col = mix(col, horizon, smoothstep(45.0, 110.0, dist));
  vec3 qs = sqrt(max(col, 0.0));
  col = pow(floor(qs * 11.0 + 0.5) / 11.0, vec3(2.0));
  gl_FragColor = vec4(col, uMix);
}`;

const starVertex = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;
varying vec3 vColor;
uniform float uTime;
void main() {
  float tw = 0.65 + 0.35 * sin(uTime * (1.4 + aSize * 0.5) + aPhase);
  vColor = aColor * tw;
  gl_PointSize = aSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const starFragment = /* glsl */ `
precision highp float;
varying vec3 vColor;
uniform float uMix;
void main() {
  gl_FragColor = vec4(vColor * uMix, 1.0);
}`;

/** A direction on the sky from an azimuth and an elevation in degrees. */
const dirOf = (az: number, el: number, r: number): Vector3 => {
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  return new Vector3(Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(a) * Math.cos(e) * r);
};

/** Invented constellations (stars as azimuth and elevation, then the pairs of stars joined). */
const CONSTELLATIONS: { name: string; stars: [number, number][]; lines: [number, number][] }[] = [
  { name: "The Crown", stars: [[-30, 44], [-22, 52], [-14, 46], [-6, 54], [2, 46], [-30, 44]], lines: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { name: "The Sleeping Cat", stars: [[40, 30], [46, 36], [52, 31], [58, 36], [64, 30], [70, 24], [60, 22]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [2, 6]] },
  { name: "The Blade", stars: [[100, 20], [100, 32], [100, 44], [100, 56], [94, 40], [106, 40]], lines: [[0, 1], [1, 2], [2, 3], [4, 5]] },
  { name: "The Throne", stars: [[-80, 22], [-80, 34], [-72, 34], [-72, 22], [-76, 44]], lines: [[0, 1], [1, 2], [2, 3], [1, 4], [2, 4]] },
  { name: "The Lantern", stars: [[160, 40], [166, 48], [154, 48], [160, 30], [160, 56]], lines: [[0, 1], [0, 2], [0, 3], [1, 4], [2, 4]] },
  { name: "The Moth", stars: [[-130, 34], [-122, 42], [-114, 34], [-122, 28], [-136, 44], [-108, 44]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [2, 5]] },
];

export interface VoidSet {
  group: Group;
  /** `mix` is the live void mix; the sky follows the camera. */
  update(mix: number, time: number, dt: number, camera: PerspectiveCamera): void;
  /** A ring across the water (a step, a dash, a blow). */
  ripple(x: number, z: number, strength: number, time: number): void;
  dispose(): void;
}

export function createVoid(): VoidSet {
  const group = new Group();
  const R = 90;

  // ---- sky
  const skyMaterial = new ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, uniforms: { uMix: { value: 0 } }, side: BackSide, transparent: true, depthWrite: false, toneMapped: false });
  const sky = new Mesh(new SphereGeometry(R, 48, 32), skyMaterial);
  sky.renderOrder = -20;
  sky.frustumCulled = false;
  group.add(sky);

  // ---- stars: points with a size and a colour and a twinkle phase of their own
  const N = 2200;
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const phase = new Float32Array(N);
  const col = new Float32Array(N * 3);
  let seed = 11;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < N; i++) {
    // uniform over the upper sky, more thinly spread below the horizon is not needed (the water hides it)
    const u = rnd();
    const v = rnd();
    const el = Math.asin(u * 0.98 + 0.02);
    const az = v * Math.PI * 2;
    pos.set([Math.sin(az) * Math.cos(el) * (R - 2), Math.sin(el) * (R - 2), Math.cos(az) * Math.cos(el) * (R - 2)], i * 3);
    const mag = rnd();
    size[i] = mag > 0.985 ? 4 : mag > 0.93 ? 3 : mag > 0.7 ? 2 : 1;
    phase[i] = rnd() * 60;
    const warm = rnd();
    col.set(warm > 0.8 ? [1, 0.86, 0.7] : warm > 0.55 ? [0.8, 0.9, 1] : [0.95, 0.97, 1], i * 3);
  }
  const starGeometry = new BufferGeometry();
  starGeometry.setAttribute("position", new BufferAttribute(pos, 3));
  starGeometry.setAttribute("aSize", new BufferAttribute(size, 1));
  starGeometry.setAttribute("aPhase", new BufferAttribute(phase, 1));
  starGeometry.setAttribute("aColor", new BufferAttribute(col, 3));
  const starMaterial = new ShaderMaterial({ vertexShader: starVertex, fragmentShader: starFragment, uniforms: { uTime: { value: 0 }, uMix: { value: 0 } }, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
  const stars = new Points(starGeometry, starMaterial);
  stars.frustumCulled = false;
  stars.renderOrder = -19;
  group.add(stars);

  // ---- constellations
  const linePositions: number[] = [];
  const dotPositions: number[] = [];
  for (const c of CONSTELLATIONS) {
    const pts = c.stars.map(([az, el]) => dirOf(az, el, R - 3));
    for (const [a, b] of c.lines) linePositions.push(pts[a].x, pts[a].y, pts[a].z, pts[b].x, pts[b].y, pts[b].z);
    for (const p of pts) dotPositions.push(p.x, p.y, p.z);
  }
  const lineGeometry = new BufferGeometry();
  lineGeometry.setAttribute("position", new BufferAttribute(new Float32Array(linePositions), 3));
  const lineMaterial = new LineBasicMaterial({ color: new Color(0xd8c08a), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
  const lines = new LineSegments(lineGeometry, lineMaterial);
  lines.frustumCulled = false;
  lines.renderOrder = -18;
  group.add(lines);
  const dotGeometry = new BufferGeometry();
  dotGeometry.setAttribute("position", new BufferAttribute(new Float32Array(dotPositions), 3));
  const dotMaterial = new ShaderMaterial({
    vertexShader: "void main(){ gl_PointSize = 5.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "precision highp float; uniform float uMix; void main(){ gl_FragColor = vec4(vec3(1.0, 0.92, 0.7) * uMix, 1.0); }",
    uniforms: { uMix: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
  });
  const dots = new Points(dotGeometry, dotMaterial);
  dots.frustumCulled = false;
  dots.renderOrder = -17;
  group.add(dots);

  // ---- shooting stars: thin streaks that cross the sky now and then
  const streaks = Array.from({ length: 3 }, (_, i) => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(6), 3));
    const m = new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    const l = new LineSegments(g, m);
    l.frustumCulled = false;
    l.renderOrder = -16;
    group.add(l);
    return { l, g, m, born: -10 - i, from: new Vector3(), to: new Vector3() };
  });

  // ---- water
  const ripples = Array.from({ length: 8 }, () => new Vector4(0, 0, -100, 0));
  let nextRipple = 0;
  const waterMaterial = new ShaderMaterial({
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
    uniforms: { uCam: { value: new Vector3() }, uTime: { value: 0 }, uMix: { value: 0 }, uRip: { value: ripples } },
    transparent: true,
    side: DoubleSide,
    depthWrite: true,
    toneMapped: false,
  });
  const water = new Mesh(new PlaneGeometry(400, 400, 1, 1), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.03;
  water.frustumCulled = false;
  // drawn right after the sky and stars and before everything else that blends (it is centred on the camera, so left to the sort it would be drawn last and cover the auras)
  water.renderOrder = -10;
  group.add(water);

  let nextStreak = 3;
  return {
    group,
    update(mix, time, dt, camera) {
      group.visible = mix > 0.002;
      if (!group.visible) return;
      sky.position.copy(camera.position);
      stars.position.copy(camera.position);
      lines.position.copy(camera.position);
      dots.position.copy(camera.position);
      for (const s of streaks) s.l.position.copy(camera.position);
      skyMaterial.uniforms.uMix.value = mix;
      starMaterial.uniforms.uTime.value = time;
      starMaterial.uniforms.uMix.value = mix;
      dotMaterial.uniforms.uMix.value = mix * 0.9;
      lineMaterial.opacity = mix * 0.55;
      waterMaterial.uniforms.uTime.value = time;
      waterMaterial.uniforms.uMix.value = mix;
      (waterMaterial.uniforms.uCam.value as Vector3).copy(camera.position);
      // the water follows the camera too, so it never ends
      water.position.x = camera.position.x;
      water.position.z = camera.position.z;
      // a shooting star every few seconds
      if (time > nextStreak) {
        const s = streaks.find((q) => time - q.born > 1.2);
        if (s) {
          s.born = time;
          const az = rnd() * 360;
          const el = 30 + rnd() * 40;
          s.from.copy(dirOf(az, el, R - 4));
          s.to.copy(dirOf(az + 14 + rnd() * 10, el - 8 - rnd() * 8, R - 4));
        }
        nextStreak = time + 2.5 + rnd() * 5;
      }
      for (const s of streaks) {
        const age = time - s.born;
        const a = s.g.getAttribute("position") as BufferAttribute;
        if (age < 0 || age > 0.9) {
          s.m.opacity = 0;
          continue;
        }
        const head = Math.min(1, age / 0.5);
        const tail = Math.max(0, (age - 0.3) / 0.6);
        a.setXYZ(0, s.from.x + (s.to.x - s.from.x) * tail, s.from.y + (s.to.y - s.from.y) * tail, s.from.z + (s.to.z - s.from.z) * tail);
        a.setXYZ(1, s.from.x + (s.to.x - s.from.x) * head, s.from.y + (s.to.y - s.from.y) * head, s.from.z + (s.to.z - s.from.z) * head);
        a.needsUpdate = true;
        s.m.opacity = mix * (1 - age / 0.9);
      }
      void dt;
    },
    ripple(x, z, strength, time) {
      ripples[nextRipple].set(x, z, time, strength);
      nextRipple = (nextRipple + 1) % ripples.length;
    },
    dispose() {
      sky.geometry.dispose();
      skyMaterial.dispose();
      starGeometry.dispose();
      starMaterial.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
      dotGeometry.dispose();
      dotMaterial.dispose();
      for (const s of streaks) {
        s.g.dispose();
        s.m.dispose();
      }
      water.geometry.dispose();
      waterMaterial.dispose();
    },
  };
}
