import { z } from "zod";
import {
  parseFiles,
  partialDateSchema,
  reportIssues,
  slugSchema,
  type ContentFile,
} from "./content-files";
import type { Photo } from "./about";
import type { Topic } from "./topic-filter";

/** Sermons, Presentations, Series, Devotionals and Interviews: what Watch lists, with
 * the Topics, Locations, Events and Recordings they refer to. */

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
const platformsByPreference = ["youtube", "vimeo", "facebook", "site"] as const;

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
    platform: z.literal("site"),
    videoId: slugSchema,
    ...recordingFields,
  }),
  z.object({
    platform: z.literal("youtube"),
    /** A Short with a curated 9:16 cover in public/videos. */
    portraitPoster: slugSchema.optional(),
    /** Also names the self-hosted still's file, so only ID characters. */
    videoId: z
      .string()
      .regex(/^[\w-]+$/, "must be a YouTube video ID, not an address"),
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

/** A Sermon is given at a Location; one preached online, such as over Zoom,
 * has an Event and no Location instead. */
const sermonSchema = z
  .object({
    slug: slugSchema,
    title: z.string().min(1),
    date: z.iso.date(),
    location: slugSchema.optional(),
    event: slugSchema.optional(),
    topics: z.array(slugSchema).default([]),
    /** Bible references the Sermon is based on, such as "Luke 17:11-19". */
    scripturePassages: z.array(z.string().min(1)).default([]),
    recordings: z.array(recordingSchema).min(1),
    /** A photo of this Sermon, by slug, shown beside its video. */
    photo: slugSchema.optional(),
  })
  .refine(
    (sermon) => sermon.location !== undefined || sermon.event !== undefined,
    {
      path: ["location"],
      message: "needs a Location, or an Event when the Sermon was online",
    },
  );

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

/** A Devotional has exactly one Recording and no Location. */
const devotionalSchema = z.strictObject({
  slug: slugSchema,
  title: z.string().min(1),
  date: z.iso.date(),
  recording: recordingSchema,
});

/** An Interview is hosted by someone else (its outlet), so it has no
 * Location or Topics, and its date may be partial like a Work's. */
const interviewSchema = z.strictObject({
  slug: slugSchema,
  title: z.string().min(1),
  date: partialDateSchema,
  outlet: z.string().min(1),
  recordings: z.array(recordingSchema).min(1),
});

export type Location = z.infer<typeof locationSchema>;
export type Event = z.infer<typeof eventSchema>;
export type Recording = z.infer<typeof recordingSchema>;
export type Sermon = Omit<
  z.infer<typeof sermonSchema>,
  "location" | "event" | "topics" | "photo"
> & {
  location?: Location;
  event?: Event;
  topics: Topic[];
  photo?: Photo;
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

export type Devotional = z.infer<typeof devotionalSchema>;
export type Interview = z.infer<typeof interviewSchema>;

/** Anything with Recordings: a Sermon or a Presentation. */
export type Recorded = { recordings: Recording[] };

/** Sermons, Presentations and Series, validated and cross-referenced. */
export type Preaching = {
  topics: Topic[];
  /** Newest first. */
  sermons: Sermon[];
  /** Newest first. */
  presentations: Presentation[];
  /** In title order. */
  allSeries: Series[];
  seriesPlace(part: Pick<SeriesPart, "kind" | "slug">): SeriesPlace | undefined;
};

/** The Topics, Locations and Events that Sermons and Presentations refer to
 * by slug, with the Topic list's path for problem messages. */
type References = {
  topicsPath: string;
  topicsBySlug: Map<string, Topic>;
  locations: Map<string, Location>;
  events: Map<string, Event>;
};

/** Parses Topics, Locations, Events, Sermons, Presentations and Series, in
 * that order, collecting problems. A Sermon's photo is looked up in
 * `photosBySlug`. */
export function parsePreaching(
  source: {
    topics: ContentFile;
    locations: ContentFile[];
    events: ContentFile[];
    sermons: ContentFile[];
    presentations: ContentFile[];
    series: ContentFile[];
  },
  problems: string[],
  photosBySlug: ReadonlyMap<string, Photo> = new Map(),
): Preaching {
  const topics = parseTopics(source.topics, problems);
  const references: References = {
    topicsPath: source.topics.path,
    topicsBySlug: new Map(topics.map((topic) => [topic.slug, topic])),
    locations: bySlug(parseFiles(source.locations, locationSchema, problems)),
    events: bySlug(parseFiles(source.events, eventSchema, problems)),
  };

  const sermons: Sermon[] = [];
  for (const { path, value } of parseFiles(
    source.sermons,
    sermonSchema,
    problems,
  )) {
    const location = resolveLocation(
      path,
      value.location,
      references,
      problems,
    );
    if (value.location !== undefined && !location) continue;
    const topics = resolveTopics(path, value.topics, references, problems);
    const event = resolveEvent(path, value.event, references, problems);
    const { photo: photoSlug, ...sermon } = value;
    const photo =
      photoSlug === undefined ? undefined : photosBySlug.get(photoSlug);
    if (photoSlug !== undefined && !photo) {
      problems.push(`${path}: photo: no photo has the slug "${photoSlug}"`);
      continue;
    }
    sermons.push({ ...sermon, location, event, topics, photo });
  }

  const presentations: Presentation[] = [];
  for (const { path, value } of parseFiles(
    source.presentations,
    presentationSchema,
    problems,
  )) {
    const location = resolveLocation(
      path,
      value.location,
      references,
      problems,
    );
    const event = resolveEvent(path, value.event, references, problems);
    const topics = resolveTopics(path, value.topics, references, problems);
    presentations.push({ ...value, location, event, topics });
  }

  const { allSeries, seriesPlace } = parseSeries(
    source.series,
    sermons,
    presentations,
    problems,
  );

  sermons.sort(newestFirst);
  presentations.sort(newestFirst);
  allSeries.sort((a, b) => a.title.localeCompare(b.title));
  return { topics, sermons, presentations, allSeries, seriesPlace };
}

/** Parses Devotionals, newest first. */
export function parseDevotionals(
  files: ContentFile[],
  problems: string[],
): Devotional[] {
  return parseFiles(files, devotionalSchema, problems)
    .map(({ value }) => value)
    .sort(newestFirst);
}

/** Parses Interviews, newest first. */
export function parseInterviews(
  files: ContentFile[],
  problems: string[],
): Interview[] {
  return parseFiles(files, interviewSchema, problems)
    .map(({ value }) => value)
    .sort(newestFirst);
}

function parseSeries(
  files: ContentFile[],
  sermons: Sermon[],
  presentations: Presentation[],
  problems: string[],
): Pick<Preaching, "allSeries" | "seriesPlace"> {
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
  for (const { path, value } of parseFiles(files, seriesSchema, problems)) {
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
  return { allSeries, seriesPlace: (part) => places.get(placeKey(part)) };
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

function bySlug<T extends { slug: string }>(
  files: { value: T }[],
): Map<string, T> {
  return new Map(files.map(({ value }) => [value.slug, value]));
}

/** The Location a Sermon or Presentation names; undefined, with a problem
 * reported, when no Location has that slug. */
function resolveLocation(
  path: string,
  slug: string | undefined,
  { locations }: References,
  problems: string[],
): Location | undefined {
  if (slug === undefined) return undefined;
  const location = locations.get(slug);
  if (!location) {
    problems.push(`${path}: location: no Location has the slug "${slug}"`);
  }
  return location;
}

/** The Event a Sermon or Presentation names; undefined, with a problem
 * reported, when no Event has that slug. */
function resolveEvent(
  path: string,
  slug: string | undefined,
  { events }: References,
  problems: string[],
): Event | undefined {
  if (slug === undefined) return undefined;
  const event = events.get(slug);
  if (!event) {
    problems.push(`${path}: event: no Event has the slug "${slug}"`);
  }
  return event;
}

/** The Topics a Sermon or Presentation names, reporting any not in the
 * Topic list. */
function resolveTopics(
  path: string,
  slugs: string[],
  { topicsBySlug, topicsPath }: References,
  problems: string[],
): Topic[] {
  return slugs.flatMap((slug, index) => {
    const topic = topicsBySlug.get(slug);
    if (topic) return [topic];
    problems.push(
      `${path}: topics.${index}: "${slug}" is not in the Topic list (${topicsPath})`,
    );
    return [];
  });
}

/** Newest first by ISO date. */
export function newestFirst(a: { date: string }, b: { date: string }): number {
  return b.date.localeCompare(a.date);
}

/** "His label said: thankful!" and "His Label Said Thankful" both become
 * "his label said thankful"; apostrophes are dropped so "God's" matches
 * "Gods". */
export function sermonTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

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

export function primaryRecording(recorded: Recorded): Recording {
  const [primary] = recordingsByPreference(recorded);
  if (!primary) throw new Error("Every Recorded work has a Recording");
  return primary;
}

export function otherRecordings(recorded: Recorded): Recording[] {
  return recordingsByPreference(recorded).slice(1);
}
