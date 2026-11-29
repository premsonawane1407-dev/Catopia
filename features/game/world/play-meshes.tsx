// The part of the scene that answers to what the player picks up: things lying about, each glinting until it is taken.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, Mesh, MeshBasicMaterial, OctahedronGeometry } from "three";
import { createSurfaceMaterial, type SurfaceTextures } from "../render/surface-material";
import { waterUniforms } from "../render/water-material";
import { SPARKLE_HEIGHT, buildCollectible } from "./collectible-geometry";
import type { CollectibleSpec } from "./map/map-schema";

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
