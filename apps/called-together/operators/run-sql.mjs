import { spawnSync } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";

const [operator, ...args] = process.argv.slice(2);
const files = args.filter((arg) => arg.startsWith("--env-file="));
const envFile = files[0];

if (
  files.length > 1 ||
  envFile === "--env-file=" ||
  args.includes("--env-file")
) {
  console.error("Pass at most one --env-file=path.");
  process.exitCode = 1;
} else {
  const entry = fileURLToPath(
    new URL(`../build/sql/operators/${operator}.js`, import.meta.url),
  );
  const result = spawnSync(
    process.execPath,
    [
      "--conditions=react-server",
      envFile ?? "--env-file-if-exists=.env.local",
      entry,
      ...args.filter((arg) => arg !== envFile),
    ],
    { stdio: "inherit" },
  );
  process.exitCode = result.status ?? 1;
}
