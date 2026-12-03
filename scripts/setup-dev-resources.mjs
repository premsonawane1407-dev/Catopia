// Shallow-clones the engineering-reference repositories used for Three.js/R3F/testing/animation-tooling
// research into dev-resources/ (gitignored — read-only reference material, never imported wholesale into
// production code, never committed as part of this repo). Re-run any time to refresh or re-fetch.
import { execSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";

const REPOS = [
  ["https://github.com/pmndrs/react-three-fiber.git", "react-three-fiber"],
  ["https://github.com/pmndrs/drei.git", "drei"],
  ["https://github.com/pmndrs/react-three-rapier.git", "react-three-rapier"],
  ["https://github.com/pmndrs/react-postprocessing.git", "react-postprocessing"],
  ["https://github.com/microsoft/playwright.git", "playwright"],
  ["https://github.com/theatre-js/theatre.git", "theatre"],
  ["https://github.com/pmndrs/racing-game.git", "racing-game"],
];

mkdirSync("dev-resources", { recursive: true });

for (const [url, dir] of REPOS) {
  const target = `dev-resources/${dir}`;
  if (existsSync(target)) {
    console.log(`skip (already present): ${target}`);
    continue;
  }
  console.log(`cloning ${url} -> ${target} (shallow, depth 1)`);
  execSync(`git clone --depth 1 "${url}" "${target}"`, { stdio: "inherit" });
}

console.log("Done. dev-resources/ is gitignored — reference only, never import wholesale into app code.");
