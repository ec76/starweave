import { defineConfig } from "vitest/config";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: [
      "catalogue/**/*.test.ts",
      "clips/**/*.test.ts",
      "components/**/*.test.{ts,tsx}",
      "operators/**/*.test.ts",
      "invite/**/*.test.ts",
      "seo/**/*.test.ts",
      "thumbnails/**/*.test.ts",
      "formatting/**/*.test.ts",
    ],
    setupFiles: ["./test/setup.ts"],
  },
});
