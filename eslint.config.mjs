import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // dev-resources/ holds cloned reference repositories (git-ignored, read-only): never lint someone else's source.
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "dev-resources/**"]),
]);

export default eslintConfig;
