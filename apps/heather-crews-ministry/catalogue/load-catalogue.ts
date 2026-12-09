import { readdirSync, readFileSync } from "node:fs";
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

/** The content folders: every kind except the Markdown read beside Works. */
type Kind = Exclude<keyof ContentSource, "workTexts">;

/** The Markdown files of a kind's folder, such as republished Works' text. */
function readTexts(kind: Kind): TextFile[] {
  const folder = path.join(process.cwd(), contentRoot, kind);
  return readdirSync(folder)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => ({
      path: `${contentRoot}/${kind}/${name}`,
      text: readFileSync(path.join(folder, name), "utf8"),
    }));
}

function readKind(kind: Kind): ContentFile[] {
  const folder = path.join(process.cwd(), contentRoot, kind);
  return readdirSync(folder)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => {
      const filePath = `${contentRoot}/${kind}/${name}`;
      const text = readFileSync(path.join(folder, name), "utf8");
      try {
        return { path: filePath, data: JSON.parse(text) as unknown };
      } catch (error) {
        throw new Error(`${filePath}: not valid JSON: ${String(error)}`);
      }
    });
}

let catalogue: Catalogue | undefined;

/** The site's catalogue, read from disk once. Throws a ContentError naming
 * each invalid file, which fails the build. */
export function loadCatalogue(): Catalogue {
  catalogue ??= createCatalogue({
    locations: readKind("locations"),
    sermons: readKind("sermons"),
    works: readKind("works"),
    workTexts: readTexts("works"),
  });
  return catalogue;
}
