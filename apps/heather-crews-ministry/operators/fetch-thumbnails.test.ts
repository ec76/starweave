import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { thumbnailPath } from "../thumbnails/thumbnail-paths";
import { fetchThumbnails } from "./fetch-thumbnails";

// sharp's cache keeps files open, which stops Windows deleting the folder.
sharp.cache(false);

let folder: string;
let folders: {
  contentFolder: string;
  cacheFolder: string;
  publicFolder: string;
};

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "fetch-thumbnails-"));
  folders = {
    contentFolder: path.join(folder, "content"),
    cacheFolder: path.join(folder, "cache"),
    publicFolder: path.join(folder, "public"),
  };
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

function addContent(kind: string, slug: string, data: object) {
  const kindFolder = path.join(folders.contentFolder, kind);
  mkdirSync(kindFolder, { recursive: true });
  writeFileSync(
    path.join(kindFolder, `${slug}.json`),
    JSON.stringify({ slug, ...data }),
  );
}

const youtube = (videoId: string) => ({
  platform: "youtube",
  videoId,
  language: "en",
});

/** Stands in for YouTube: serves a still for any address. */
const still = () =>
  sharp({
    create: { width: 480, height: 360, channels: 3, background: "#1f2a44" },
  })
    .jpeg()
    .toBuffer();

function published(videoId: string) {
  return existsSync(path.join(folders.publicFolder, thumbnailPath(videoId)));
}

describe("fetchThumbnails", () => {
  it("self-hosts a still for every YouTube Recording of Sermons, Presentations, Devotionals and Interviews", async () => {
    addContent("sermons", "keeping-hope-alive", {
      recordings: [
        youtube("sermon-en"),
        youtube("sermon-es"),
        { platform: "vimeo", videoId: "847597024", language: "en" },
      ],
    });
    addContent("presentations", "connecting-links", {
      recordings: [youtube("presentation")],
    });
    addContent("devotionals", "a-chorus", { recording: youtube("devotional") });
    addContent("interviews", "next-step", {
      recordings: [youtube("interview")],
    });
    const download = vi.fn(still);

    await fetchThumbnails({ ...folders, download, warn: () => {} });

    for (const id of [
      "sermon-en",
      "sermon-es",
      "presentation",
      "devotional",
      "interview",
    ]) {
      expect(published(id)).toBe(true);
    }
    expect(download).toHaveBeenCalledWith(
      "https://i.ytimg.com/vi/sermon-en/hqdefault.jpg",
    );
    expect(download).toHaveBeenCalledTimes(5);
  });

  it("writes a small 16:9 WebP", async () => {
    addContent("sermons", "keeping-hope-alive", {
      recordings: [youtube("YQGoSahNHH0")],
    });

    await fetchThumbnails({ ...folders, download: still, warn: () => {} });

    const file = path.join(folders.publicFolder, thumbnailPath("YQGoSahNHH0"));
    const { format, width, height } = await sharp(file).metadata();
    expect({ format, width, height }).toEqual({
      format: "webp",
      width: 480,
      height: 270,
    });
  });

  it("downloads each still once, reusing it on later builds", async () => {
    addContent("sermons", "keeping-hope-alive", {
      recordings: [youtube("YQGoSahNHH0")],
    });
    await fetchThumbnails({ ...folders, download: still, warn: () => {} });
    rmSync(folders.publicFolder, { recursive: true });
    const download = vi.fn(still);

    await fetchThumbnails({ ...folders, download, warn: () => {} });

    expect(download).not.toHaveBeenCalled();
    expect(published("YQGoSahNHH0")).toBe(true);
  });

  it("warns and carries on when a still cannot be downloaded", async () => {
    addContent("sermons", "keeping-hope-alive", {
      recordings: [youtube("offline"), youtube("online")],
    });
    const warn = vi.fn();

    await fetchThumbnails({
      ...folders,
      download: async (url) => {
        if (url.includes("offline")) throw new Error("network down");
        return still();
      },
      warn,
    });

    expect(published("offline")).toBe(false);
    expect(published("online")).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("offline"));
  });
});
