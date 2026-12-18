import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";
import { internalLinkPaths, type InternalLink } from "./site-links";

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
  const local = new URL(baseURL!).origin;
  const origins = [local, ...new Set(urls.map((url) => url.origin))];
  // Read each page's exported HTML, which lists every link, including those
  // a collapsed list hides once the page runs.
  // One check per path and kind, kept with the first page that links it.
  type CheckedLink = InternalLink & { from: string };
  const links = new Map<string, CheckedLink>();
  for (const { pathname } of urls) {
    const html = await (await request.get(pathname)).text();
    const pageUrl = new URL(pathname, local);
    for (const { path, download } of internalLinkPaths(
      html,
      pageUrl,
      origins,
    )) {
      const key = `${download ? "download" : "page"} ${path}`;
      if (!links.has(key)) links.set(key, { path, download, from: pathname });
    }
  }

  // A page link must reach a page; a download only has to exist.
  const broken: string[] = [];
  for (const { path, download, from } of links.values()) {
    const response = await request.get(path);
    const type = response.headers()["content-type"] ?? "";
    if (response.status() !== 200)
      broken.push(`${path} (${response.status()}, linked from ${from})`);
    else if (!download && !type.startsWith("text/html"))
      broken.push(`${path} (not a page: ${type}, linked from ${from})`);
  }
  expect(broken).toEqual([]);
});

test("every sitemap page loads without errors", async ({ page, request }) => {
  // The pageProblems fixture fails the test on any error while it runs.
  const paths = (await sitemapUrls(request)).map((url) => url.pathname);
  expect(paths.length).toBeGreaterThan(0);
  test.setTimeout(10_000 + paths.length * 3_000);

  for (const path of paths) {
    await test.step(path, async () => {
      const response = await page.goto(path, { waitUntil: "networkidle" });
      expect(response?.status(), path).toBe(200);
    });
  }
});
