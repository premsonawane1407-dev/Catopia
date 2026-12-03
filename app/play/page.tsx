import type { Metadata, Viewport } from "next";
import PlayLoader from "./play-loader";

export const metadata: Metadata = {
  title: "Play Catopia · Pawsfield (prototype)",
  description: "A cozy, explorable world in Catopia: a village, a beach, a castle and a lighthouse to walk between. A prototype with a placeholder world and cat, not the real campus yet.",
};

// "cover" lets the game use the whole screen on phones with a notch; its buttons stay inside the safe area.
export const viewport: Viewport = {
  themeColor: "#1b2138",
  viewportFit: "cover",
};

export default function PlayPage() {
  return <PlayLoader />;
}
