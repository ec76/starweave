import { defineConfig, devices } from "@playwright/test";

// Browser smoke tests for the static exports. Build first
// (`npm run build:web` and `npm run build:heather-crews-ministry`); each
// export is served from its `out/` folder.
const sites = [
  { name: "web", out: "apps/web/out", port: 4173 },
  {
    name: "pastoral-pointers",
    out: "apps/heather-crews-ministry/out",
    port: 4174,
  },
].map((site) => ({ ...site, origin: `http://127.0.0.1:${site.port}` }));

const widths = [
  // Links are the same at every width, so one width checks them.
  { name: "phone", viewport: { width: 390, height: 844 }, checkLinks: false },
  { name: "desktop", viewport: { width: 1280, height: 800 }, checkLinks: true },
];

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: { trace: "retain-on-failure" },
  projects: sites.flatMap((site) =>
    widths.map((width) => ({
      name: `${site.name}-${width.name}`,
      testMatch: ["smoke.spec.ts", `${site.name}.spec.ts`],
      metadata: { checkLinks: width.checkLinks },
      use: {
        ...devices["Desktop Chrome"],
        baseURL: site.origin,
        viewport: width.viewport,
      },
    })),
  ),
  webServer: sites.map((site) => ({
    command: `node e2e/serve-export.mjs ${site.out} ${site.port}`,
    url: `${site.origin}/`,
    reuseExistingServer: !process.env.CI,
  })),
});
