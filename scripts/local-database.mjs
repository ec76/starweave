import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isHostedEnvironment } from "../apps/called-together/server/hosting.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const bootstrapCommand =
  'npm run auth:bootstrap:called-together -- --email you@example.invalid --name "You" --apply';

export function localDatabaseName(env) {
  if (isHostedEnvironment(env))
    throw new Error("Run database setup from a local developer environment.");
  if (env.SQL_AUTH !== "sql-password")
    throw new Error("Local database setup requires SQL_AUTH=sql-password.");
  if (!["localhost", "127.0.0.1"].includes(env.SQL_SERVER))
    throw new Error("Set SQL_SERVER to localhost or 127.0.0.1.");
  if (env.SQL_PORT && env.SQL_PORT !== "1433")
    throw new Error("Use the local Compose SQL port (1433).");
  if (
    !env.SQL_PASSWORD ||
    env.SQL_PASSWORD !== env.CALLED_TOGETHER_SQL_PASSWORD
  )
    throw new Error("SQL_PASSWORD must match CALLED_TOGETHER_SQL_PASSWORD.");
  const name = env.SQL_DATABASE;
  if (!name || !/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(name))
    throw new Error("SQL_DATABASE must be a valid local database identifier.");
  return name;
}

export function bootstrapOptions(args) {
  if (args.length === 0) return [];
  const flags = args.filter((_, index) => index % 2 === 0);
  if (
    args.length !== 4 ||
    !flags.includes("--email") ||
    !flags.includes("--name") ||
    [args[1], args[3]].some((value) => !value.trim() || value.startsWith("--"))
  )
    throw new Error("Supply both --email and --name, or omit both.");
  return [...args, "--apply"];
}

async function step(label, hint, command, args, env = process.env) {
  console.log(label);
  await new Promise((done, fail) => {
    // Child diagnostics can include local settings. Use fixed messages.
    const child = spawn(command, args, { cwd: root, env, stdio: "ignore" });
    child.once("error", () =>
      fail(new Error(`${label} Could not start command.`)),
    );
    child.once("close", (code) => {
      if (code === 0) done();
      else fail(new Error(`${label} Command failed. ${hint}`));
    });
  });
}

export function loadLocalDatabaseEnv() {
  for (const file of [".env", "apps/called-together/.env.local"]) {
    try {
      process.loadEnvFile(resolve(root, file));
    } catch {
      throw new Error(
        `Could not load ${file}. See the local database setup guide.`,
      );
    }
  }
}

async function setup(args) {
  const bootstrap = bootstrapOptions(args);
  loadLocalDatabaseEnv();
  const database = localDatabaseName(process.env);
  // Invoke the npm CLI through Node so Windows does not need a shell for npm.cmd.
  const npm = process.env.npm_execpath;
  if (!npm)
    throw new Error("Run npm run db:setup:called-together from the root.");

  await step(
    "Starting SQL Server and Mailpit. The first image download can take a few minutes.",
    "Check Docker Desktop and availability of ports 1433, 8025, and 1025.",
    "docker",
    ["compose", "up", "-d", "--wait"],
  );
  await step(
    "Creating the local database if needed.",
    "Check that the SQL container is healthy and uses the current local password.",
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "-e",
      "SQLCMDPASSWORD",
      "called-together-sql",
      "/opt/mssql-tools18/bin/sqlcmd",
      "-C",
      "-S",
      "localhost",
      "-U",
      "sa",
      "-b",
      "-Q",
      `IF DB_ID(N'${database}') IS NULL EXEC(N'CREATE DATABASE [${database}]');`,
    ],
    { ...process.env, SQLCMDPASSWORD: process.env.SQL_PASSWORD },
  );
  await step(
    "Applying migrations.",
    "Check the local SQL settings and run npm run db:status:called-together.",
    process.execPath,
    [npm, "run", "db:migrate:called-together", "--", "--apply"],
  );
  if (bootstrap.length)
    await step(
      "Bootstrapping the first administrator.",
      "Check the local admin and Mailpit settings. If an account already exists, rerun setup without bootstrap flags.",
      process.execPath,
      [npm, "run", "auth:bootstrap:called-together", "--", ...bootstrap],
    );
  else console.log(`If no administrator exists yet, run:\n${bootstrapCommand}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  setup(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
