import type { MetadataRoute } from "next";
import { loadCatalogue } from "../catalogue/load-catalogue";
import { absoluteUrl } from "../seo/page-metadata";
import { pagePaths } from "../seo/page-paths";

export const dynamic = "force-static";

/** Every page of the site, and nothing else. */
export default function sitemap(): MetadataRoute.Sitemap {
  return pagePaths(loadCatalogue()).map((path) => ({
    url: absoluteUrl(path),
  }));
}
