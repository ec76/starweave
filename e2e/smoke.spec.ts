import { expect, test, type APIRequestContext } from "@playwright/test";

/** The paths of every page the site's sitemap lists. */
async function sitemapPaths(request: APIRequestContext) {
  const response = await request.get("/sitemap.xml");
  expect(response.status(), "sitemap.xml is exported").toBe(200);
  const xml = await response.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    ([, url]) => new URL(url!).pathname,
  );
}

test("every internal link leads to an exported page", async ({
  request,
  baseURL,
}, testInfo) => {
  test.skip(
    !testInfo.project.name.endsWith("-desktop"),
    "Links are the same at every width",
  );
  const origin = new URL(baseURL!).origin;
  const paths = await sitemapPaths(request);
  // Read each page's exported HTML, which lists every link, including those
  // a collapsed list hides once the page runs.
  const links = new Map<string, string>();
  for (const path of paths) {
    const html = await (await request.get(path)).text();
    for (const [, href] of html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) {
      const url = new URL(href!.replaceAll("&amp;", "&"), origin + path);
      if (url.origin !== origin) continue;
      if (!links.has(url.pathname)) links.set(url.pathname, path);
    }
  }

  const broken: string[] = [];
  for (const [link, from] of links) {
    const status = (await request.get(link)).status();
    if (status !== 200) broken.push(`${link} (${status}, linked from ${from})`);
  }
  expect(broken).toEqual([]);
});

test("every sitemap page loads without errors", async ({
  page,
  request,
  baseURL,
}) => {
  const paths = await sitemapPaths(request);
  expect(paths.length).toBeGreaterThan(0);
  test.setTimeout(10_000 + paths.length * 3_000);

  // Only the export is under test: other sites (such as video embeds) get
  // an empty answer, so the run is offline and the network can go idle.
  const origin = new URL(baseURL!).origin;
  await page.route(
    (url) => url.origin !== origin,
    (route) => route.fulfill({ status: 204 }),
  );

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
