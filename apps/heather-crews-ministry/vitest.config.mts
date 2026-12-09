import { defineConfig } from "vitest/config";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: ["catalogue/**/*.test.ts", "components/**/*.test.tsx"],
    setupFiles: ["./test/setup.ts"],
  },
});
