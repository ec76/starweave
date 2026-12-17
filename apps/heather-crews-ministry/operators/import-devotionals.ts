/**
 * Maintainer import: turns the "Daily Devotional with Pastor Heather" YouTube
 * playlist into Devotional content files in `content/devotionals/`. Runs on
 * the maintainer's machine, never during the build:
 *
 *   npm run import-devotionals:heather-crews-ministry
 *
 * Idempotent: a video already imported (matched by its YouTube video ID, not
 * by file name) is skipped, so running it again only adds new videos and
 * leaves edited or renamed files alone. Videos on the skip list (for example
 * the playlist's announcement) are never imported. It needs no API key: it reads the
 * data YouTube embeds in the public playlist and watch pages.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const playlistId = "PLGkb2YhYydTmtQC7XlmASJ9KvUK6WmR5G";
const devotionalsFolder = "content/devotionals";

/** Playlist videos that are not Devotionals, so a re-import leaves them out. */
const skippedVideoIds: ReadonlySet<string> = new Set([
  "PVLh_OHUW6s", // "How to continue to join the daily devotionals" (announcement)
]);

/** One video as listed in the playlist. */
export type PlaylistEntry = { videoId: string; title: string };

/** Where the playlist comes from: YouTube in use, a fake in tests. */
export type PlaylistSource = {
  /** The playlist's videos in playlist order. */
  entries(): Promise<PlaylistEntry[]>;
  /** The date the video was published, as YYYY-MM-DD. */
  publishedOn(videoId: string): Promise<string>;
};

export type ImportResult = {
  /** File names written by this run. */
  added: string[];
  /** Playlist videos skipped because a Devotional already has them or the
   * skip list names them. */
  skipped: number;
};

/** A URL-safe slug: "Live by God’s faithfulness" → "live-by-gods-faithfulness". */
function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Reads the folder's Devotional files: their slugs and the video IDs they
 * already hold. */
function readExisting(folder: string): {
  slugs: Set<string>;
  videoIds: Set<string>;
} {
  const slugs = new Set<string>();
  const videoIds = new Set<string>();
  for (const name of readdirSync(folder)) {
    if (!name.endsWith(".json")) continue;
    const data = JSON.parse(readFileSync(path.join(folder, name), "utf8")) as {
      slug?: string;
      recording?: { videoId?: string };
    };
    slugs.add(name.slice(0, -".json".length));
    if (data.slug) slugs.add(data.slug);
    if (data.recording?.videoId) videoIds.add(data.recording.videoId);
  }
  return { slugs, videoIds };
}

/** Writes a Devotional file for each playlist video the folder lacks, except
 * those whose video IDs are in `skip`. */
export async function importDevotionals(
  folder: string,
  playlist: PlaylistSource,
  skip: ReadonlySet<string> = new Set(),
): Promise<ImportResult> {
  mkdirSync(folder, { recursive: true });
  const existing = readExisting(folder);
  const added: string[] = [];
  let skipped = 0;

  for (const { videoId, title } of await playlist.entries()) {
    if (existing.videoIds.has(videoId) || skip.has(videoId)) {
      skipped += 1;
      continue;
    }
    const date = await playlist.publishedOn(videoId);
    const base = `${slugify(title)}-${date}`;
    let slug = base;
    for (let n = 2; existing.slugs.has(slug); n += 1) slug = `${base}-${n}`;

    const devotional = {
      slug,
      title,
      date,
      recording: { platform: "youtube", videoId, language: "en" },
    };
    const fileName = `${slug}.json`;
    writeFileSync(
      path.join(folder, fileName),
      `${JSON.stringify(devotional, null, 2)}\n`,
    );
    existing.slugs.add(slug);
    existing.videoIds.add(videoId);
    added.push(fileName);
  }

  return { added, skipped };
}

/** The `ytInitialData` object YouTube embeds in its pages. */
function initialData(html: string): unknown {
  const match = /var ytInitialData = (\{.*?\});<\/script>/s.exec(html);
  if (!match?.[1]) throw new Error("The page has no ytInitialData");
  return JSON.parse(match[1]);
}

/** The videos listed in a YouTube playlist page, in order. */
export function parsePlaylistPage(html: string): PlaylistEntry[] {
  const entries: PlaylistEntry[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    const lockup = record.lockupViewModel as
      | {
          contentId?: string;
          contentType?: string;
          metadata?: {
            lockupMetadataViewModel?: { title?: { content?: string } };
          };
        }
      | undefined;
    const title = lockup?.metadata?.lockupMetadataViewModel?.title?.content;
    if (
      lockup?.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" &&
      lockup.contentId &&
      title
    ) {
      entries.push({ videoId: lockup.contentId, title: title.trim() });
      return;
    }
    Object.values(record).forEach(visit);
  };
  visit(initialData(html));
  return entries;
}

/** The publish date (YYYY-MM-DD) on a YouTube watch page. */
export function parsePublishDate(html: string): string {
  const match = /"publishDate":"(\d{4}-\d{2}-\d{2})/.exec(html);
  if (!match?.[1]) throw new Error("The page has no publishDate");
  return match[1];
}

async function fetchPage(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US" },
  });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

/** The playlist as YouTube serves it to a signed-out visitor. The page lists
 * the first 100 videos, which covers the playlist's 77 videos. */
export function youTubePlaylist(id: string): PlaylistSource {
  return {
    entries: async () =>
      parsePlaylistPage(
        await fetchPage(`https://www.youtube.com/playlist?list=${id}`),
      ),
    publishedOn: async (videoId) =>
      parsePublishDate(
        await fetchPage(`https://www.youtube.com/watch?v=${videoId}`),
      ),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { added, skipped } = await importDevotionals(
    devotionalsFolder,
    youTubePlaylist(playlistId),
    skippedVideoIds,
  );
  for (const name of added) console.log(`added ${devotionalsFolder}/${name}`);
  console.log(`${added.length} added, ${skipped} already imported.`);
}
