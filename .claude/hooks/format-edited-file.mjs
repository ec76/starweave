// PostToolUse hook: format the file Claude just edited with the repository's
// Prettier configuration. Unsupported and ignored files are skipped silently.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

/** Canonical path with symlinks and junctions resolved; undefined if missing. */
function canonical(target) {
  try {
    return realpathSync.native(target);
  } catch {
    return undefined;
  }
}

const root = canonical(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
let input = "";
for await (const chunk of process.stdin) input += chunk;

let file;
try {
  file = JSON.parse(input.replace(/^﻿/, "") || "{}")?.tool_input?.file_path;
} catch {
  process.exit(0); // Formatting is best effort; never block on malformed input.
}
// Compare canonical paths so a link inside the checkout cannot reach outside it.
const target = root && file ? canonical(path.resolve(root, file)) : undefined;
const relative = target ? path.relative(root, target) : "";
if (
  !relative ||
  relative === ".." ||
  relative.startsWith(`..${path.sep}`) ||
  path.isAbsolute(relative)
)
  process.exit(0);

const prettier = createRequire(path.join(root, "package.json")).resolve(
  "prettier/bin/prettier.cjs",
);
const result = spawnSync(
  process.execPath,
  [prettier, "--write", "--ignore-unknown", "--log-level", "warn", relative],
  { cwd: root, encoding: "utf8" },
);
if (result.status !== 0) {
  // Exit code 2 shows stderr to Claude so it can fix a syntax error.
  process.stderr.write(result.stderr || "Prettier failed.\n");
  process.exit(2);
}
