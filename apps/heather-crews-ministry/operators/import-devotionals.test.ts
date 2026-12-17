import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  importDevotionals,
  parsePlaylistPage,
  parsePublishDate,
  type PlaylistSource,
} from "./import-devotionals";

/** A playlist held in memory, standing in for YouTube. */
function fakePlaylist(
  videos: { videoId: string; title: string; date: string }[],
): PlaylistSource {
  return {
    entries: async () =>
      videos.map(({ videoId, title }) => ({ videoId, title })),
    publishedOn: async (videoId) => {
      const video = videos.find((candidate) => candidate.videoId === videoId);
      if (!video) throw new Error(`Not in the playlist: ${videoId}`);
      return video.date;
    },
  };
}

function readFolder(folder: string): Record<string, unknown> {
  return Object.fromEntries(
    readdirSync(folder)
      .sort()
      .map((name) => [
        name,
        JSON.parse(readFileSync(path.join(folder, name), "utf8")),
      ]),
  );
}

describe("importDevotionals", () => {
  let folder: string;

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "devotionals-"));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it("writes one Devotional file per playlist video", async () => {
    await importDevotionals(
      folder,
      fakePlaylist([
        {
          videoId: "eKefJRUwpKM",
          title: "They cried out to the Lord",
          date: "2021-04-29",
        },
        {
          videoId: "wOXiqsI1Xf0",
          title: "Live by God’s faithfulness",
          date: "2020-06-01",
        },
      ]),
    );

    expect(readFolder(folder)).toEqual({
      "live-by-gods-faithfulness-2020-06-01.json": {
        slug: "live-by-gods-faithfulness-2020-06-01",
        title: "Live by God’s faithfulness",
        date: "2020-06-01",
        recording: {
          platform: "youtube",
          videoId: "wOXiqsI1Xf0",
          language: "en",
        },
      },
      "they-cried-out-to-the-lord-2021-04-29.json": {
        slug: "they-cried-out-to-the-lord-2021-04-29",
        title: "They cried out to the Lord",
        date: "2021-04-29",
        recording: {
          platform: "youtube",
          videoId: "eKefJRUwpKM",
          language: "en",
        },
      },
    });
  });

  it("creates no duplicates when run twice", async () => {
    const playlist = fakePlaylist([
      { videoId: "eKefJRUwpKM", title: "They cried out", date: "2021-04-29" },
      { videoId: "3AHy_RGgkP8", title: "A deliverer", date: "2021-04-28" },
    ]);

    await importDevotionals(folder, playlist);
    const afterFirstRun = readFolder(folder);
    const secondRun = await importDevotionals(folder, playlist);

    expect(readFolder(folder)).toEqual(afterFirstRun);
    expect(secondRun.added).toEqual([]);
  });

  it("adds only the videos it has not imported, even if a file was renamed", async () => {
    await importDevotionals(
      folder,
      fakePlaylist([
        { videoId: "eKefJRUwpKM", title: "They cried out", date: "2021-04-29" },
      ]),
    );
    const [first] = readdirSync(folder);
    renameSync(path.join(folder, first!), path.join(folder, "renamed.json"));

    const result = await importDevotionals(
      folder,
      fakePlaylist([
        { videoId: "eKefJRUwpKM", title: "They cried out", date: "2021-04-29" },
        { videoId: "3AHy_RGgkP8", title: "A deliverer", date: "2021-04-28" },
      ]),
    );

    expect(result.added).toEqual(["a-deliverer-2021-04-28.json"]);
    expect(Object.keys(readFolder(folder))).toEqual([
      "a-deliverer-2021-04-28.json",
      "renamed.json",
    ]);
  });

  it("leaves out videos on the skip list", async () => {
    const result = await importDevotionals(
      folder,
      fakePlaylist([
        { videoId: "eKefJRUwpKM", title: "They cried out", date: "2021-04-29" },
        { videoId: "PVLh_OHUW6s", title: "How to join", date: "2021-05-03" },
      ]),
      new Set(["PVLh_OHUW6s"]),
    );

    expect(result.added).toEqual(["they-cried-out-2021-04-29.json"]);
    expect(Object.keys(readFolder(folder))).toEqual([
      "they-cried-out-2021-04-29.json",
    ]);
  });

  it("gives two videos with the same title and date different slugs", async () => {
    await importDevotionals(
      folder,
      fakePlaylist([
        {
          videoId: "WQTZfaHqEQc",
          title: "The hand of the Lord",
          date: "2021-03-01",
        },
        {
          videoId: "h4cwVIFtucM",
          title: "The hand of the Lord",
          date: "2021-03-01",
        },
      ]),
    );

    expect(Object.keys(readFolder(folder))).toEqual([
      "the-hand-of-the-lord-2021-03-01-2.json",
      "the-hand-of-the-lord-2021-03-01.json",
    ]);
  });
});

describe("reading YouTube pages", () => {
  it("lists a playlist page's videos in order", () => {
    const lockup = (videoId: string, title: string) => ({
      lockupViewModel: {
        contentId: videoId,
        contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
        metadata: { lockupMetadataViewModel: { title: { content: title } } },
      },
    });
    const data = {
      contents: {
        items: [
          lockup("eKefJRUwpKM", "They cried out to the Lord"),
          lockup("3AHy_RGgkP8", "God raised up a deliverer"),
        ],
      },
    };
    const html = `<script>var ytInitialData = ${JSON.stringify(data)};</script>`;

    expect(parsePlaylistPage(html)).toEqual([
      { videoId: "eKefJRUwpKM", title: "They cried out to the Lord" },
      { videoId: "3AHy_RGgkP8", title: "God raised up a deliverer" },
    ]);
  });

  it("reads a watch page's publish date", () => {
    const html = `{"publishDate":"2021-04-29T06:59:53-07:00"}`;

    expect(parsePublishDate(html)).toBe("2021-04-29");
  });
});
