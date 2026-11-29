/* eslint-disable react-hooks/immutability -- three.js objects (the rings of foam) are mutated by design every frame */

// The wake of a boat being rowed: soft rings of foam laid on the water behind the stern, one every so often, that spread and fade.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Mesh, MeshBasicMaterial, TorusGeometry } from "three";
import { waterUniforms } from "../render/water-material";
import type { WorldFx } from "./world-fx";

const RINGS = 10;
/** How long a ring of foam lasts, in seconds. */
export const WAKE_SECONDS = 1.6;

export function BoatWake({ fx }: { fx: WorldFx }) {
  const meshes = useRef<(Mesh | null)[]>([]);
  const ring = useMemo(() => new TorusGeometry(0.5, 0.025, 4, 24), []);
  const materials = useMemo(() => Array.from({ length: RINGS }, () => new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false })), []);
  // Each ring remembers when it was dropped (0: not in use).
  const born = useRef<number[]>(Array.from({ length: RINGS }, () => 0));
  const next = useRef(0);
  const last = useRef(0);
  useEffect(() => () => [ring, ...materials].forEach((x) => x.dispose()), [ring, materials]);
  useFrame(() => {
    const t = waterUniforms.uWaterTime.value;
    const ride = fx.ride;
    // Drop a ring behind the stern while the boat is moving.
    if (ride && ride.speed > 0.4 && t - last.current > 0.32) {
      last.current = t;
      const i = next.current;
      next.current = (i + 1) % RINGS;
      born.current[i] = t;
      const m = meshes.current[i];
      if (m) m.position.set(ride.x - Math.cos(ride.heading) * 0.8, 0.02, ride.z + Math.sin(ride.heading) * 0.8);
    }
    for (let i = 0; i < RINGS; i++) {
      const m = meshes.current[i];
      if (!m) continue;
      const age = born.current[i] > 0 ? t - born.current[i] : 99;
      m.visible = age < WAKE_SECONDS;
      if (m.visible) {
        const u = age / WAKE_SECONDS;
        m.scale.setScalar(0.4 + u * 2.2);
        materials[i].opacity = 0.55 * (1 - u) ** 1.5;
      }
    }
  });
  return (
    <group>
      {materials.map((material, i) => (
        <mesh key={i} ref={(el) => void (meshes.current[i] = el)} geometry={ring} material={material} rotation-x={Math.PI / 2} visible={false} />
      ))}
    </group>
  );
}
