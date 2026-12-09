import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const application = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../apps/heather-crews-ministry",
);
const out = path.join(application, "out");

/** The parsed JSON content files of a kind, such as `sermons`; none when
 * the kind has no folder yet. */
async function readContent(kind) {
  const folder = path.join(application, "content", kind);
  try {
    await access(folder);
  } catch {
    return [];
  }
  return Promise.all(
    (await readdir(folder))
      .filter((name) => name.endsWith(".json"))
      .map(async (name) =>
        JSON.parse(await readFile(path.join(folder, name), "utf8")),
      ),
  );
}

const sermonSlugs = (await readContent("sermons")).map(({ slug }) => slug);
const presentationSlugs = (await readContent("presentations")).map(
  ({ slug }) => slug,
);
const seriesSlugs = (await readContent("series")).map(({ slug }) => slug);
/** Only republished Works (those with their own text) have a page. */
const republishedWorkSlugs = (await readContent("works"))
  .filter((work) => work.text !== undefined)
  .map(({ slug }) => slug);

const expectedPages = [
  "index.html",
  "watch.html",
  "read.html",
  "about.html",
  "invite.html",
  ...sermonSlugs.map((slug) => `sermons/${slug}.html`),
  ...presentationSlugs.map((slug) => `presentations/${slug}.html`),
  ...seriesSlugs.map((slug) => `series/${slug}.html`),
  ...republishedWorkSlugs.map((slug) => `read/${slug}.html`),
  // Each photo's full-width file, resized before the build.
  ...(await readContent("photos")).map(
    ({ slug, width }) => `photos/${slug}-${width}.webp`,
  ),
  // Each photo offered for download, published unchanged at full size.
  ...(await readContent("photos"))
    .filter(({ download }) => download === true)
    .map(({ slug }) => `photos/${slug}.jpg`),
];

const missing = [];
for (const page of expectedPages) {
  try {
    await access(path.join(out, page));
  } catch {
    missing.push(page);
  }
}

if (missing.length > 0) {
  console.error(
    `Static export is missing pages (run npm run build:heather-crews-ministry):\n${missing
      .map((page) => `  out/${page}`)
      .join("\n")}`,
  );
  process.exit(1);
}

console.log(`Static export has all ${expectedPages.length} expected pages.`);
