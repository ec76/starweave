import type { Metadata } from "next";
import type { Recording } from "../catalogue/catalogue";
import { loadCatalogue } from "../catalogue/load-catalogue";
import { photoPath, photoWidths } from "../photos/photo-sizes";
import { siteDescription, siteName, siteOrigin } from "../site";
import { recordingThumbnail } from "../thumbnails/recording-thumbnail";
import { thumbnailSize } from "../thumbnails/thumbnail-paths";

/** The photo shown when a page without its own image is shared: Heather
 * preaching at Newport News, wider than tall as previews expect. */
const sharePhotoSlug = "pulpit-2022";

/** Previews need no more than this many pixels across. */
const shareWidth = 1200;

export type ShareImage = {
  url: string;
  width: number;
  height: number;
  alt: string;
};

/** The absolute address of a path on the site. */
export function absoluteUrl(path: string): string {
  return new URL(path, siteOrigin).href;
}

/** The site's own preview image: the largest resized file of the share
 * photo that is no wider than previews need. */
export function defaultShareImage(): ShareImage {
  const photo = loadCatalogue().photo(sharePhotoSlug);
  if (!photo) {
    throw new Error(`Shared previews need the photo "${sharePhotoSlug}"`);
  }
  const width = Math.max(
    ...photoWidths(photo.width).filter((w) => w <= shareWidth),
  );
  return {
    url: absoluteUrl(photoPath(photo.slug, width)),
    width,
    height: Math.round((photo.height * width) / photo.width),
    alt: photo.alt,
  };
}

/** A recorded page's preview image: its Recording's self-hosted still where
 * the build has one, otherwise the site's own. */
export function recordingShareImage(
  recording: Recording,
  title: string,
): ShareImage {
  const still = recordingThumbnail(recording);
  return still
    ? { url: absoluteUrl(still), ...thumbnailSize, alt: title }
    : defaultShareImage();
}

/** What every page shares: the address the site is published at, the title
 * template, and a description and preview for pages that set none (404). */
export function siteMetadata(): Metadata {
  const image = defaultShareImage();
  return {
    metadataBase: new URL(siteOrigin),
    title: { default: siteName, template: `%s | ${siteName}` },
    description: siteDescription,
    openGraph: {
      type: "website",
      siteName,
      locale: "en_US",
      title: siteName,
      description: siteDescription,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: siteName,
      description: siteDescription,
      images: [image.url],
    },
  };
}

export type PageDetails = {
  /** The page's clean address, such as `/sermons/<slug>`. */
  path: string;
  /** The page's own title; the site's name alone when omitted (Home). */
  title?: string;
  description: string;
  /** The preview image; the site's own when omitted. */
  image?: ShareImage;
};

/** A page's title, description, canonical address and shared preview.
 * Next.js replaces rather than merges `openGraph` and `twitter`, so each
 * page states them in full. */
export function pageMetadata({
  path,
  title,
  description,
  image = defaultShareImage(),
}: PageDetails): Metadata {
  const shareTitle = title ?? siteName;
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName,
      locale: "en_US",
      url: path,
      title: shareTitle,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
      images: [image.url],
    },
  };
}
