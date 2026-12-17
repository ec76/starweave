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

/** A Work's Markdown as blocks: the text between blank lines, trimmed. */
export function markdownBlocks(markdown: string): string[] {
  return markdown
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

/** The photos a block shows, as caption and slug, when every line of it is
 * a photo line; otherwise undefined. The catalogue and the page both read
 * photos this way, so a photo the catalogue accepts is one the page shows. */
export function photoBlock(
  block: string,
): { caption: string; slug: string }[] | undefined {
  const photos = block.split("\n").map((line) => {
    const [, caption = "", slug] = photoLinePattern.exec(line.trim()) ?? [];
    return slug === undefined ? undefined : { caption, slug };
  });
  return photos.every((photo) => photo !== undefined) ? photos : undefined;
}

/** Minutes to read a Work's Markdown at 200 words a minute, rounded up.
 * Photo blocks and Markdown marks such as `#` are not words. */
function readingMinutes(markdown: string): number {
  const words = markdownBlocks(markdown)
    .filter((block) => photoBlock(block) === undefined)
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
    for (const block of markdownBlocks(markdown)) {
      const shown = photoBlock(block);
      if (shown === undefined) {
        // A photo line among text would show as Markdown, not as a photo.
        for (const line of block.split("\n")) {
          const slug = photoLinePattern.exec(line.trim())?.[2];
          if (slug !== undefined) {
            problems.push(
              `${textPath}: photo: the line for "${slug}" shares a block with text; put a blank line before and after its photos`,
            );
          }
        }
        continue;
      }
      for (const { slug } of shown) {
        const photo = photosBySlug.get(slug);
        if (photo) photos.push(photo);
        else
          problems.push(`${textPath}: photo: no photo has the slug "${slug}"`);
      }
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
