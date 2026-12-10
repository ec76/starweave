import type { Catalogue } from "../catalogue/catalogue";

/** The address of every page the site exports, in clean form (`/watch`,
 * not `/watch.html`), from the catalogue. The sitemap lists exactly these;
 * the 404 page is not one of them. */
export function pagePaths(catalogue: Catalogue): string[] {
  return [
    "/",
    "/watch",
    "/read",
    "/about",
    "/invite",
    ...catalogue.sermons().map(({ slug }) => `/sermons/${slug}`),
    ...catalogue.presentations().map(({ slug }) => `/presentations/${slug}`),
    ...catalogue.allSeries().map(({ slug }) => `/series/${slug}`),
    // Only republished Works have a page; external Works open their source.
    ...catalogue
      .works()
      .filter((work) => work.source.kind === "republished")
      .map(({ slug }) => `/read/${slug}`),
  ];
}
