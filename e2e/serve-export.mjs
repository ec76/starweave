// Serves a Next.js static export the way Cloudflare's assets do for these
// apps: `/about` and `/about/` find `about.html` or `about/index.html`, and a
// missing page gets `404.html` with status 404.
// Usage: node e2e/serve-export.mjs <export folder> <port>
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const [folder, port] = process.argv.slice(2);
if (!folder || !port) {
  console.error("Usage: node e2e/serve-export.mjs <export folder> <port>");
  process.exit(1);
}
const root = path.resolve(folder);

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

async function isFile(file) {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

/** True when a file is inside the export folder. A prefix check is not
 * enough: a sibling such as `out-backup` starts with `out`. */
function inside(file) {
  const relative = path.relative(root, file);
  return (
    relative !== "" &&
    !path.isAbsolute(relative) &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`)
  );
}

/** The export file a request path names, or undefined. */
async function resolve(pathname) {
  const local = path.join(root, decodeURIComponent(pathname));
  const base = local.replace(/[\\/]+$/, "");
  const candidates = pathname.endsWith("/")
    ? [path.join(base, "index.html"), `${base}.html`]
    : [local, `${local}.html`, path.join(local, "index.html")];
  // Next.js names prefetch segment files `__next.about.__PAGE__.txt`, which a
  // Linux export (what Cloudflare serves) writes as is but a Windows export
  // writes as `__next.about/__PAGE__.txt`. Accept both.
  const segment = path.basename(local).match(/^(__next\.[^.]+)\.(.+)\.txt$/);
  if (segment)
    candidates.push(
      path.join(path.dirname(local), segment[1], ...segment[2].split(".")) +
        ".txt",
    );
  for (const candidate of candidates) {
    if (inside(candidate) && (await isFile(candidate))) return candidate;
  }
  return undefined;
}

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  const file = await resolve(pathname);
  const served = file ?? path.join(root, "404.html");
  try {
    const body = await readFile(served);
    response.writeHead(file ? 200 : 404, {
      "content-type": types[path.extname(served)] ?? "application/octet-stream",
    });
    response.end(body);
  } catch {
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("Not found");
  }
}).listen(Number(port), "127.0.0.1", () =>
  console.log(`Serving ${root} at http://127.0.0.1:${port}`),
);
