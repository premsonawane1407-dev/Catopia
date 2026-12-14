"use client";

import dynamic from "next/dynamic";

// The 3D scene is browser-only, so it is loaded on the client without server rendering.
const Act1Lab = dynamic(() => import("@/features/game/encounter/scene/act1/act1-lab"), {
  ssr: false,
  loading: () => <p style={{ color: "#fff", padding: 24 }}>Loading Act I...</p>,
});

export default function Act1LabLoader() {
  return <Act1Lab />;
}
