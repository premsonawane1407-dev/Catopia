// The dark energy that surrounds a character: a quad behind the sprite whose shader draws wisps of dark flame, snapped to a coarse pixel grid and posterised to
// four tones (clear, a bright rim, a mid glow, a dark core), rising and curling away from the figure, with a few drifting sparks. It is strongest when the
// character gathers power and fades back to a slow smoulder at rest. Entirely on the GPU, so it costs nothing on the CPU.
import { Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from "three";

const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const fragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uPower;
uniform float uPixels;
uniform vec2 uCenter;
uniform vec2 uRadius;
uniform vec3 uCore;
uniform vec3 uMid;
uniform vec3 uEdge;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
void main() {
  vec2 uv = floor(vUv * uPixels) / uPixels;
  vec2 d = (uv - uCenter) / uRadius;
  float r = length(d);
  // wisps rise: the noise slides upward with time, faster as power builds, and is carried outward by the flame's own curl
  float t = uTime * (0.5 + 0.6 * uPower);
  vec2 q = vec2(uv.x * 6.5, uv.y * 5.5 - t);
  q.x += (fbm(q * 0.8 + vec2(0.0, t * 0.5)) - 0.5) * 1.6;
  float n = fbm(q);
  // more of it toward the top and the sides, and stronger with power
  float lift = 0.12 * d.y;
  float shape = (1.12 + 0.22 * uPower - r) * 1.25 + (n - 0.52) * 1.1 + lift;
  // posterised: nothing, a thin bright rim, a wide dark glow, a near-black core
  float s = shape * 3.2;
  float level = s < 0.4 ? 0.0 : (s < 0.72 ? 1.0 : (s < 1.7 ? 2.0 : 3.0));
  vec3 col = level < 1.5 ? uEdge : (level < 2.5 ? uMid : uCore);
  float alpha = level < 0.5 ? 0.0 : (level < 1.5 ? 0.95 : (level < 2.5 ? 0.62 : 0.8));
  // sparks: single bright pixels that drift up
  vec2 cell = floor(uv * uPixels * 0.5 + vec2(0.0, uTime * 6.0));
  float spark = step(0.992 - 0.01 * uPower, hash(cell)) * step(r, 1.25) * step(0.45, r);
  col = mix(col, uEdge * 1.4, spark);
  alpha = max(alpha, spark);
  // nothing right at the figure's centre (it stands in front), and a clean cut at the quad's edge
  alpha *= smoothstep(0.0, 0.18, r);
  alpha *= step(0.02, vUv.x) * step(vUv.x, 0.98) * step(0.02, vUv.y) * step(vUv.y, 0.98);
  if (alpha < 0.05) discard;
  gl_FragColor = vec4(col, alpha);
}`;

export interface AuraStyle {
  core: number;
  mid: number;
  edge: number;
}

export class Aura {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private power = 0.5;
  private target = 0.5;

  /** `pixels` is how many aura pixels span the quad: about four of the painting's own pixels each, so the energy reads as part of the same picture. */
  constructor(width: number, height: number, style: AuraStyle, pixels = Math.round(width / 0.0224)) {
    this.material = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      // in the transparent pass, after the floor, so it blends over it; the depth test still hides it behind the character
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uPower: { value: 0.5 },
        uPixels: { value: pixels },
        uCenter: { value: { x: 0.5, y: 0.5 } },
        uRadius: { value: { x: 0.27, y: 0.34 } },
        uCore: { value: new Color(style.core) },
        uMid: { value: new Color(style.mid) },
        uEdge: { value: new Color(style.edge) },
      },
    });
    this.mesh = new Mesh(new PlaneGeometry(width, height), this.material);
    this.mesh.frustumCulled = false;
  }

  /** How strong it burns, 0 (a faint smoulder) to 1.5 (a roar). It eases toward the value rather than jumping. */
  setPower(p: number): void {
    this.target = p;
  }

  update(dt: number, time: number): void {
    this.power += (this.target - this.power) * Math.min(1, dt * 6);
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uPower.value = this.power;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
