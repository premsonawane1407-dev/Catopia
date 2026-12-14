"use client";

import dynamic from "next/dynamic";

// The 3D scene is browser-only, so it is loaded on the client without server rendering.
const ArenaLab = dynamic(() => import("@/features/game/encounter/scene/arena/arena-lab"), {
  ssr: false,
  loading: () => <p style={{ color: "#fff", padding: 24 }}>Loading the combat arena...</p>,
});

export default function ArenaLabLoader() {
  return <ArenaLab />;
}
