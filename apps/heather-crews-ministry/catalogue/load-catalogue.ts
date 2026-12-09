import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  createCatalogue,
  type Catalogue,
  type ContentFile,
  type ContentSource,
} from "./catalogue";

/** Content lives in `content/<kind>/*.json`, relative to the app folder,
 * which is the working directory for `next build`, `next dev` and Vitest. */
const contentRoot = "content";

/** Reads one JSON file, given its path relative to the app folder. */
function readFile(filePath: string): ContentFile {
  const text = readFileSync(path.join(process.cwd(), filePath), "utf8");
  try {
    return { path: filePath, data: JSON.parse(text) as unknown };
  } catch (error) {
    throw new Error(`${filePath}: not valid JSON: ${String(error)}`);
  }
}

/** Every file of one kind. A kind with no files yet (Git keeps no empty
 * folders) has no folder, which means none. */
function readKind(kind: Exclude<keyof ContentSource, "topics">): ContentFile[] {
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
    devotionals: readKind("devotionals"),
  });
  return catalogue;
}
