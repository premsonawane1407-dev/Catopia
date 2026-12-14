"use client";

import dynamic from "next/dynamic";

// The 3D scene is browser-only, so it is loaded on the client without server rendering.
const EncounterLab = dynamic(() => import("./encounter-lab"), {
  ssr: false,
  loading: () => <p style={{ color: "#fff", padding: 24 }}>Loading the encounter lab...</p>,
});

export default function EncounterLabLoader() {
  return <EncounterLab />;
}
