import { z } from "zod";
import {
  parseFiles,
  partialDateSchema,
  slugSchema,
  type ContentFile,
  type TextFile,
} from "./content-files";
import type { Photo } from "./about";

/** Works: Heather's writing, listed on the Read page. */

/** The groups of the Read page, in the order they are shown. */
export const workGroups = ["writing", "dissertation", "interviews"] as const;
export type WorkGroup = (typeof workGroups)[number];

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
    /** A sentence or two saying what the Work is about, shown on the Read
     * page and as a republished Work's page description. */
    summary: z
      .string({ error: "needs a short summary for the Read page" })
      .trim()
      .min(1, "needs a short summary for the Read page"),
    date: partialDateSchema,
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

/** A line of a republished Work's Markdown that shows a photo from
 * `content/photos/`, with an optional caption: `![January 1999](photo:slug)`.
 * A block of such lines shows its photos side by side. */
export const photoLinePattern = /^!\[([^\]]*)\]\(photo:([a-z0-9-]+)\)$/;

/** The slugs of the photos a Work's Markdown shows, in order. */
function photoSlugs(markdown: string): string[] {
  return markdown
    .split(/\r?\n/)
    .map((line) => photoLinePattern.exec(line.trim())?.[2])
    .filter((slug) => slug !== undefined);
}

/** Minutes to read a Work's Markdown at 200 words a minute, rounded up.
 * Photo lines and Markdown marks such as `#` are not words. */
function readingMinutes(markdown: string): number {
  const words = markdown
    .split(/\r?\n/)
    .filter((line) => !photoLinePattern.test(line.trim()))
    .join(" ")
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  return Math.max(1, Math.ceil(words.length / 200));
}

/** Where a Work is read: at its original source, or on this site. A
 * republished Work carries the photos its text shows and how long it takes
 * to read. */
export type WorkSource =
  | { kind: "external"; url: string; outlet: string }
  | {
      kind: "republished";
      markdown: string;
      outlet?: string;
      photos: Photo[];
      readingMinutes: number;
    };

export type Work = {
  slug: string;
  title: string;
  group: WorkGroup;
  summary: string;
  date: string;
  source: WorkSource;
};

/** Parses Works, newest first, reading a republished Work's Markdown from
 * the text files beside it and finding the photos it shows. */
export function parseWorks(
  files: ContentFile[],
  texts: TextFile[],
  photosBySlug: ReadonlyMap<string, Photo>,
  problems: string[],
): Work[] {
  const textsByPath = new Map(texts.map(({ path, text }) => [path, text]));
  const works: Work[] = [];
  for (const { path, value } of parseFiles(files, workSchema, problems)) {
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
    const photos: Photo[] = [];
    for (const slug of photoSlugs(markdown)) {
      const photo = photosBySlug.get(slug);
      if (photo) photos.push(photo);
      else problems.push(`${textPath}: photo: no photo has the slug "${slug}"`);
    }
    works.push({
      ...work,
      source: {
        kind: "republished",
        markdown,
        outlet,
        photos,
        readingMinutes: readingMinutes(markdown),
      },
    });
  }
  return works.sort((a, b) => b.date.localeCompare(a.date));
}
