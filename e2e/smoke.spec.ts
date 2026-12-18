import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";
import { internalLinkPaths } from "./site-links";

/** The URLs of every page the site's sitemap lists. */
async function sitemapUrls(request: APIRequestContext) {
  const response = await request.get("/sitemap.xml");
  expect(response.status(), "sitemap.xml is exported").toBe(200);
  const xml = await response.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    ([, url]) => new URL(url!),
  );
}

test("every internal link leads to an exported page", async ({
  request,
  baseURL,
}, testInfo) => {
  test.skip(
    !testInfo.project.metadata.checkLinks,
    "Links are the same at every width",
  );
  const urls = await sitemapUrls(request);
  // Links to the production origin the sitemap names are internal too.
  const origins = [
    new URL(baseURL!).origin,
    ...new Set(urls.map((url) => url.origin)),
  ];
  // Read each page's exported HTML, which lists every link, including those
  // a collapsed list hides once the page runs.
  const links = new Map<string, string>();
  for (const { pathname } of urls) {
    const html = await (await request.get(pathname)).text();
    for (const link of internalLinkPaths(html, pathname, origins)) {
      if (!links.has(link)) links.set(link, pathname);
    }
  }

  const broken: string[] = [];
  for (const [link, from] of links) {
    const status = (await request.get(link)).status();
    if (status !== 200) broken.push(`${link} (${status}, linked from ${from})`);
  }
  expect(broken).toEqual([]);
});

test("every sitemap page loads without errors", async ({ page, request }) => {
  const paths = (await sitemapUrls(request)).map((url) => url.pathname);
  expect(paths.length).toBeGreaterThan(0);
  test.setTimeout(10_000 + paths.length * 3_000);

  const problems: string[] = [];
  let current = "";
  page.on("console", (message) => {
    if (message.type() === "error")
      problems.push(`${current}: console error: ${message.text()}`);
    else if (/hydrat/i.test(message.text()))
      problems.push(`${current}: ${message.type()}: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400)
      problems.push(`${current}: ${response.status()} ${response.url()}`);
  });
  page.on("pageerror", (error) =>
    problems.push(`${current}: page error: ${error.message}`),
  );

  for (const path of paths) {
    current = path;
    await test.step(path, async () => {
      const response = await page.goto(path, { waitUntil: "networkidle" });
      expect(response?.status(), path).toBe(200);
    });
  }
  expect(problems).toEqual([]);
});
