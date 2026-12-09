import type { Platform, Recording } from "../catalogue/catalogue";

/** The platform's own name, for link text such as "Watch on Vimeo". */
export const platformNames: Record<Platform, string> = {
  youtube: "YouTube",
  vimeo: "Vimeo",
  facebook: "Facebook",
};

/** The Recording's page on its platform, at the start time if it has one. */
export function watchUrl(recording: Recording): string {
  const start = recording.startSeconds;
  switch (recording.platform) {
    case "youtube": {
      const url = new URL("https://www.youtube.com/watch");
      url.searchParams.set("v", recording.videoId);
      if (start) url.searchParams.set("t", `${start}s`);
      return url.href;
    }
    case "vimeo": {
      const url = new URL(
        `https://vimeo.com/${encodeURIComponent(recording.videoId)}`,
      );
      if (start) url.hash = `t=${start}s`;
      return url.href;
    }
    case "facebook":
      // Facebook's video pages ignore a start time in the address.
      return recording.url;
  }
}

/** The platform's embedded player, privacy-enhanced where the platform
 * offers it, set to play at once and from the start time. */
export function embedUrl(recording: Recording): string {
  const start = recording.startSeconds;
  switch (recording.platform) {
    case "youtube": {
      const url = new URL(
        `https://www.youtube-nocookie.com/embed/${encodeURIComponent(recording.videoId)}`,
      );
      url.searchParams.set("autoplay", "1");
      if (start) url.searchParams.set("start", String(start));
      return url.href;
    }
    case "vimeo": {
      const url = new URL(
        `https://player.vimeo.com/video/${encodeURIComponent(recording.videoId)}`,
      );
      url.searchParams.set("autoplay", "1");
      url.searchParams.set("dnt", "1");
      if (start) url.hash = `t=${start}s`;
      return url.href;
    }
    case "facebook": {
      const url = new URL("https://www.facebook.com/plugins/video.php");
      url.searchParams.set("href", recording.url);
      url.searchParams.set("autoplay", "true");
      if (start) url.searchParams.set("t", String(start));
      return url.href;
    }
  }
}

/** A still from the video to show before it plays, where the platform
 * serves one at a fixed address without an API call. */
export function thumbnailUrl(recording: Recording): string | undefined {
  return recording.platform === "youtube"
    ? `https://i.ytimg.com/vi/${encodeURIComponent(recording.videoId)}/hqdefault.jpg`
    : undefined;
}
