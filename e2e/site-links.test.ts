import assert from "node:assert/strict";
import { test } from "node:test";
import { internalLinkPaths } from "./site-links.ts";

const site = ["http://127.0.0.1:4174", "https://pastoralpointers.com"];
const page = (path: string) => new URL(path, "http://127.0.0.1:4174");

test("relative, root and same-site absolute links are internal", () => {
  const html = `
    <a href="/watch">Watch</a>
    <a class="x" href="presentations/one">One</a>
    <a href="https://pastoralpointers.com/missing">Missing</a>
    <a href="http://127.0.0.1:4174/about#team">About</a>`;
  assert.deepEqual(internalLinkPaths(html, page("/read/"), site), [
    "/watch",
    "/read/presentations/one",
    "/missing",
    "/about",
  ]);
});

test("other sites and non-web links are not internal", () => {
  const html = `
    <a href="https://www.youtube.com/watch?v=1">Video</a>
    <a href="mailto:someone@example.com">Mail</a>
    <a href="https://pastoralpointers.com.evil.example/x">Lookalike</a>`;
  assert.deepEqual(internalLinkPaths(html, page("/"), site), []);
});

test("entities in a link are decoded, and only its path is kept", () => {
  const html = `<a href="/arts&amp;music?topic=one&amp;kind=series">Arts</a>`;
  assert.deepEqual(internalLinkPaths(html, page("/"), site), ["/arts&music"]);
});
