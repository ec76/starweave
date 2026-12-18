import type { MetadataRoute } from "next";

export const dynamic = "force-static";

/** Every page of the site. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: "https://starweave-web.eric-crews.workers.dev/" }];
}
