import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

/** Playwright's `test`, kept offline: only the export is under test, so
 * requests to other sites (such as video embeds) get an empty answer and
 * the network can go idle. */
export const test = base.extend<{ stubOtherSites: void }>({
  stubOtherSites: [
    async ({ page, baseURL }, use) => {
      const origin = new URL(baseURL!).origin;
      await page.route(
        (url) => url.origin !== origin,
        (route) => route.fulfill({ status: 204 }),
      );
      await use();
    },
    { auto: true },
  ],
});
