import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests cover pure logic only (no browser, no WebGL). Browser behaviour is checked by running the app.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["features/**/*.test.ts", "lib/**/*.test.ts"],
    // A few tests build whole maps (a ground of millions of squares) or draw every pose of the cat. Alone they take 1 to 4 seconds; with sixty
    // files running side by side they pass 5, and the default timeout turned that into a failure that was only about the machine being busy.
    testTimeout: 30_000,
  },
});
