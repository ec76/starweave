import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const application = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../apps/heather-crews-ministry",
);
const out = path.join(application, "out");
const sermonsFolder = path.join(application, "content/sermons");

const sermonSlugs = await Promise.all(
  (await readdir(sermonsFolder))
    .filter((name) => name.endsWith(".json"))
    .map(async (name) => {
      const { slug } = JSON.parse(
        await readFile(path.join(sermonsFolder, name), "utf8"),
      );
      return slug;
    }),
);

const expectedPages = [
  "index.html",
  "watch.html",
  ...sermonSlugs.map((slug) => `sermons/${slug}.html`),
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
