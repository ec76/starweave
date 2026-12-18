/**
 * The paths of a page's links that stay on the site, in page order.
 * `siteOrigins` holds every origin the site answers at: the local test server
 * and the production origin its sitemap names, so an absolute link to
 * production is checked against the local export too.
 */
export function internalLinkPaths(
  html: string,
  pagePath: string,
  siteOrigins: string[],
): string[] {
  const base = siteOrigins[0]! + pagePath;
  const paths: string[] = [];
  for (const [, href] of html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) {
    const url = new URL(href!.replaceAll("&amp;", "&"), base);
    if (siteOrigins.includes(url.origin)) paths.push(url.pathname);
  }
  return paths;
}
