/**
 * Build step: writes every photo in `content/photos/` at its responsive
 * widths into `public/photos/` (git-ignored), because static export has no
 * image service. Runs before `next dev` and `next build`:
 *
 *   node operators/resize-photos.ts
 *
 * A photo is `<slug>.jpg` beside `<slug>.json`. Its alternative text and
 * other metadata are validated by the content catalogue during the build;
 * this step checks only that the image exists and that the width and height
 * recorded for it are its own, since pages rely on them. Files already
 * written and newer than their source are kept. A photo whose metadata has
 * `"download": true` is also published unchanged, at its full size, for
 * visitors to download.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import {
  photoDownloadPath,
  photoPath,
  photoWidths,
} from "../photos/photo-sizes.ts";

/** What this step reads from a photo's metadata. */
type PhotoMetadata = {
  slug: string;
  width: number;
  height: number;
  download?: boolean;
};

function readMetadata(file: string): PhotoMetadata {
  const data = JSON.parse(readFileSync(file, "utf8")) as Partial<PhotoMetadata>;
  const { slug, width, height, download } = data;
  if (
    typeof slug !== "string" ||
    typeof width !== "number" ||
    typeof height !== "number"
  ) {
    throw new Error(`${file}: needs a slug, width and height`);
  }
  return { slug, width, height, download: download === true };
}

function isFresh(output: string, source: string): boolean {
  return (
    existsSync(output) && statSync(output).mtimeMs >= statSync(source).mtimeMs
  );
}

/** Resizes every photo in `contentFolder` into `<publicFolder>/photos/`.
 * Rejects, naming the file, when an image is missing or its size is not the
 * one recorded. */
export async function resizePhotos(
  contentFolder: string,
  publicFolder: string,
): Promise<{ written: number }> {
  if (!existsSync(contentFolder)) return { written: 0 };
  let written = 0;
  for (const name of readdirSync(contentFolder)
    .filter((n) => n.endsWith(".json"))
    .sort()) {
    const metadataFile = path.join(contentFolder, name);
    const { slug, width, height, download } = readMetadata(metadataFile);
    const image = path.join(contentFolder, `${slug}.jpg`);
    if (!existsSync(image)) {
      throw new Error(`${metadataFile}: no image ${image}`);
    }
    const actual = await sharp(image).metadata();
    if (actual.width !== width || actual.height !== height) {
      throw new Error(
        `${metadataFile}: records ${width} x ${height}, but the image is ${actual.width} x ${actual.height}`,
      );
    }
    for (const targetWidth of photoWidths(width)) {
      const output = path.join(publicFolder, photoPath(slug, targetWidth));
      if (isFresh(output, image)) continue;
      mkdirSync(path.dirname(output), { recursive: true });
      await sharp(image)
        .resize({ width: targetWidth })
        .webp({ quality: 80 })
        .toFile(output);
      written += 1;
    }
    const original = path.join(publicFolder, photoDownloadPath(slug));
    if (download && !isFresh(original, image)) {
      mkdirSync(path.dirname(original), { recursive: true });
      copyFileSync(image, original);
      written += 1;
    }
  }
  return { written };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { written } = await resizePhotos("content/photos", "public");
  console.log(`Photos: ${written} resized file(s) written to public/photos.`);
}
