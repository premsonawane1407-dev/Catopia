/* eslint-disable react-hooks/immutability -- three.js objects (the line, the float, the catch) are mutated by design every frame */

// The fishing line, float and catch. A cast flies out in an arc and lands with a ring on the water; the float bobs while waiting and is
// pulled under, with rings, on a bite; a catch leaps out of the water, swings in an arc to the cat and hangs above its head a moment (a
// moonfish shines) before it is put in the pack. Everything reads the shell's effects (`fx`) every frame instead of waiting for React.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, SphereGeometry, TorusGeometry } from "three";
import { waterUniforms } from "../render/water-material";
import { CAST_FLIGHT_SECONDS, REEL_SECONDS, type WorldFx } from "./world-fx";

const LINE_POINTS = 14;

/** What a catch looks like in the air: its colour, how big, and whether it glows. */
export const CATCH_LOOK: Record<string, { color: string; size: number; glow?: boolean; boot?: boolean }> = {
  sardine: { color: "#b8c8d4", size: 0.9 },
  mackerel: { color: "#4a78a8", size: 1.1 },
  "sea-bass": { color: "#8aa08c", size: 1.4 },
  moonfish: { color: "#e8f4ff", size: 1.2, glow: true },
  "rock-goby": { color: "#a8845a", size: 0.8 },
  "old-boot": { color: "#6a4a2e", size: 1, boot: true },
};

const smooth01 = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Where the catch is, `age` seconds after it was hooked: leaping from the float, swinging to above the cat, hanging there. */
export function reelPath(age: number, float: { x: number; z: number }, cat: { x: number; y: number; z: number }): { x: number; y: number; z: number; taut: boolean } {
  const leap = smooth01(age / 0.55);
  const swing = smooth01((age - 0.45) / 0.75);
  const hy = cat.y + 1.15;
  return {
    x: float.x + (cat.x - float.x) * swing,
    z: float.z + (cat.z - float.z) * swing,
    y: 0.05 + leap * 0.7 * (1 - swing) + (hy - 0.05) * swing + Math.sin(swing * Math.PI) * 0.7,
    taut: age < 1.3,
  };
}

export function FishingGear({ fx }: { fx: WorldFx }) {
  const group = useRef<Group>(null);
  const bobber = useRef<Group>(null);
  const ripple = useRef<Mesh>(null);
  const splash = useRef<Mesh>(null);
  const fishGroup = useRef<Group>(null);
  const fishMesh = useRef<Mesh>(null);
  const bootGroup = useRef<Group>(null);
  const line = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(new Float32Array(LINE_POINTS * 3), 3));
    return new Line(g, new LineBasicMaterial({ color: "#f4efe0", transparent: true, opacity: 0.85 }));
  }, []);
  const float = useMemo(() => new SphereGeometry(0.07, 10, 8), []);
  const floatTop = useMemo(() => new MeshBasicMaterial({ color: "#e0654a" }), []);
  const ring = useMemo(() => new TorusGeometry(0.22, 0.012, 4, 24), []);
  const ringMaterial = useMemo(() => new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6, depthWrite: false }), []);
  const splashMaterial = useMemo(() => new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6, depthWrite: false }), []);
  const fishGeometry = useMemo(() => new SphereGeometry(0.1, 10, 8), []);
  const fishMaterial = useMemo(() => new MeshBasicMaterial({ color: "#b8c8d4", toneMapped: false }), []);
  const bootBox = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const bootMaterial = useMemo(() => new MeshBasicMaterial({ color: "#6a4a2e" }), []);
  useEffect(
    () => () => {
      line.geometry.dispose();
      [line.material as LineBasicMaterial, float, floatTop, ring, ringMaterial, splashMaterial, fishGeometry, fishMaterial, bootBox, bootMaterial].forEach((x) => x.dispose());
    },
    [line, float, floatTop, ring, ringMaterial, splashMaterial, fishGeometry, fishMaterial, bootBox, bootMaterial],
  );

  useFrame(() => {
    const f = fx.fishing;
    const g = group.current;
    if (!g) return;
    const now = performance.now();
    const reelAge = f.reel ? (now - f.reel.at) / 1000 : 99;
    const reeling = f.reel !== null && reelAge < REEL_SECONDS;
    const flightAge = (now - f.castAt) / 1000;
    g.visible = (f.active && f.phase !== "idle") || reeling;
    if (!g.visible) return;
    const t = waterUniforms.uWaterTime.value;
    const biting = f.phase === "bite";
    const sx = f.from[0] + (f.to[0] - f.from[0]) * 0.06;
    const sy = f.from[1] + 0.62;
    const sz = f.from[2] + (f.to[1] - f.from[2]) * 0.06;
    // Where the float is: flying out in an arc after the cast, then on the water (still but for a slow bob, pulled under on a bite).
    const dip = biting ? -0.1 + Math.sin(t * 24) * 0.03 : Math.sin(t * 1.7) * 0.015;
    let bx = f.to[0];
    let by = 0.03 + dip;
    let bz = f.to[1];
    let flying = false;
    if (f.phase === "waiting" && flightAge < CAST_FLIGHT_SECONDS) {
      const u = flightAge / CAST_FLIGHT_SECONDS;
      bx = sx + (f.to[0] - sx) * u;
      bz = sz + (f.to[1] - sz) * u;
      by = sy + (0.03 - sy) * u + Math.sin(u * Math.PI) * 1.3;
      flying = true;
    }
    let taut = false;
    let fish = { x: bx, y: by, z: bz };
    if (reeling) {
      const p = reelPath(reelAge, { x: f.to[0], z: f.to[1] }, { x: f.from[0], y: f.from[1], z: f.from[2] });
      fish = p;
      taut = p.taut;
      bx = p.x;
      by = p.y;
      bz = p.z;
    }
    if (bobber.current) {
      bobber.current.visible = !reeling;
      bobber.current.position.set(bx, by, bz);
    }
    if (ripple.current) {
      ripple.current.visible = !reeling && !flying;
      ripple.current.position.set(f.to[0], 0.015, f.to[1]);
      const pulse = biting ? (t * 3) % 1 : (t * 0.6) % 1;
      ripple.current.scale.setScalar(0.5 + pulse * (biting ? 2.4 : 1.4));
      (ripple.current.material as MeshBasicMaterial).opacity = (1 - pulse) * (biting ? 0.7 : 0.3);
    }
    // A ring spreads where the cast lands and where the catch leaves the water.
    if (splash.current) {
      const since = reeling ? reelAge : flightAge - CAST_FLIGHT_SECONDS;
      const on = (reeling && reelAge < 0.9) || (!reeling && since >= 0 && since < 0.9);
      splash.current.visible = on;
      if (on) {
        splash.current.position.set(f.to[0], 0.02, f.to[1]);
        splash.current.scale.setScalar(0.4 + since * 3.2);
        splashMaterial.opacity = Math.max(0, 0.7 * (1 - since / 0.9));
      }
    }
    if (fishGroup.current) {
      fishGroup.current.visible = reeling;
      if (reeling && f.reel) {
        const look = CATCH_LOOK[f.reel.item] ?? CATCH_LOOK.sardine;
        fishGroup.current.position.set(fish.x, fish.y, fish.z);
        // It flaps in the air, and shrinks as it is put away.
        const away = smooth01((reelAge - 1.45) / 0.45);
        fishGroup.current.scale.setScalar(look.size * (1 - away * 0.9));
        fishGroup.current.rotation.set(0, reelAge * 5, Math.sin(reelAge * 18) * 0.6);
        fishMaterial.color.set(look.color);
        if (look.glow) fishMaterial.color.set("#f4fbff").multiplyScalar(1.4 + Math.sin(reelAge * 10) * 0.3);
        if (fishMesh.current) fishMesh.current.visible = !look.boot;
        if (bootGroup.current) bootGroup.current.visible = Boolean(look.boot);
      }
    }
    // The line: a gentle curve from the rod's tip down to the float (taut while a catch is hauled in, gone once it hangs by the cat).
    const pos = line.geometry.getAttribute("position");
    line.visible = !reeling || taut;
    const sag = reeling ? 0.02 : biting ? 0.08 : flying ? 0.05 : 0.2;
    for (let i = 0; i < LINE_POINTS; i++) {
      const u = i / (LINE_POINTS - 1);
      pos.setXYZ(i, sx + (bx - sx) * u, sy + (by - sy) * u - Math.sin(u * Math.PI) * sag, sz + (bz - sz) * u);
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
      <mesh ref={splash} geometry={ring} material={splashMaterial} rotation-x={Math.PI / 2} visible={false} />
      <group ref={fishGroup} visible={false}>
        <mesh ref={fishMesh} geometry={fishGeometry} material={fishMaterial} scale={[1.7, 0.7, 0.5]} />
        <group ref={bootGroup} visible={false}>
          <mesh geometry={bootBox} material={bootMaterial} scale={[0.1, 0.2, 0.1]} />
          <mesh geometry={bootBox} material={bootMaterial} scale={[0.2, 0.08, 0.1]} position={[0.07, -0.1, 0]} />
        </group>
      </group>
    </group>
  );
}
