import { z } from "zod";
import type { Coverage } from "./about";
import {
  parseFiles,
  parseSingleFile,
  slugSchema,
  type ContentFile,
} from "./content-files";
import type {
  Devotional,
  Interview,
  Presentation,
  Recording,
  Sermon,
} from "./preaching";
import type { Work } from "./works";

/** Heather's words, credited to where she said or wrote them. */

/** The kinds a Quote can come from. */
export const quoteSourceKinds = [
  "sermon",
  "presentation",
  "devotional",
  "interview",
  "work",
  "coverage",
] as const;
type QuoteSourceKind = (typeof quoteSourceKinds)[number];

/** Sources that are videos: a Quote from one names the Recording it was
 * heard in. */
const videoKinds: readonly QuoteSourceKind[] = [
  "sermon",
  "presentation",
  "devotional",
  "interview",
];

/** The longest Quote the homepage band is designed for, in words. */
export const maxQuoteWords = 45;

const quoteSchema = z
  .strictObject({
    slug: slugSchema,
    text: z
      .string()
      .trim()
      .min(1)
      .refine((text) => !/^["“'‘]|["”'’]$/.test(text), {
        message: "must not include the surrounding quotation marks",
      })
      .refine((text) => text.split(/\s+/).length <= maxQuoteWords, {
        message: `must be at most ${maxQuoteWords} words`,
      }),
    source: z.strictObject({
      kind: z.enum(quoteSourceKinds),
      slug: slugSchema,
    }),
    /** The Recording the words were heard in, by its video ID. */
    videoId: z.string().min(1).optional(),
    /** Where in that Recording the words begin. */
    startSeconds: z.number().int().positive().optional(),
  })
  .superRefine((quote, context) => {
    const isVideo = videoKinds.includes(quote.source.kind);
    if (isVideo && quote.videoId === undefined) {
      context.addIssue({
        code: "custom",
        path: ["videoId"],
        message: `is required for a Quote from a ${quote.source.kind}`,
      });
    }
    if (!isVideo && quote.videoId !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["videoId"],
        message: `is not allowed for a Quote from a ${quote.source.kind}`,
      });
    }
    if (quote.startSeconds !== undefined && quote.videoId === undefined) {
      context.addIssue({
        code: "custom",
        path: ["startSeconds"],
        message: "needs a videoId",
      });
    }
  });

const aboutQuoteSchema = z.strictObject({
  /** The Quote the About page features, by slug. */
  quote: slugSchema,
});

/** Where a Quote comes from, with the source itself. */
export type QuoteSource =
  | { kind: "sermon"; sermon: Sermon }
  | { kind: "presentation"; presentation: Presentation }
  | { kind: "devotional"; devotional: Devotional }
  | { kind: "interview"; interview: Interview }
  | { kind: "work"; work: Work }
  | { kind: "coverage"; coverage: Coverage };

export type Quote = {
  slug: string;
  text: string;
  source: QuoteSource;
  /** For a Quote from a video: the Recording, starting where the words do. */
  recording?: Recording;
};

/** Everything a Quote may come from, already parsed. */
export type QuoteSources = {
  sermons: Sermon[];
  presentations: Presentation[];
  devotionals: Devotional[];
  interviews: Interview[];
  works: Work[];
  coverage: Coverage[];
};

function findSource(
  { kind, slug }: { kind: QuoteSourceKind; slug: string },
  sources: QuoteSources,
): QuoteSource | undefined {
  const bySlug = <T extends { slug: string }>(items: T[]) =>
    items.find((item) => item.slug === slug);
  switch (kind) {
    case "sermon": {
      const sermon = bySlug(sources.sermons);
      return sermon && { kind, sermon };
    }
    case "presentation": {
      const presentation = bySlug(sources.presentations);
      return presentation && { kind, presentation };
    }
    case "devotional": {
      const devotional = bySlug(sources.devotionals);
      return devotional && { kind, devotional };
    }
    case "interview": {
      const interview = bySlug(sources.interviews);
      return interview && { kind, interview };
    }
    case "work": {
      const work = bySlug(sources.works);
      return work && { kind, work };
    }
    case "coverage": {
      const coverage = bySlug(sources.coverage);
      return coverage && { kind, coverage };
    }
  }
}

function recordingsOf(source: QuoteSource): Recording[] {
  switch (source.kind) {
    case "sermon":
      return source.sermon.recordings;
    case "presentation":
      return source.presentation.recordings;
    case "devotional":
      return [source.devotional.recording];
    case "interview":
      return source.interview.recordings;
    default:
      return [];
  }
}

/** Parses Quotes, in slug order, checking each names a source that exists
 * and, for a video, one of its Recordings. */
export function parseQuotes(
  files: ContentFile[],
  sources: QuoteSources,
  problems: string[],
): Quote[] {
  const quotes: Quote[] = [];
  for (const { path, value } of parseFiles(files, quoteSchema, problems)) {
    const source = findSource(value.source, sources);
    if (!source) {
      problems.push(
        `${path}: source.slug: no ${value.source.kind} has the slug "${value.source.slug}"`,
      );
      continue;
    }
    const quote: Quote = { slug: value.slug, text: value.text, source };
    if (value.videoId !== undefined) {
      const recording = recordingsOf(source).find(
        (recording) =>
          "videoId" in recording && recording.videoId === value.videoId,
      );
      if (!recording) {
        problems.push(
          `${path}: videoId: "${value.videoId}" is not a Recording of ${value.source.kind} "${value.source.slug}"`,
        );
        continue;
      }
      quote.recording =
        value.startSeconds === undefined
          ? recording
          : { ...recording, startSeconds: value.startSeconds };
    }
    quotes.push(quote);
  }
  return quotes.sort((a, b) => a.slug.localeCompare(b.slug));
}

/** The Quote the About page features, if the file names one. */
export function parseAboutQuote(
  file: ContentFile | undefined,
  quotes: Quote[],
  problems: string[],
): Quote | undefined {
  if (!file) return undefined;
  const value = parseSingleFile(file, aboutQuoteSchema, problems);
  if (!value) return undefined;
  const quote = quotes.find(({ slug }) => slug === value.quote);
  if (!quote) {
    problems.push(
      `${file.path}: quote: no Quote has the slug "${value.quote}"`,
    );
  }
  return quote;
}
