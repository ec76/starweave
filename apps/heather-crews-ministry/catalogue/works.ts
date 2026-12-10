import { z } from "zod";
import {
  parseFiles,
  partialDateSchema,
  slugSchema,
  type ContentFile,
  type TextFile,
} from "./content-files";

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

/** Parses Works, newest first, reading a republished Work's Markdown from
 * the text files beside it. */
export function parseWorks(
  files: ContentFile[],
  texts: TextFile[],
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
    works.push({ ...work, source: { kind: "republished", markdown, outlet } });
  }
  return works.sort((a, b) => b.date.localeCompare(a.date));
}
