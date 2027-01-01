/**
 * Build step: self-hosts the still of every YouTube Recording, so pages load
 * no images from YouTube. Runs before `next dev` and `next build`, after
 * resize-photos:
 *
 *   node operators/fetch-thumbnails.ts
 *
 * Each still is downloaded once into `.thumbnail-cache/` (git-ignored) and
 * reused by later builds, then written as a small WebP into
 * `public/thumbnails/` (git-ignored). A still that cannot be downloaded is
 * only a warning: that Recording's player shows its plain play panel and its
 * page's preview uses the site's own image. The content itself is validated
 * by the catalogue during the build; this step reads only Recordings.
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import {
  thumbnailPath,
  thumbnailSize,
  youtubeThumbnailSource,
} from "../thumbnails/thumbnail-paths.ts";

/** The content kinds with Recordings: Sermons, Presentations and
 * Interviews list theirs, a Devotional has one. */
const recordedKinds = ["sermons", "presentations", "devotionals", "interviews"];

/** The YouTube video IDs of one content file's Recordings. */
function youtubeVideoIds(data: unknown): string[] {
  const { recordings, recording } = (data ?? {}) as {
    recordings?: unknown;
    recording?: unknown;
  };
  const all = [...(Array.isArray(recordings) ? recordings : []), recording];
  return all.flatMap((item) => {
    const { platform, videoId, portraitPoster } = (item ?? {}) as Record<
      string,
      unknown
    >;
    return platform === "youtube" &&
      !portraitPoster &&
      typeof videoId === "string"
      ? [videoId]
      : [];
  });
}

/** Every YouTube video ID in the content folder, each once, sorted. */
function contentVideoIds(contentFolder: string): string[] {
  const ids = new Set<string>();
  for (const kind of recordedKinds) {
    const folder = path.join(contentFolder, kind);
    if (!existsSync(folder)) continue;
    for (const name of readdirSync(folder).filter((n) => n.endsWith(".json"))) {
      const data: unknown = JSON.parse(
        readFileSync(path.join(folder, name), "utf8"),
      );
      for (const id of youtubeVideoIds(data)) ids.add(id);
    }
  }
  return [...ids].sort();
}

async function downloadImage(url: string): Promise<Uint8Array> {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok)
    throw new Error(`${response.status} ${response.statusText}`);
  return new Uint8Array(await response.arrayBuffer());
}

export type FetchThumbnailsOptions = {
  contentFolder: string;
  /** Where downloaded stills are kept between builds. */
  cacheFolder: string;
  /** The site's public folder; stills go into its `thumbnails/`. */
  publicFolder: string;
  download?: (url: string) => Promise<Uint8Array>;
  warn?: (message: string) => void;
};

/** Self-hosts the still of every YouTube Recording in the content folder.
 * Never rejects for a still that cannot be downloaded: it warns and leaves
 * that still out. */
export async function fetchThumbnails({
  contentFolder,
  cacheFolder,
  publicFolder,
  download = downloadImage,
  warn = console.warn,
}: FetchThumbnailsOptions): Promise<{ written: number; missing: number }> {
  let written = 0;
  let missing = 0;
  for (const videoId of contentVideoIds(contentFolder)) {
    const output = path.join(publicFolder, thumbnailPath(videoId));
    if (existsSync(output)) continue;
    const cached = path.join(
      cacheFolder,
      `youtube-${encodeURIComponent(videoId)}.jpg`,
    );
    const source = youtubeThumbnailSource(videoId);
    try {
      if (!existsSync(cached)) {
        const image = await download(source);
        mkdirSync(cacheFolder, { recursive: true });
        writeFileSync(cached, image);
      }
      mkdirSync(path.dirname(output), { recursive: true });
      await sharp(cached)
        .resize({ ...thumbnailSize, fit: "cover" })
        .webp({ quality: 75 })
        .toFile(output);
      written += 1;
    } catch (error) {
      missing += 1;
      warn(
        `Thumbnails: no still for YouTube video ${videoId} (${source}): ${String(error)}. Its player shows the plain play panel.`,
      );
    }
  }
  return { written, missing };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { written, missing } = await fetchThumbnails({
    contentFolder: "content",
    cacheFolder: ".thumbnail-cache",
    publicFolder: "public",
  });
  console.log(
    `Thumbnails: ${written} still(s) written to public/thumbnails${missing ? `, ${missing} missing` : ""}.`,
  );
}
