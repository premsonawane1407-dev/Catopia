import { notFound } from "next/navigation";
import Act1LabLoader from "./loader";

// Act I: Rebirth, playable from the throne hall to the empty throne (dev only). Keys: A / D (or the arrows) walk the cat down the hall, E (or Enter) uses the throne and moves the
// dialogue on; in the fight J, Space and Shift attack, jump and dash. Nothing in the real app imports this folder, and it renders a 404 in production builds.
export const metadata = { title: "Act I: Rebirth (dev only)", robots: { index: false, follow: false } };

export default function Act1LabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Act1LabLoader />;
}
