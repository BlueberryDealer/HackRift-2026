import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname),
      "server-only": path.resolve(__dirname, "test/server-only.ts"),
    },
  },
  test: {
    // e2e/ holds the Playwright tests (npm run e2e), which Vitest must not pick up.
    exclude: ["node_modules/**", "e2e/**", ".next/**"],
  },
});
