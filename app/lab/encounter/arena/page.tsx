import { notFound } from "next/navigation";
import ArenaLabLoader from "./loader";

// The combat arena (dev only): the Forgotten Knight on a flat floor with training dummies, driven by the real combat simulation and the keyboard, so every move
// can be played and watched. Nothing in the real app imports this folder, and it renders a 404 in production builds.
export const metadata = { title: "Combat arena (dev only)", robots: { index: false, follow: false } };

export default function ArenaLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ArenaLabLoader />;
}
