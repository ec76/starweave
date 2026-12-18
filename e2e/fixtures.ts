import { expect, test as base } from "@playwright/test";

export { expect } from "@playwright/test";

/**
 * Playwright's `test`, with two automatic fixtures for every test:
 * - `stubOtherSites` keeps the run offline: only the export is under test,
 *   so requests to other sites (such as video embeds) get an empty answer
 *   and the network can go idle;
 * - `pageProblems` fails the test on any console error, page error (how React
 *   reports a hydration mismatch in a production build), hydration warning or
 *   HTTP error response, during page loads and interactions alike.
 */
export const test = base.extend<{
  stubOtherSites: void;
  pageProblems: void;
}>({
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
  pageProblems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      const at = () => new URL(page.url()).pathname;
      page.on("console", (message) => {
        if (message.type() === "error")
          problems.push(`${at()}: console error: ${message.text()}`);
        else if (/hydrat/i.test(message.text()))
          problems.push(`${at()}: ${message.type()}: ${message.text()}`);
      });
      page.on("response", (response) => {
        if (response.status() >= 400)
          problems.push(`${at()}: ${response.status()} ${response.url()}`);
      });
      page.on("pageerror", (error) =>
        problems.push(`${at()}: page error: ${error.message}`),
      );
      await use();
      expect(problems, "console, page or HTTP errors").toEqual([]);
    },
    { auto: true },
  ],
});
