import { z } from "zod";
import {
  ContentError,
  parseFiles,
  parseSingleFile,
  partialDateSchema,
  slugSchema,
  type ContentFile,
  type TextFile,
} from "./content-files";

/** What the About page shows: photos, Positions, Coverage, the pull quote
 * and the approved copy. */

/** A photo's metadata. The image itself is `<slug>.jpg` beside it, resized
 * at build time; width and height are the image's own. */
const photoSchema = z.strictObject({
  slug: slugSchema,
  /** Alternative text: required, so a photo without it fails the build. */
  alt: z
    .string({ error: "needs alternative text describing the photo" })
    .trim()
    .min(1, "needs alternative text describing the photo"),
  /** The photographer, where known. */
  credit: z.string().min(1).optional(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Offers the original file for download, such as a Press Kit headshot. */
  download: z.boolean().optional(),
});

/** The kinds of Position, in the order the About page shows them. */
export const positionKinds = ["ministry", "service"] as const;
export type PositionKind = (typeof positionKinds)[number];

const yearSchema = z.number().int().min(1900).max(2100);

/** A role Heather held. Years are given where known; a current Position has
 * no end year. */
const positionSchema = z
  .strictObject({
    slug: slugSchema,
    organization: z.string().min(1),
    district: z.string().min(1).optional(),
    role: z.string().min(1),
    kind: z.enum(positionKinds),
    startYear: yearSchema.optional(),
    endYear: yearSchema.optional(),
    current: z.boolean().optional(),
    /** A photo from this Position, by slug. */
    photo: slugSchema.optional(),
  })
  .superRefine((position, context) => {
    if (position.current && position.endYear !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["endYear"],
        message: "a current Position has no end year",
      });
    } else if (
      position.startYear !== undefined &&
      position.endYear !== undefined &&
      position.endYear < position.startYear
    ) {
      context.addIssue({
        code: "custom",
        path: ["endYear"],
        message: "must not be before startYear",
      });
    }
  });

/** Something others published about Heather. */
const coverageSchema = z.strictObject({
  slug: slugSchema,
  title: z.string().min(1),
  outlet: z.string().min(1),
  date: partialDateSchema,
  url: z.url({ protocol: /^https?$/ }),
});

const pullQuoteSchema = z.strictObject({
  text: z.string().min(1),
  /** The Coverage the quote comes from, by slug. */
  coverage: slugSchema,
});

/** The pieces of approved copy, each a Markdown file in `content/copy/`. */
export type CopyName = "ministry-vision" | "short-bio" | "long-bio";
const copyFolder = "content/copy";

export type Photo = z.infer<typeof photoSchema>;
export type Position = Omit<z.infer<typeof positionSchema>, "photo"> & {
  photo?: Photo;
};
export type Coverage = z.infer<typeof coverageSchema>;
export type PullQuote = { text: string; source: Coverage };

export type About = {
  photos: Photo[];
  photosBySlug: Map<string, Photo>;
  /** Newest first (see byRecency). */
  positions: Position[];
  /** Newest first. */
  coverage: Coverage[];
  pullQuote?: PullQuote;
};

/** Parses photos, Positions, Coverage and the pull quote, in that order,
 * collecting problems. */
export function parseAbout(
  source: {
    photos: ContentFile[];
    positions: ContentFile[];
    coverage: ContentFile[];
    pullQuote?: ContentFile;
  },
  problems: string[],
): About {
  const photos = parseFiles(source.photos, photoSchema, problems).map(
    ({ value }) => value,
  );
  const photosBySlug = new Map(photos.map((photo) => [photo.slug, photo]));

  const positions: Position[] = [];
  for (const { path, value } of parseFiles(
    source.positions,
    positionSchema,
    problems,
  )) {
    const { photo: photoSlug, ...position } = value;
    if (photoSlug === undefined) {
      positions.push(position);
      continue;
    }
    const photo = photosBySlug.get(photoSlug);
    if (!photo) {
      problems.push(`${path}: photo: no photo has the slug "${photoSlug}"`);
      continue;
    }
    positions.push({ ...position, photo });
  }

  const coverage = parseFiles(source.coverage, coverageSchema, problems).map(
    ({ value }) => value,
  );

  let pullQuote: PullQuote | undefined;
  if (source.pullQuote) {
    const { path } = source.pullQuote;
    const quote = parseSingleFile(source.pullQuote, pullQuoteSchema, problems);
    const quoteSource =
      quote && coverage.find(({ slug }) => slug === quote.coverage);
    if (quote && quoteSource) {
      pullQuote = { text: quote.text, source: quoteSource };
    } else if (quote) {
      problems.push(
        `${path}: coverage: no Coverage has the slug "${quote.coverage}"`,
      );
    }
  }

  positions.sort(byRecency);
  coverage.sort((a, b) => b.date.localeCompare(a.date));
  return { photos, photosBySlug, positions, coverage, pullQuote };
}

/** Reads a piece of approved copy from the copy files. Throws, naming the
 * file, if it is missing. */
export function copyReader(copyTexts: TextFile[]): (name: CopyName) => string {
  const copyByPath = new Map(copyTexts.map(({ path, text }) => [path, text]));
  return (name) => {
    const path = `${copyFolder}/${name}.md`;
    const text = copyByPath.get(path);
    if (text === undefined) {
      throw new ContentError([`${path}: approved copy is missing`]);
    }
    return text;
  };
}

/** How recent a Position is, for sorting, as [end, start] where higher is
 * newer; null when no year is known. */
function positionRecency({
  startYear,
  endYear,
  current,
}: Position): [number, number] | null {
  if (current) return [Infinity, startYear ?? Infinity];
  const end = endYear ?? startYear;
  if (end === undefined) return null;
  return [end, startYear ?? end];
}

/** Newest first, unknown years last. The sort is stable, so ties and
 * unknowns keep content order. */
function byRecency(a: Position, b: Position): number {
  const ra = positionRecency(a);
  const rb = positionRecency(b);
  if (!ra || !rb) return (ra ? 0 : 1) - (rb ? 0 : 1);
  return rb[0] - ra[0] || rb[1] - ra[1];
}
