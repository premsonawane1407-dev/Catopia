import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // dev-resources/ holds cloned reference repositories (git-ignored, read-only): never lint someone else's source.
  // references/ holds design reference material (images and saved web pages with their scripts): not Catopia's code either.
  // scripts/art/ is developer-only art tooling (CommonJS, run by hand with node to cut the concept paintings into sprite parts): it is not shipped.
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "dev-resources/**", "references/**", "scripts/art/**"]),
]);

export default eslintConfig;
