/**
 * Structured data (schema.org JSON-LD) for search engines. The click-to-load
 * player shows crawlers no video, so recorded pages describe theirs here.
 */
import type { Recording } from "../catalogue/catalogue";
import { embedUrl, watchUrl } from "../components/recording-urls";
import { siteOrigin } from "../site";

export type VideoPage = {
  name: string;
  description: string;
  /** The day it was preached or presented, as `YYYY-MM-DD`. */
  uploadDate: string;
  recording: Recording;
  /** The public path of the Recording's self-hosted still, if it has one. */
  thumbnail?: string;
  /** An absolute image address, for Recordings without a still. */
  fallbackThumbnailUrl: string;
};

/** A VideoObject for a recorded page, from its primary Recording. */
export function videoObject({
  name,
  description,
  uploadDate,
  recording,
  thumbnail,
  fallbackThumbnailUrl,
}: VideoPage) {
  // The embedded player, without the autoplay the click-to-load player adds.
  const player = new URL(embedUrl(recording));
  player.searchParams.delete("autoplay");
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name,
    description,
    uploadDate,
    inLanguage: recording.language,
    thumbnailUrl: thumbnail
      ? new URL(thumbnail, siteOrigin).href
      : fallbackThumbnailUrl,
    contentUrl: watchUrl(recording),
    embedUrl: player.href,
  };
}

export type PersonDetails = {
  name: string;
  /** The site's own address. */
  url: string;
  /** An absolute image address. */
  image: string;
  description: string;
  /** Her profiles elsewhere; omitted when there are none. */
  sameAs: readonly string[];
};

/** A Person for Heather, so the site is recognised as her presence. */
export function personObject({ sameAs, ...details }: PersonDetails) {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    ...details,
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}
