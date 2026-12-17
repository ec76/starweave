import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  createCatalogue,
  type Catalogue,
  type ContentFile,
  type ContentSource,
  type TextFile,
} from "./catalogue";

/** Content lives in `content/<kind>/*.json`, relative to the app folder,
 * which is the working directory for `next build`, `next dev` and Vitest. */
const contentRoot = "content";

/** The content folders: every kind except the one Topics file, the
 * Markdown read beside Works and the approved copy. */
type Kind = Exclude<
  keyof ContentSource,
  "topics" | "workTexts" | "copyTexts" | "aboutQuote" | "highlightedSermons"
>;

/** The approved copy's Markdown folder. */
const copyFolder = "copy";

/** Reads one JSON file, given its path relative to the app folder. */
function readFile(filePath: string): ContentFile {
  const text = readFileSync(path.join(process.cwd(), filePath), "utf8");
  try {
    return { path: filePath, data: JSON.parse(text) as unknown };
  } catch (error) {
    throw new Error(`${filePath}: not valid JSON: ${String(error)}`);
  }
}

/** The Markdown files of a content folder, such as republished Works' text
 * or the approved copy. */
function readTexts(kind: Kind | typeof copyFolder): TextFile[] {
  const folder = path.join(process.cwd(), contentRoot, kind);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => ({
      path: `${contentRoot}/${kind}/${name}`,
      text: readFileSync(path.join(folder, name), "utf8"),
    }));
}

/** Every file of one kind. A kind with no files yet (Git keeps no empty
 * folders) has no folder, which means none. */
function readKind(kind: Kind): ContentFile[] {
  const folder = path.join(process.cwd(), contentRoot, kind);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => readFile(`${contentRoot}/${kind}/${name}`));
}

let catalogue: Catalogue | undefined;

/** The site's catalogue, read from disk once. Throws a ContentError naming
 * each invalid file, which fails the build. */
export function loadCatalogue(): Catalogue {
  catalogue ??= createCatalogue({
    topics: readFile(`${contentRoot}/topics.json`),
    locations: readKind("locations"),
    events: readKind("events"),
    sermons: readKind("sermons"),
    works: readKind("works"),
    workTexts: readTexts("works"),
    devotionals: readKind("devotionals"),
    interviews: readKind("interviews"),
    presentations: readKind("presentations"),
    series: readKind("series"),
    photos: readKind("photos"),
    positions: readKind("positions"),
    coverage: readKind("coverage"),
    copyTexts: readTexts(copyFolder),
    quotes: readKind("quotes"),
    aboutQuote: readFile(`${contentRoot}/about-quote.json`),
    highlightedSermons: readFile(`${contentRoot}/highlighted-sermons.json`),
  });
  return catalogue;
}
