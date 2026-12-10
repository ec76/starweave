/**
 * Where YouTube stills come from and where the site serves them. Pages load
 * no images from YouTube: `operators/fetch-thumbnails.ts` downloads each
 * still once at build time and writes it into `public/thumbnails/`
 * (git-ignored). Both sides use this module, which is why it imports nothing.
 */

/** The public path of a YouTube Recording's self-hosted still. */
export function thumbnailPath(videoId: string): string {
  return `/thumbnails/youtube-${encodeURIComponent(videoId)}.webp`;
}

/** The still YouTube serves for a video at a fixed address. Fetched only by
 * the build, never by visitors. */
export function youtubeThumbnailSource(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

/** The size of the self-hosted still: 16:9 like the player, which also
 * crops away the bars YouTube adds to its 4:3 still. */
export const thumbnailSize = { width: 480, height: 270 };
