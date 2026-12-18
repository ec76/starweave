/** A link that stays on the site: its path, and whether it is a download
 * (an `<a download>`, such as a photo) rather than a page. */
export type InternalLink = { path: string; download: boolean };

/**
 * A page's links that stay on the site, in page order.
 * `pageUrl` is where the page was read, which relative links resolve
 * against. `siteOrigins` holds every origin the site answers at: the local
 * test server and the production origin its sitemap names, so an absolute
 * link to production is checked against the local export too.
 */
export function internalLinkPaths(
  html: string,
  pageUrl: URL,
  siteOrigins: readonly string[],
): InternalLink[] {
  const links: InternalLink[] = [];
  for (const [tag] of html.matchAll(/<a\b[^>]*>/g)) {
    const href = tag.match(/\shref="([^"]*)"/)?.[1];
    if (href === undefined) continue;
    const url = new URL(href.replaceAll("&amp;", "&"), pageUrl);
    if (!siteOrigins.includes(url.origin)) continue;
    links.push({
      path: url.pathname,
      // Look for the attribute name only, not words inside quoted values
      // such as aria-label="Open download guide".
      download: /\sdownload(?:[\s=/>]|$)/.test(
        tag.replace(/"[^"]*"|'[^']*'/g, '""'),
      ),
    });
  }
  return links;
}
