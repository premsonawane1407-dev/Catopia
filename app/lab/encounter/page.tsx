import { notFound } from "next/navigation";
import EncounterLabLoader from "./loader";

// A developer's lab for the Act I fighters: view the Forgotten Knight and the Fallen Sovereign, play every clip, scrub it, and look from any side.
// Nothing in the real app imports this folder, and it renders a 404 in production builds.
export const metadata = { title: "Encounter lab (dev only)", robots: { index: false, follow: false } };

export default function EncounterLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <EncounterLabLoader />;
}
