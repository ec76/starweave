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
}

// The sitemap lists exactly the exported pages, at their clean addresses.
const notPages = new Set(["404.html", "_not-found.html"]);
const pagePaths = exported
  .filter((file) => !notPages.has(file))
  .map((file) =>
    file === "index.html" ? "/" : `/${file.replace(/\.html$/, "")}`,
  )
  .toSorted();
let sitemap = "";
try {
  sitemap = await readFile(path.join(out, "sitemap.xml"), "utf8");
} catch {
  problems.push("out/sitemap.xml is missing");
}
const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map(([, url]) => new URL(url).pathname)
  .toSorted();
for (const page of pagePaths.filter((page) => !listed.includes(page))) {
  problems.push(`sitemap.xml does not list ${page}`);
}
for (const page of listed.filter((page) => !pagePaths.includes(page))) {
  problems.push(`sitemap.xml lists ${page}, which is not an exported page`);
}
try {
  await access(path.join(out, "robots.txt"));
} catch {
  problems.push("out/robots.txt is missing");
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
