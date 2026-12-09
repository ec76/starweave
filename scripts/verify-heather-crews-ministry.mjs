import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
// The app's own photo naming rules (Node strips the types; the module
// imports nothing), so this check cannot drift from the pages.
import {
  photoDownloadPath,
  photoPath,
} from "../apps/heather-crews-ministry/photos/photo-sizes.ts";

const application = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../apps/heather-crews-ministry",
);
const out = path.join(application, "out");

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** The parsed JSON content files of a kind, such as `photos`; none when
 * the kind has no folder yet. */
async function readContent(kind) {
  const folder = path.join(application, "content", kind);
  if (!(await exists(folder))) return [];
  return Promise.all(
    (await readdir(folder))
      .filter((name) => name.endsWith(".json"))
      .map(async (name) =>
        JSON.parse(await readFile(path.join(folder, name), "utf8")),
      ),
  );
}

/** Every HTML file in the export, relative to it with `/` separators. */
async function htmlFiles(folder = out) {
  const files = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) files.push(...(await htmlFiles(full)));
    else if (entry.name.endsWith(".html")) {
      files.push(path.relative(out, full).split(path.sep).join("/"));
    }
  }
  return files;
}

/** A clean page address (`/`, `/watch`) as its exported HTML file. */
const pageFile = (page) =>
  page === "/" ? "index.html" : `${page.slice(1)}.html`;

// The sitemap is built from the catalogue (seo/page-paths.ts), so it names
// every page the content calls for; each must be exported, and the checks
// further down hold the sitemap to exactly the exported pages.
const sitemap = (await exists(path.join(out, "sitemap.xml")))
  ? await readFile(path.join(out, "sitemap.xml"), "utf8")
  : undefined;
const listed = [...(sitemap ?? "").matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map(([, url]) => new URL(url).pathname)
  .toSorted();

const photos = await readContent("photos");
const expectedFiles = [
  "sitemap.xml",
  "robots.txt",
  ...listed.map(pageFile),
  // Each photo's full-width file, resized before the build.
  ...photos.map(({ slug, width }) => photoPath(slug, width).slice(1)),
  // Each photo offered for download, published unchanged at full size.
  ...photos
    .filter(({ download }) => download === true)
    .map(({ slug }) => photoDownloadPath(slug).slice(1)),
];

const missing = [];
for (const file of expectedFiles) {
  if (!(await exists(path.join(out, file)))) missing.push(file);
}

if (missing.length > 0) {
  console.error(
    `Static export is missing pages (run npm run build:heather-crews-ministry):\n${missing
      .map((file) => `  out/${file}`)
      .join("\n")}`,
  );
  process.exit(1);
}

console.log(`Static export has all ${expectedFiles.length} expected files.`);

const exported = await htmlFiles();
const problems = [];

// Every exported page, the 404 page included, can be shared and found.
const requiredTags = {
  "a <title>": /<title>[^<]+<\/title>/,
  "a meta description": /<meta name="description" content="[^"]+"/,
  "an og:image": /<meta property="og:image" content="https:\/\/[^"]+"/,
};
for (const file of exported) {
  const html = await readFile(path.join(out, file), "utf8");
  for (const [tag, pattern] of Object.entries(requiredTags)) {
    if (!pattern.test(html)) problems.push(`out/${file} has no ${tag}`);
  }
  // Video stills are self-hosted, so visiting a page tells YouTube nothing.
  const youtubeImages = html.match(/(?:i\.ytimg|img\.youtube)\.com/);
  if (youtubeImages) {
    problems.push(`out/${file} loads images from ${youtubeImages[0]}`);
  }
}

// The sitemap lists exactly the exported pages, at their clean addresses.
const notPages = new Set(["404.html", "_not-found.html"]);
const pagePaths = exported
  .filter((file) => !notPages.has(file))
  .map((file) =>
    file === "index.html" ? "/" : `/${file.replace(/\.html$/, "")}`,
  )
  .toSorted();
for (const page of pagePaths.filter((page) => !listed.includes(page))) {
  problems.push(`sitemap.xml does not list ${page}`);
}
for (const page of listed.filter((page) => !pagePaths.includes(page))) {
  problems.push(`sitemap.xml lists ${page}, which is not an exported page`);
}

if (problems.length > 0) {
  console.error(
    `Static export is not ready to share:\n${problems
      .map((problem) => `  ${problem}`)
      .join("\n")}`,
  );
  process.exit(1);
}

console.log(
  `All ${exported.length} HTML pages have a title, description and preview image; sitemap.xml lists the ${pagePaths.length} pages.`,
);
