import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts", "examples/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text", "html"]
    }
  },
  resolve: {
    alias: {
      "@dosui/core": new URL("./packages/core/src/index.ts", import.meta.url).pathname,
      "@dosui/widgets": new URL("./packages/widgets/src/index.ts", import.meta.url).pathname,
      "@dosui/web": new URL("./packages/web/src/index.ts", import.meta.url).pathname,
      "@dosui/tui": new URL("./packages/tui/src/index.ts", import.meta.url).pathname,
      "@dosui/cli": new URL("./packages/cli/src/index.ts", import.meta.url).pathname
    }
  }
});

