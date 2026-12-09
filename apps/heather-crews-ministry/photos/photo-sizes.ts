/**
 * The responsive sizes of each photo. Static export has no image service, so
 * `operators/resize-photos.ts` writes these files into `public/photos/` before
 * every build, and pages name them in `srcset`. Both sides use this module,
 * which is why it imports nothing.
 */

/** The widths offered, in pixels, as long as the photo is wider. */
const standardWidths = [480, 800, 1200, 1600, 2400];

/** What sizing needs of a photo. */
export type PhotoSize = { slug: string; width: number; height: number };

/** The widths written for a photo: each standard width narrower than the
 * photo, then the photo's own width. Never larger than the photo. */
export function photoWidths(width: number): number[] {
  return [...standardWidths.filter((standard) => standard < width), width];
}

/** The public path of one resized file. */
export function photoPath(slug: string, width: number): string {
  return `/photos/${slug}-${width}.webp`;
}

/** The public path of a photo's original file, published unchanged for
 * photos offered for download (such as the Press Kit headshot). */
export function photoDownloadPath(slug: string): string {
  return `/photos/${slug}.jpg`;
}

/** The `src` (the largest file) and `srcset` of a photo. */
export function photoSources({ slug, width }: PhotoSize): {
  src: string;
  srcSet: string;
} {
  const widths = photoWidths(width);
  return {
    src: photoPath(slug, width),
    srcSet: widths.map((w) => `${photoPath(slug, w)} ${w}w`).join(", "),
  };
}
