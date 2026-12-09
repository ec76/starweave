import { z } from "zod";

/** One content file as read from disk: its repository path and parsed JSON. */
export type ContentFile = { path: string; data: unknown };

/** Every content file, grouped by kind. */
export type ContentSource = {
  locations: ContentFile[];
  sermons: ContentFile[];
  devotionals: ContentFile[];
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
const platformsByPreference = ["youtube"] as const;

/** The language a Primary Recording is chosen in when the Sermon has one. */
const primaryLanguage = "en";

const recordingSchema = z.object({
  platform: z.enum(platformsByPreference),
  videoId: z.string().min(1),
  language: z.string().min(2),
});

const sermonSchema = z.object({
  slug: slugSchema,
  title: z.string().min(1),
  date: z.iso.date(),
  location: slugSchema,
  recordings: z.array(recordingSchema).min(1),
});

/** A Devotional has exactly one Recording and no Location. */
const devotionalSchema = z.strictObject({
  slug: slugSchema,
  title: z.string().min(1),
  date: z.iso.date(),
  recording: recordingSchema,
});

export type Location = z.infer<typeof locationSchema>;
export type Recording = z.infer<typeof recordingSchema>;
export type Sermon = Omit<z.infer<typeof sermonSchema>, "location"> & {
  location: Location;
};

export type Devotional = z.infer<typeof devotionalSchema>;

export type Catalogue = {
  /** Every Sermon, newest first. */
  sermons(): Sermon[];
  /** The Sermon with this slug, if there is one. */
  sermon(slug: string): Sermon | undefined;
  /** Every Devotional, newest first. */
  devotionals(): Devotional[];
  /** The Recording to show first: English if there is one, then by
   * platform preference (YouTube, then Vimeo, then Facebook). */
  primaryRecording(sermon: Sermon): Recording;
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

function primaryRecording({ recordings }: Sermon): Recording {
  const languageRank = (recording: Recording) =>
    recording.language === primaryLanguage ? 0 : 1;
  const platformRank = (recording: Recording) =>
    platformsByPreference.indexOf(recording.platform);
  const [primary] = [...recordings].sort(
    (a, b) =>
      languageRank(a) - languageRank(b) || platformRank(a) - platformRank(b),
  );
  if (!primary) throw new Error("A Sermon has at least one Recording");
  return primary;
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

  const devotionals = parseFiles(
    source.devotionals,
    devotionalSchema,
    problems,
  ).map(({ value }) => value);

  if (problems.length > 0) throw new ContentError(problems);

  sermons.sort((a, b) => b.date.localeCompare(a.date));
  devotionals.sort((a, b) => b.date.localeCompare(a.date));

  return {
    sermons: () => [...sermons],
    sermon: (slug) => sermons.find((sermon) => sermon.slug === slug),
    devotionals: () => [...devotionals],
    primaryRecording,
  };
}
