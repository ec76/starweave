import { z } from "zod";
import { filterByTopic, type Topic } from "./topic-filter";

export type { Topic } from "./topic-filter";

/** One content file as read from disk: its repository path and parsed JSON. */
export type ContentFile = { path: string; data: unknown };

/** A plain text content file (a republished Work's Markdown), as read from
 * disk: its repository path and text. */
export type TextFile = { path: string; text: string };

/** Every content file, grouped by kind. */
export type ContentSource = {
  /** The one file listing every Topic, in display order. */
  topics: ContentFile;
  locations: ContentFile[];
  events: ContentFile[];
  sermons: ContentFile[];
  works: ContentFile[];
  /** The Markdown files that republished Works name, from the same folder. */
  workTexts: TextFile[];
  devotionals: ContentFile[];
  presentations: ContentFile[];
  series: ContentFile[];
  photos: ContentFile[];
  positions: ContentFile[];
  coverage: ContentFile[];
  /** The approved copy's Markdown files, such as `content/copy/long-bio.md`. */
  copyTexts: TextFile[];
  /** The About page's pull quote, naming the Coverage it comes from. */
  pullQuote?: ContentFile;
  /** The Sermons the Invite page highlights: a list of Sermon slugs. */
  highlightedSermons?: ContentFile;
};

const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be lowercase words joined by -");

const topicSchema = z.object({ slug: slugSchema, name: z.string().min(1) });

const locationSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1),
  city: z.string().min(1),
  state: z.string().min(1),
});

/** A named gathering, such as a camp meeting, defined once and referred to
 * by slug from each Sermon given there. */
const eventSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1),
});

/** Platforms a Recording may be hosted on, most preferred first. */
const platformsByPreference = ["youtube", "vimeo", "facebook"] as const;

/** The language a Primary Recording is chosen in when the Sermon has one. */
const primaryLanguage = "en";

/** Fields every Recording has, whatever its platform. Sermons and
 * Presentations share the Recording schema. */
const recordingFields = {
  /** BCP 47 language tag, such as "en", "es" or "pt". */
  language: z.string().min(2),
  /** Where the sermon starts in a full-service Recording, in seconds. */
  startSeconds: z.number().int().positive().optional(),
};

export const recordingSchema = z.discriminatedUnion("platform", [
  z.object({
    platform: z.literal("youtube"),
    videoId: z.string().min(1),
    ...recordingFields,
  }),
  z.object({
    platform: z.literal("vimeo"),
    videoId: z.string().regex(/^\d+$/, "must be a numeric Vimeo ID"),
    ...recordingFields,
  }),
  z.object({
    /** Facebook has no stable video ID, so the Recording keeps the video's
     * address on facebook.com. */
    platform: z.literal("facebook"),
    url: z.url({ protocol: /^https$/, hostname: /^(www\.)?facebook\.com$/ }),
    ...recordingFields,
  }),
]);

export type Platform = (typeof platformsByPreference)[number];

const sermonSchema = z.object({
  slug: slugSchema,
  title: z.string().min(1),
  date: z.iso.date(),
  location: slugSchema,
  event: slugSchema.optional(),
  topics: z.array(slugSchema).default([]),
  /** Bible references the Sermon is based on, such as "Luke 17:11-19". */
  scripturePassages: z.array(z.string().min(1)).default([]),
  recordings: z.array(recordingSchema).min(1),
});

/** A Presentation (a training, seminar or workshop) may name a Location and
 * an Event, and needs neither. Otherwise it follows a Sermon's rules. */
const presentationSchema = z.object({
  slug: slugSchema,
  title: z.string().min(1),
  date: z.iso.date(),
  location: slugSchema.optional(),
  event: slugSchema.optional(),
  topics: z.array(slugSchema).default([]),
  recordings: z.array(recordingSchema).min(1),
});

/** A Series lists its parts in order by slug: each the slug of a Sermon or
 * a Presentation. A part belongs to at most one Series. */
const seriesSchema = z.object({
  slug: slugSchema,
  title: z.string().min(1),
  parts: z.array(slugSchema).min(1),
});

/** The groups of the Read page, in the order they are shown. */
export const workGroups = ["writing", "dissertation", "interviews"] as const;
export type WorkGroup = (typeof workGroups)[number];

/** A Work's date: a year, a year and month, or a full ISO date. */
const workDateSchema = z
  .string()
  .regex(
    /^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/,
    "must be YYYY, YYYY-MM or YYYY-MM-DD",
  );

const markdownFileSchema = z
  .string()
  .regex(/^[a-z0-9-]+\.md$/, "must name a .md file in the same folder");

/** A Work either links to an external source (url and outlet) or carries its
 * own text (a Markdown file beside its JSON), never both. */
const workSchema = z
  .object({
    slug: slugSchema,
    title: z.string().min(1),
    group: z.enum(workGroups),
    date: workDateSchema,
    outlet: z.string().min(1).optional(),
    url: z.url({ protocol: /^https?$/ }).optional(),
    text: markdownFileSchema.optional(),
  })
  .superRefine((work, context) => {
    if ((work.url === undefined) === (work.text === undefined)) {
      context.addIssue({
        code: "custom",
        path: [],
        message:
          "needs exactly one of url (an external Work) or text (a republished Work)",
      });
    } else if (work.url !== undefined && work.outlet === undefined) {
      context.addIssue({
        code: "custom",
        path: ["outlet"],
        message: "an external Work names the outlet that published it",
      });
    }
  });
/** A Devotional has exactly one Recording and no Location. */
const devotionalSchema = z.strictObject({
  slug: slugSchema,
  title: z.string().min(1),
  date: z.iso.date(),
  recording: recordingSchema,
});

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
  date: workDateSchema,
  url: z.url({ protocol: /^https?$/ }),
});

const pullQuoteSchema = z.strictObject({
  text: z.string().min(1),
  /** The Coverage the quote comes from, by slug. */
  coverage: slugSchema,
});

/** The Invite page's highlighted Sermons, by slug, in the order shown. */
const highlightedSermonsSchema = z.array(slugSchema);

/** The pieces of approved copy, each a Markdown file in `content/copy/`. */
export type CopyName = "ministry-vision" | "short-bio" | "long-bio";
const copyFolder = "content/copy";

export type Location = z.infer<typeof locationSchema>;
export type Event = z.infer<typeof eventSchema>;
export type Recording = z.infer<typeof recordingSchema>;
export type Sermon = Omit<
  z.infer<typeof sermonSchema>,
  "location" | "event" | "topics"
> & {
  location: Location;
  event?: Event;
  topics: Topic[];
};

export type Presentation = Omit<
  z.infer<typeof presentationSchema>,
  "location" | "event" | "topics"
> & {
  location?: Location;
  event?: Event;
  topics: Topic[];
};

/** A part of a Series: a Sermon or a Presentation. */
export type SeriesPart =
  ({ kind: "sermon" } & Sermon) | ({ kind: "presentation" } & Presentation);

export type Series = {
  slug: string;
  title: string;
  /** The parts in the order they were given. */
  parts: SeriesPart[];
};

/** Where a part stands in its Series. */
export type SeriesPlace = {
  series: Series;
  /** The part's number in the Series, from 1. */
  number: number;
  previous?: SeriesPart;
  next?: SeriesPart;
};

/** Where a Work is read: at its original source, or on this site. */
export type WorkSource =
  | { kind: "external"; url: string; outlet: string }
  | { kind: "republished"; markdown: string; outlet?: string };

export type Work = {
  slug: string;
  title: string;
  group: WorkGroup;
  date: string;
  source: WorkSource;
};

export type Devotional = z.infer<typeof devotionalSchema>;

export type Photo = z.infer<typeof photoSchema>;
export type Position = Omit<z.infer<typeof positionSchema>, "photo"> & {
  photo?: Photo;
};
export type Coverage = z.infer<typeof coverageSchema>;
export type PullQuote = { text: string; source: Coverage };

/** Anything listed on Watch. Devotionals carry no Topics, so a Topic
 * filter leaves them out. */
export type WatchItem =
  | ({ kind: "sermon" } & Sermon)
  | ({ kind: "presentation" } & Presentation)
  | ({ kind: "devotional"; topics: Topic[] } & Devotional);

export type Catalogue = {
  /** Every Sermon, newest first. */
  sermons(): Sermon[];
  /** The Sermon with this slug, if there is one. */
  sermon(slug: string): Sermon | undefined;
  /** Every Presentation, newest first. */
  presentations(): Presentation[];
  /** The Presentation with this slug, if there is one. */
  presentation(slug: string): Presentation | undefined;
  /** Every Series, in title order. */
  allSeries(): Series[];
  /** The Series with this slug, if there is one. */
  series(slug: string): Series | undefined;
  /** The Series a Sermon or Presentation is part of, with its number and
   * the parts before and after it; undefined when it is in none. */
  seriesPlace(part: Pick<SeriesPart, "kind" | "slug">): SeriesPlace | undefined;
  /** Every Devotional, newest first. */
  devotionals(): Devotional[];
  /** Every Topic in the curated list, in its order. */
  topics(): Topic[];
  /** Everything listed on Watch, newest first; only the items with the
   * given Topic when one is given. */
  watchItems(topicSlug?: string): WatchItem[];
  /** Other Sermons with the same title (ignoring case, punctuation and
   * spacing), newest first: the same Sermon preached elsewhere. */
  alsoPreachedAt(sermon: Sermon): Sermon[];
  /** The Recording to show first: English if there is one, then by
   * platform preference (YouTube, then Vimeo, then Facebook). */
  primaryRecording(recorded: Recorded): Recording;
  /** Every Work, newest first. */
  works(): Work[];
  /** The Works of each group that has any, in Read page order, newest first. */
  worksByGroup(): { group: WorkGroup; works: Work[] }[];
  /** The Work with this slug, if there is one. */
  work(slug: string): Work | undefined;
  /** Every Recording but the Primary one, in the same order of preference. */
  otherRecordings(recorded: Recorded): Recording[];
  /** The photo with this slug, if there is one. */
  photo(slug: string): Photo | undefined;
  /** Every photo. */
  photos(): Photo[];
  /** Positions grouped into ministry then service roles, leaving out a kind
   * with none. Newest first: current Positions, then by end year (a missing
   * end counts as the start year), then the later start (a missing start
   * counts as the end year); Positions with no known years last, in content
   * order. */
  positionsByKind(): { kind: PositionKind; positions: Position[] }[];
  /** Every Coverage item, newest first. */
  coverage(): Coverage[];
  /** The About page's pull quote with its source, if there is one. */
  pullQuote(): PullQuote | undefined;
  /** A piece of approved copy as Markdown. Throws, naming the file, if it is
   * missing. */
  copy(name: CopyName): string;
  /** The Events and Locations of Heather's Sermons and Presentations, each
   * once, by name. */
  spokenAt(): { events: Event[]; locations: Location[] };
  /** The Topics of Heather's Sermons and Presentations, in Topic list
   * order. */
  speakingTopics(): Topic[];
  /** The Sermons the Invite page highlights, in the order listed. */
  highlightedSermons(): Sermon[];
};

/** Invalid content. The message lists every problem, one per line, each
 * starting with the file it was found in. */
export class ContentError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid content:\n${problems.map((p) => `  ${p}`).join("\n")}`);
    this.name = "ContentError";
  }
}

/** A content file that passed validation, with the path it came from. */
type ParsedFile<T> = { path: string; value: T };

/** Validates each file against its kind's schema and checks that slugs are
 * unique within the kind. Problems are collected rather than thrown so one
 * build reports every mistake. */
function parseFiles<T extends { slug: string }>(
  files: ContentFile[],
  schema: z.ZodType<T>,
  problems: string[],
): ParsedFile<T>[] {
  const parsed: ParsedFile<T>[] = [];
  const pathsBySlug = new Map<string, string>();
  for (const file of files) {
    const result = schema.safeParse(file.data);
    if (result.success) {
      const { slug } = result.data;
      const earlier = pathsBySlug.get(slug);
      if (earlier) {
        problems.push(
          `${file.path}: slug: "${slug}" is already used by ${earlier}`,
        );
        continue;
      }
      pathsBySlug.set(slug, file.path);
      parsed.push({ path: file.path, value: result.data });
    } else {
      reportIssues(file.path, result.error, problems);
    }
  }
  return parsed;
}

/** Reports problems in the format parseFiles does. */
function reportIssues(path: string, error: z.ZodError, problems: string[]) {
  for (const issue of error.issues) {
    const field = issue.path.join(".") || "(file)";
    problems.push(`${path}: ${field}: ${issue.message}`);
  }
}

/** The curated Topic list: one file holding an array of Topics. */
function parseTopics(file: ContentFile, problems: string[]): Topic[] {
  const result = z.array(topicSchema).safeParse(file.data);
  if (!result.success) {
    reportIssues(file.path, result.error, problems);
    return [];
  }
  const seen = new Set<string>();
  for (const [index, { slug }] of result.data.entries()) {
    if (seen.has(slug)) {
      problems.push(`${file.path}: ${index}.slug: "${slug}" is listed twice`);
    }
    seen.add(slug);
  }
  return result.data;
}

/** "His label said: thankful!" and "His Label Said Thankful" both become
 * "his label said thankful"; apostrophes are dropped so "God's" matches
 * "Gods". */
function sermonTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Anything with Recordings: a Sermon or a Presentation. */
export type Recorded = { recordings: Recording[] };

/** Recordings in the order they are offered: English first, then by
 * platform preference. The sort is stable, so ties keep the content order. */
function recordingsByPreference({ recordings }: Recorded): Recording[] {
  const languageRank = (recording: Recording) =>
    recording.language === primaryLanguage ? 0 : 1;
  const platformRank = (recording: Recording) =>
    platformsByPreference.indexOf(recording.platform);
  return [...recordings].sort(
    (a, b) =>
      languageRank(a) - languageRank(b) || platformRank(a) - platformRank(b),
  );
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

function primaryRecording(recorded: Recorded): Recording {
  const [primary] = recordingsByPreference(recorded);
  if (!primary) throw new Error("Every Recorded work has a Recording");
  return primary;
}

function otherRecordings(recorded: Recorded): Recording[] {
  return recordingsByPreference(recorded).slice(1);
}

export function createCatalogue(source: ContentSource): Catalogue {
  const problems: string[] = [];

  const topics = parseTopics(source.topics, problems);
  const topicsBySlug = new Map(topics.map((topic) => [topic.slug, topic]));

  const locations = new Map(
    parseFiles(source.locations, locationSchema, problems).map(({ value }) => [
      value.slug,
      value,
    ]),
  );

  const events = new Map(
    parseFiles(source.events, eventSchema, problems).map(({ value }) => [
      value.slug,
      value,
    ]),
  );

  const sermons: Sermon[] = [];
  for (const { path, value } of parseFiles(
    source.sermons,
    sermonSchema,
    problems,
  )) {
    const location = locations.get(value.location);
    if (!location) {
      problems.push(
        `${path}: location: no Location has the slug "${value.location}"`,
      );
      continue;
    }
    const sermonTopics = value.topics.flatMap((slug, index) => {
      const topic = topicsBySlug.get(slug);
      if (topic) return [topic];
      problems.push(
        `${path}: topics.${index}: "${slug}" is not in the Topic list (${source.topics.path})`,
      );
      return [];
    });
    const event =
      value.event === undefined ? undefined : events.get(value.event);
    if (value.event !== undefined && !event) {
      problems.push(`${path}: event: no Event has the slug "${value.event}"`);
    }
    sermons.push({ ...value, location, event, topics: sermonTopics });
  }

  const presentations: Presentation[] = [];
  for (const { path, value } of parseFiles(
    source.presentations,
    presentationSchema,
    problems,
  )) {
    const location =
      value.location === undefined ? undefined : locations.get(value.location);
    if (value.location !== undefined && !location) {
      problems.push(
        `${path}: location: no Location has the slug "${value.location}"`,
      );
    }
    const event =
      value.event === undefined ? undefined : events.get(value.event);
    if (value.event !== undefined && !event) {
      problems.push(`${path}: event: no Event has the slug "${value.event}"`);
    }
    const presentationTopics = value.topics.flatMap((slug, index) => {
      const topic = topicsBySlug.get(slug);
      if (topic) return [topic];
      problems.push(
        `${path}: topics.${index}: "${slug}" is not in the Topic list (${source.topics.path})`,
      );
      return [];
    });
    presentations.push({
      ...value,
      location,
      event,
      topics: presentationTopics,
    });
  }

  const partsBySlug = new Map<string, SeriesPart[]>();
  for (const part of [
    ...sermons.map((sermon) => ({ kind: "sermon" as const, ...sermon })),
    ...presentations.map((presentation) => ({
      kind: "presentation" as const,
      ...presentation,
    })),
  ]) {
    partsBySlug.set(part.slug, [...(partsBySlug.get(part.slug) ?? []), part]);
  }
  const allSeries: Series[] = [];
  const places = new Map<string, SeriesPlace>();
  const seriesPathByPart = new Map<string, string>();
  const placeKey = ({ kind, slug }: Pick<SeriesPart, "kind" | "slug">) =>
    `${kind}/${slug}`;
  for (const { path, value } of parseFiles(
    source.series,
    seriesSchema,
    problems,
  )) {
    const parts = value.parts.flatMap((slug, index) => {
      const matches = partsBySlug.get(slug) ?? [];
      const [part] = matches;
      if (!part) {
        problems.push(
          `${path}: parts.${index}: no Sermon or Presentation has the slug "${slug}"`,
        );
        return [];
      }
      if (matches.length > 1) {
        problems.push(
          `${path}: parts.${index}: both a Sermon and a Presentation have the slug "${slug}"`,
        );
        return [];
      }
      const earlier = seriesPathByPart.get(placeKey(part));
      if (earlier) {
        problems.push(
          `${path}: parts.${index}: "${slug}" is already a part of ${earlier}`,
        );
        return [];
      }
      seriesPathByPart.set(placeKey(part), path);
      return [part];
    });
    const series = { slug: value.slug, title: value.title, parts };
    allSeries.push(series);
    parts.forEach((part, index) =>
      places.set(placeKey(part), {
        series,
        number: index + 1,
        previous: parts[index - 1],
        next: parts[index + 1],
      }),
    );
  }

  const textsByPath = new Map(
    source.workTexts.map(({ path, text }) => [path, text]),
  );
  const works: Work[] = [];
  for (const { path, value } of parseFiles(
    source.works,
    workSchema,
    problems,
  )) {
    const { url, outlet, text, ...work } = value;
    if (url !== undefined && outlet !== undefined) {
      works.push({ ...work, source: { kind: "external", url, outlet } });
      continue;
    }
    if (text === undefined) continue;
    const textPath = `${path.slice(0, path.lastIndexOf("/") + 1)}${text}`;
    const markdown = textsByPath.get(textPath);
    if (markdown === undefined) {
      problems.push(`${path}: text: no file ${textPath}`);
      continue;
    }
    works.push({ ...work, source: { kind: "republished", markdown, outlet } });
  }
  const devotionals = parseFiles(
    source.devotionals,
    devotionalSchema,
    problems,
  ).map(({ value }) => value);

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
    const { path, data } = source.pullQuote;
    const result = pullQuoteSchema.safeParse(data);
    if (!result.success) {
      reportIssues(path, result.error, problems);
    } else {
      const { text, coverage: coverageSlug } = result.data;
      const quoteSource = coverage.find(({ slug }) => slug === coverageSlug);
      if (quoteSource) {
        pullQuote = { text, source: quoteSource };
      } else {
        problems.push(
          `${path}: coverage: no Coverage has the slug "${coverageSlug}"`,
        );
      }
    }
  }

  const highlightedSermons: Sermon[] = [];
  if (source.highlightedSermons) {
    const { path, data } = source.highlightedSermons;
    const result = highlightedSermonsSchema.safeParse(data);
    if (!result.success) {
      reportIssues(path, result.error, problems);
    } else {
      result.data.forEach((slug, index) => {
        const sermon = sermons.find((candidate) => candidate.slug === slug);
        if (sermon) highlightedSermons.push(sermon);
        else
          problems.push(`${path}: ${index}: no Sermon has the slug "${slug}"`);
      });
    }
  }

  const copyByPath = new Map(
    source.copyTexts.map(({ path, text }) => [path, text]),
  );

  if (problems.length > 0) throw new ContentError(problems);

  sermons.sort((a, b) => b.date.localeCompare(a.date));
  works.sort((a, b) => b.date.localeCompare(a.date));
  devotionals.sort((a, b) => b.date.localeCompare(a.date));
  presentations.sort((a, b) => b.date.localeCompare(a.date));
  allSeries.sort((a, b) => a.title.localeCompare(b.title));
  positions.sort(byRecency);
  coverage.sort((a, b) => b.date.localeCompare(a.date));

  const spoken = [...sermons, ...presentations];
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name);
  const distinct = <T extends { slug: string }>(items: (T | undefined)[]) => [
    ...new Map(
      items.flatMap((item) => (item ? [[item.slug, item] as const] : [])),
    ).values(),
  ];
  const spokenAt = {
    events: distinct(spoken.map(({ event }) => event)).sort(byName),
    locations: distinct(spoken.map(({ location }) => location)).sort(byName),
  };
  const speakingTopicSlugs = new Set(
    spoken.flatMap(({ topics }) => topics.map(({ slug }) => slug)),
  );

  return {
    sermons: () => [...sermons],
    sermon: (slug) => sermons.find((sermon) => sermon.slug === slug),
    presentations: () => [...presentations],
    presentation: (slug) =>
      presentations.find((presentation) => presentation.slug === slug),
    allSeries: () => [...allSeries],
    series: (slug) => allSeries.find((series) => series.slug === slug),
    seriesPlace: (part) => places.get(placeKey(part)),
    devotionals: () => [...devotionals],
    topics: () => [...topics],
    watchItems: (topicSlug) =>
      filterByTopic<WatchItem>(
        [
          ...sermons.map((sermon) => ({ kind: "sermon" as const, ...sermon })),
          ...presentations.map((presentation) => ({
            kind: "presentation" as const,
            ...presentation,
          })),
          ...devotionals.map((devotional) => ({
            kind: "devotional" as const,
            ...devotional,
            topics: [],
          })),
        ].sort((a, b) => b.date.localeCompare(a.date)),
        topicSlug,
      ),
    alsoPreachedAt: ({ slug, title }) =>
      sermons.filter(
        (other) =>
          other.slug !== slug &&
          sermonTitleKey(other.title) === sermonTitleKey(title),
      ),
    primaryRecording,
    works: () => [...works],
    worksByGroup: () =>
      workGroups
        .map((group) => ({
          group,
          works: works.filter((work) => work.group === group),
        }))
        .filter(({ works }) => works.length > 0),
    work: (slug) => works.find((work) => work.slug === slug),
    otherRecordings,
    photo: (slug) => photosBySlug.get(slug),
    photos: () => [...photos],
    positionsByKind: () =>
      positionKinds
        .map((kind) => ({
          kind,
          positions: positions.filter((position) => position.kind === kind),
        }))
        .filter(({ positions }) => positions.length > 0),
    coverage: () => [...coverage],
    pullQuote: () => pullQuote,
    spokenAt: () => ({
      events: [...spokenAt.events],
      locations: [...spokenAt.locations],
    }),
    speakingTopics: () =>
      topics.filter(({ slug }) => speakingTopicSlugs.has(slug)),
    highlightedSermons: () => [...highlightedSermons],
    copy: (name) => {
      const path = `${copyFolder}/${name}.md`;
      const text = copyByPath.get(path);
      if (text === undefined) {
        throw new ContentError([`${path}: approved copy is missing`]);
      }
      return text;
    },
  };
}
