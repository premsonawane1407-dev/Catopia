// The parts of the scene that answer to what the player does: things to pick up (each glints until taken) and the fishing line with
// its float. They read the shell's effects (`fx`) every frame instead of waiting for React.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry } from "three";
import { createSurfaceMaterial, type SurfaceTextures } from "../render/surface-material";
import { waterUniforms } from "../render/water-material";
import { SPARKLE_HEIGHT, buildCollectible } from "./collectible-geometry";
import type { CollectibleSpec } from "./map/map-schema";
import type { WorldFx } from "./world-fx";

function Collectible({ spec, textures }: { spec: CollectibleSpec; textures: SurfaceTextures }) {
  const geometry = useMemo(() => buildCollectible(spec), [spec]);
  const woodMaterial = useMemo(() => createSurfaceMaterial({ profile: "wood", textures, vertexColors: true }), [textures]);
  const plainMaterial = useMemo(() => createSurfaceMaterial({ profile: "none", textures, vertexColors: true }), [textures]);
  const spark = useRef<Mesh>(null);
  const sparkGeometry = useMemo(() => new OctahedronGeometry(0.07, 0), []);
  const sparkMaterial = useMemo(() => new MeshBasicMaterial({ color: "#fff6c8", transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false, toneMapped: false }), []);
  useEffect(() => () => [geometry.wood, geometry.plain, sparkGeometry, woodMaterial, plainMaterial, sparkMaterial].forEach((x) => x.dispose()), [geometry, sparkGeometry, woodMaterial, plainMaterial, sparkMaterial]);
  const phase = (spec.seed * 1.3) % 6.28;
  useFrame(() => {
    const m = spark.current;
    if (!m) return;
    const t = waterUniforms.uWaterTime.value;
    m.position.y = SPARKLE_HEIGHT[spec.kind] + Math.sin(t * 1.6 + phase) * 0.04;
    m.rotation.y = t * 1.4 + phase;
    m.scale.setScalar(0.8 + 0.35 * Math.max(0, Math.sin(t * 2.4 + phase)));
  });
  return (
    <group position={spec.position}>
      <mesh geometry={geometry.wood} material={woodMaterial} castShadow />
      <mesh geometry={geometry.plain} material={plainMaterial} castShadow />
      <mesh ref={spark} geometry={sparkGeometry} material={sparkMaterial} position-y={SPARKLE_HEIGHT[spec.kind]} />
    </group>
  );
}

/** The things lying about that have not been taken yet. */
export function Collectibles({ collectibles, collected, textures }: { collectibles: readonly CollectibleSpec[]; collected: readonly string[]; textures: SurfaceTextures }) {
  return (
    <group>
      {collectibles
        .filter((c) => !collected.includes(c.id))
        .map((c) => (
          <Collectible key={c.id} spec={c} textures={textures} />
        ))}
    </group>
  );
}

const LINE_POINTS = 14;

/** The fishing line: from the rod's tip in a sag to a red and white float; the float bobs while waiting and is pulled under when a fish bites. */
export function FishingGear({ fx }: { fx: WorldFx }) {
  const group = useRef<Group>(null);
  const bobber = useRef<Group>(null);
  const ripple = useRef<Mesh>(null);
  const line = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(new Float32Array(LINE_POINTS * 3), 3));
    return new Line(g, new LineBasicMaterial({ color: "#f4efe0", transparent: true, opacity: 0.85 }));
  }, []);
  const float = useMemo(() => new SphereGeometry(0.07, 10, 8), []);
  const floatTop = useMemo(() => new MeshBasicMaterial({ color: "#e0654a" }), []);
  const ring = useMemo(() => new TorusGeometry(0.22, 0.012, 4, 24), []);
  const ringMaterial = useMemo(() => new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6, depthWrite: false }), []);
  useEffect(() => () => [line.geometry, line.material as LineBasicMaterial, float, floatTop, ring, ringMaterial].forEach((x) => x.dispose()), [line, float, floatTop, ring, ringMaterial]);
  useFrame(() => {
    const f = fx.fishing;
    const g = group.current;
    if (!g) return;
    g.visible = f.active && f.phase !== "idle";
    if (!g.visible) return;
    const t = waterUniforms.uWaterTime.value;
    const biting = f.phase === "bite";
    // The float: still but for a slow bob, and pulled down and jerking when a fish bites.
    const dip = biting ? -0.1 + Math.sin(t * 24) * 0.03 : Math.sin(t * 1.7) * 0.015;
    const fy = 0.03 + dip;
    if (bobber.current) bobber.current.position.set(f.to[0], fy, f.to[1]);
    if (ripple.current) {
      ripple.current.position.set(f.to[0], 0.015, f.to[1]);
      const pulse = biting ? (t * 3) % 1 : (t * 0.6) % 1;
      ripple.current.scale.setScalar(0.5 + pulse * (biting ? 2.4 : 1.4));
      (ripple.current.material as MeshBasicMaterial).opacity = (1 - pulse) * (biting ? 0.7 : 0.3);
    }
    // The line: a gentle curve from the rod's tip (a little above and in front of the cat) down to the float.
    const pos = line.geometry.getAttribute("position");
    const sx = f.from[0] + (f.to[0] - f.from[0]) * 0.06;
    const sy = f.from[1] + 0.62;
    const sz = f.from[2] + (f.to[1] - f.from[2]) * 0.06;
    for (let i = 0; i < LINE_POINTS; i++) {
      const u = i / (LINE_POINTS - 1);
      const sag = biting ? 0.08 : 0.2;
      pos.setXYZ(i, sx + (f.to[0] - sx) * u, sy + (fy - sy) * u - Math.sin(u * Math.PI) * sag, sz + (f.to[1] - sz) * u);
    }
    pos.needsUpdate = true;
    line.geometry.computeBoundingSphere();
  });
  return (
    <group ref={group} visible={false}>
      <primitive object={line} />
      <group ref={bobber}>
        <mesh geometry={float} material={floatTop} />
        <mesh geometry={float} position-y={-0.05} scale={[0.8, 0.5, 0.8]}>
          <meshBasicMaterial color="#f8f4ea" />
        </mesh>
      </group>
      <mesh ref={ripple} geometry={ring} material={ringMaterial} rotation-x={Math.PI / 2} />
    </group>
  );
}
