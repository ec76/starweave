import type { Platform, Recording } from "../catalogue/catalogue";

/** How to link to, embed and preview a Recording on one platform. */
type PlatformUrls<P extends Platform> = {
  /** The platform's own name, for link text such as "Watch on Vimeo". */
  name: string;
  /** The Recording's page on its platform, at the start time if it has one. */
  watch(recording: Extract<Recording, { platform: P }>): string;
  /** The platform's embedded player, privacy-enhanced where the platform
   * offers it, set to play at once and from the start time. */
  embed(recording: Extract<Recording, { platform: P }>): string;
  /** A still from the video to show before it plays, where the platform
   * serves one at a fixed address without an API call. */
  thumbnail(recording: Extract<Recording, { platform: P }>): string | undefined;
};

const platforms: { [P in Platform]: PlatformUrls<P> } = {
  youtube: {
    name: "YouTube",
    watch({ videoId, startSeconds }) {
      const url = new URL("https://www.youtube.com/watch");
      url.searchParams.set("v", videoId);
      if (startSeconds) url.searchParams.set("t", `${startSeconds}s`);
      return url.href;
    },
    embed({ videoId, startSeconds }) {
      const url = new URL(
        `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`,
      );
      url.searchParams.set("autoplay", "1");
      if (startSeconds) url.searchParams.set("start", String(startSeconds));
      return url.href;
    },
    thumbnail: ({ videoId }) =>
      `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`,
  },
  vimeo: {
    name: "Vimeo",
    watch({ videoId, startSeconds }) {
      const url = new URL(`https://vimeo.com/${encodeURIComponent(videoId)}`);
      if (startSeconds) url.hash = `t=${startSeconds}s`;
      return url.href;
    },
    embed({ videoId, startSeconds }) {
      const url = new URL(
        `https://player.vimeo.com/video/${encodeURIComponent(videoId)}`,
      );
      url.searchParams.set("autoplay", "1");
      url.searchParams.set("dnt", "1");
      if (startSeconds) url.hash = `t=${startSeconds}s`;
      return url.href;
    },
    thumbnail: () => undefined,
  },
  facebook: {
    name: "Facebook",
    // Facebook's video pages ignore a start time in the address.
    watch: ({ url }) => url,
    embed({ url: videoUrl, startSeconds }) {
      const url = new URL("https://www.facebook.com/plugins/video.php");
      url.searchParams.set("href", videoUrl);
      url.searchParams.set("autoplay", "true");
      if (startSeconds) url.searchParams.set("t", String(startSeconds));
      return url.href;
    },
    thumbnail: () => undefined,
  },
};

function urlsFor<P extends Platform>(platform: P): PlatformUrls<P> {
  return platforms[platform];
}

/** The platform's own name, for link text such as "Watch on Vimeo". */
export const platformNames = Object.fromEntries(
  Object.entries(platforms).map(([platform, { name }]) => [platform, name]),
) as Record<Platform, string>;

/** The Recording's page on its platform, at the start time if it has one. */
export function watchUrl(recording: Recording): string {
  return urlsFor(recording.platform).watch(recording);
}

/** The platform's embedded player, privacy-enhanced where the platform
 * offers it, set to play at once and from the start time. */
export function embedUrl(recording: Recording): string {
  return urlsFor(recording.platform).embed(recording);
}

/** A still from the video to show before it plays, where the platform
 * serves one at a fixed address without an API call. */
export function thumbnailUrl(recording: Recording): string | undefined {
  return urlsFor(recording.platform).thumbnail(recording);
}
