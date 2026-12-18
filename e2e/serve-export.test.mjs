import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const server = fileURLToPath(new URL("./serve-export.mjs", import.meta.url));
const port = 4199;
const origin = `http://127.0.0.1:${port}`;
let folder;
let child;

before(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "serve-export-"));
  await mkdir(path.join(folder, "out", "about"), { recursive: true });
  await mkdir(path.join(folder, "out-backup"));
  await writeFile(path.join(folder, "out", "about.html"), "about page");
  await writeFile(path.join(folder, "out", "404.html"), "not found page");
  await writeFile(path.join(folder, "out-backup", "secret.txt"), "secret");
  child = spawn(process.execPath, [server, path.join(folder, "out"), port]);
  await new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("exit", reject);
  });
});

after(async () => {
  child.kill();
  await rm(folder, { recursive: true, force: true });
});

test("a clean URL finds its page", async () => {
  const response = await fetch(`${origin}/about`);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "about page");
});

test("a missing page gets 404.html with status 404", async () => {
  const response = await fetch(`${origin}/missing`);
  assert.equal(response.status, 404);
  assert.equal(await response.text(), "not found page");
});

test("an encoded parent path cannot reach a sibling folder", async () => {
  const response = await fetch(`${origin}/%2e%2e%2fout-backup%2fsecret.txt`);
  assert.equal(response.status, 404);
  assert.notEqual(await response.text(), "secret");
});
