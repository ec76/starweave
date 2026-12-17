import { z } from "zod";

/** One content file as read from disk: its repository path and parsed JSON. */
export type ContentFile = { path: string; data: unknown };

/** A plain text content file (a republished Work's Markdown), as read from
 * disk: its repository path and text. */
export type TextFile = { path: string; text: string };

/** Invalid content. The message lists every problem, one per line, each
 * starting with the file it was found in. */
export class ContentError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid content:\n${problems.map((p) => `  ${p}`).join("\n")}`);
    this.name = "ContentError";
  }
}

export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be lowercase words joined by -");

/** A date that may be partial: a year, a year and month, or a full ISO date. */
export const partialDateSchema = z
  .string()
  .regex(
    /^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/,
    "must be YYYY, YYYY-MM or YYYY-MM-DD",
  );

/** A content file that passed validation, with the path it came from. */
export type ParsedFile<T> = { path: string; value: T };

/** Validates each file against its kind's schema and checks that slugs are
 * unique within the kind. Problems are collected rather than thrown so one
 * build reports every mistake. */
export function parseFiles<T extends { slug: string }>(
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
export function reportIssues(
  path: string,
  error: z.ZodError,
  problems: string[],
) {
  for (const issue of error.issues) {
    const field = issue.path.join(".") || "(file)";
    problems.push(`${path}: ${field}: ${issue.message}`);
  }
}

/** Parses a single content file that is not one item of a kind, such as the
 * Quote the About page features; undefined, with the problems reported, when it is invalid. */
export function parseSingleFile<T>(
  { path, data }: ContentFile,
  schema: z.ZodType<T>,
  problems: string[],
): T | undefined {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  reportIssues(path, result.error, problems);
  return undefined;
}
