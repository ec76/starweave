import { z } from "zod";

/** One content file as read from disk: its repository path and parsed JSON. */
export type ContentFile = { path: string; data: unknown };

/** Every content file, grouped by kind. */
export type ContentSource = {
  locations: ContentFile[];
  sermons: ContentFile[];
};

const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be lowercase words joined by -");

const locationSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1),
  city: z.string().min(1),
  state: z.string().min(1),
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
  recordings: z.array(recordingSchema).min(1),
});

export type Location = z.infer<typeof locationSchema>;
export type Recording = z.infer<typeof recordingSchema>;
export type Sermon = Omit<z.infer<typeof sermonSchema>, "location"> & {
  location: Location;
};

export type Catalogue = {
  /** Every Sermon, newest first. */
  sermons(): Sermon[];
  /** The Sermon with this slug, if there is one. */
  sermon(slug: string): Sermon | undefined;
  /** The Recording to show first: English if there is one, then by
   * platform preference (YouTube, then Vimeo, then Facebook). */
  primaryRecording(sermon: Sermon): Recording;
  /** Every Recording but the Primary one, in the same order of preference. */
  otherRecordings(sermon: Sermon): Recording[];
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
      for (const issue of result.error.issues) {
        const field = issue.path.join(".") || "(file)";
        problems.push(`${file.path}: ${field}: ${issue.message}`);
      }
    }
  }
  return parsed;
}

/** Anything with Recordings: a Sermon now, a Presentation later. */
type Recorded = { recordings: Recording[] };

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

  const locations = new Map(
    parseFiles(source.locations, locationSchema, problems).map(({ value }) => [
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
    sermons.push({ ...value, location });
  }

  if (problems.length > 0) throw new ContentError(problems);

  sermons.sort((a, b) => b.date.localeCompare(a.date));

  return {
    sermons: () => [...sermons],
    sermon: (slug) => sermons.find((sermon) => sermon.slug === slug),
    primaryRecording,
    otherRecordings,
  };
}
