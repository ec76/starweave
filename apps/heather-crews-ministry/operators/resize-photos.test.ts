import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { photoDownloadPath, photoSources } from "../photos/photo-sizes";
import { resizePhotos } from "./resize-photos";

// sharp's cache keeps files open, which stops Windows deleting the folder.
sharp.cache(false);

let folder: string;
let content: string;
let output: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "resize-photos-"));
  content = path.join(folder, "content");
  output = path.join(folder, "public");
  mkdirSync(content);
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** Writes a plain photo and its metadata into the content folder. */
async function addPhoto(
  slug: string,
  size: { width: number; height: number },
  metadata: Record<string, unknown> = size,
) {
  await sharp({
    create: { ...size, channels: 3, background: "#1f2a44" },
  })
    .jpeg()
    .toFile(path.join(content, `${slug}.jpg`));
  writeFileSync(
    path.join(content, `${slug}.json`),
    JSON.stringify({ slug, alt: "A test photo", ...metadata }),
  );
}

describe("resizePhotos", () => {
  it("writes every responsive width the page asks for, never larger than the photo", async () => {
    await addPhoto("pulpit", { width: 1000, height: 750 });

    await resizePhotos(content, output);

    const photo = { slug: "pulpit", width: 1000, height: 750 };
    const urls = photoSources(photo)
      .srcSet.split(", ")
      .map((source) => {
        const [url] = source.split(" ");
        return url ?? "";
      });
    expect(urls.length).toBeGreaterThan(1);
    for (const url of urls) {
      const file = path.join(output, url);
      const { width, format } = await sharp(file).metadata();
      expect(format).toBe("webp");
      expect(width).toBeLessThanOrEqual(1000);
      expect(url).toContain(`-${width}.`);
    }
    expect(readdirSync(path.join(output, "photos")).length).toBe(urls.length);
  });

  it("publishes the original of a photo offered for download, at full size", async () => {
    await addPhoto(
      "headshot",
      { width: 1200, height: 1800 },
      { width: 1200, height: 1800, download: true },
    );

    await resizePhotos(content, output);

    const { width, height, format } = await sharp(
      path.join(output, photoDownloadPath("headshot")),
    ).metadata();
    expect({ width, height, format }).toEqual({
      width: 1200,
      height: 1800,
      format: "jpeg",
    });
  });

  it("fails, naming the file, when the recorded size is not the image's", async () => {
    await addPhoto(
      "pulpit",
      { width: 1000, height: 750 },
      { width: 1200, height: 750 },
    );

    await expect(resizePhotos(content, output)).rejects.toThrow(
      /pulpit\.json: .*1000 x 750/,
    );
  });

  it("fails, naming the file, when a photo has no image", async () => {
    writeFileSync(
      path.join(content, "missing.json"),
      JSON.stringify({ slug: "missing", alt: "x", width: 10, height: 10 }),
    );

    await expect(resizePhotos(content, output)).rejects.toThrow(
      /missing\.json: .*missing\.jpg/,
    );
  });
});

describe("photoSources", () => {
  it("offers the photo's full width as the largest source", () => {
    const { src, srcSet } = photoSources({
      slug: "keene",
      width: 685,
      height: 685,
    });

    expect(srcSet).toBe(
      "/photos/keene-480.webp 480w, /photos/keene-685.webp 685w",
    );
    expect(src).toBe("/photos/keene-685.webp");
  });
});
