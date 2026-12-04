import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadLocalDatabaseEnv, localDatabaseName } from "./local-database.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const verification = new URL(
  "../apps/called-together/database/verification/",
  import.meta.url,
);
const runtimeLogin = "ct_runtime_local";

export function isSqlLoginName(name) {
  return (
    typeof name === "string" && /^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(name)
  );
}

function replaceDeclaration(sql, placeholder, replacement) {
  if (Array.from(sql.matchAll(placeholder)).length !== 1)
    throw new Error("Expected exactly one SQL declaration placeholder.");
  return sql.replace(
    placeholder,
    (_, declaration) => declaration + replacement,
  );
}

export function configureSql(sql, { database, login, apply }) {
  if (!isSqlLoginName(database) || !isSqlLoginName(login))
    throw new Error("Invalid SQL database or login identifier.");
  sql = replaceDeclaration(
    sql,
    /^(DECLARE @ExpectedDatabase AS sysname = )NULL(?=;)/gm,
    `N'${database}'`,
  );
  sql = replaceDeclaration(
    sql,
    /^(DECLARE @(?:RuntimePrincipal|ExpectedUser) AS sysname = )N'REPLACE_RUNTIME_USER'(?=[,;])/gm,
    `N'${login}'`,
  );
  if (apply === undefined) return sql;
  if (apply !== 0 && apply !== 1) throw new Error("Invalid SQL apply flag.");
  return replaceDeclaration(
    sql,
    /^(DECLARE @RuntimePrincipal AS sysname = N'[^']+', @Apply AS BIT = )0(?=[,;])/gm,
    String(apply),
  );
}

export function verificationFailure(stderr) {
  const lines = (stderr ?? "").split(/\r?\n/);
  const index = lines.findIndex((line) => /^Msg 5323\d,/.test(line));
  const message = index < 0 ? "" : (lines[index + 1] ?? "").trim();
  return /^[\w ,.'/-]{1,200}$/.test(message) ? message : undefined;
}

// Error number and batch line only: safe to print, unlike SQL message text.
export function sqlErrorReference(stderr) {
  const match = /^Msg (\d+), Level \d+, State \d+(?:, .*)?, Line (\d+)/m.exec(
    stderr ?? "",
  );
  if (match) return `Msg ${match[1]}, line ${match[2]}`;
  if (/Cannot open database/i.test(stderr ?? ""))
    return "database not found; run npm run db:setup:called-together";
  if (/Login failed/i.test(stderr ?? ""))
    return "SQL login failed; check the local SQL password settings";
  return undefined;
}

function runSql(label, { database, login, password }, sql, expectedFlags = {}) {
  console.log(label);
  const result = spawnSync(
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
      login,
      "-d",
      database,
      "-b",
      "-r1",
      "-W",
      "-s",
      "|",
      "-x",
    ],
    {
      cwd: root,
      env: { ...process.env, SQLCMDPASSWORD: password },
      encoding: "utf8",
      input: `${sql}\nGO\n`,
    },
  );
  const lines = (result.stdout ?? "").split(/\r?\n/);
  const seen = new Map();
  for (let index = 0; index < lines.length; index++) {
    const columns = lines[index].split("|").map((part) => part.trim());
    const flags = columns.filter((column) =>
      Object.hasOwn(expectedFlags, column),
    );
    if (!flags.length || !/^[-|\s]+$/.test(lines[index + 1] ?? "")) continue;
    for (let row = index + 2; row < lines.length; row++) {
      const values = lines[row].split("|").map((part) => part.trim());
      if (values.length !== columns.length || !values[0]) break;
      for (const flag of flags) {
        const passed =
          values[columns.indexOf(flag)] === String(expectedFlags[flag]);
        seen.set(flag, (seen.get(flag) ?? true) && passed);
      }
    }
  }
  for (const [flag, expected] of Object.entries(expectedFlags)) {
    if (seen.has(flag))
      console.log(`${flag}=${seen.get(flag) ? expected : "FAILED"}`);
  }
  // SQL and Docker diagnostics can contain credentials or local settings, so
  // only the verification scripts' own messages (53230-53239) are shown.
  const failure = verificationFailure(result.stderr);
  if (failure) throw new Error(`${label}: ${failure}`);
  if (result.error?.code === "ENOENT")
    throw new Error(`${label}: Docker CLI not found on PATH.`);
  if (result.error || result.status !== 0)
    throw new Error(
      `${label} SQL command failed (${sqlErrorReference(result.stderr) ?? `exit ${result.status}`}).`,
    );
  if (Object.keys(expectedFlags).some((flag) => seen.get(flag) !== true))
    throw new Error(`${label} Required flags missing or failed.`);
}

function verify() {
  loadLocalDatabaseEnv();
  const database = localDatabaseName(process.env);
  const login = runtimeLogin;
  const password = `Aa1!${randomBytes(32).toString("hex")}`;
  const owner = { database, login: "sa", password: process.env.SQL_PASSWORD };
  const runtime = { database, login, password };
  const template = (name, apply) =>
    configureSql(readFileSync(new URL(name, verification), "utf8"), {
      database,
      login,
      apply,
    });
  const dryRun = template("password-runtime-permissions.sql", 0);
  const apply = template("password-runtime-permissions.sql", 1);
  const status = template("password-runtime-permission-status.sql");
  const probes = template("password-runtime-denial-probes.sql");

  runSql(
    "Provision local runtime login",
    owner,
    `
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF SUSER_ID(N'${login}') IS NULL
    CREATE LOGIN [${login}] WITH PASSWORD = '${password}', CHECK_POLICY = ON;
ELSE
    ALTER LOGIN [${login}] WITH PASSWORD = '${password}', CHECK_POLICY = ON;
ALTER LOGIN [${login}] ENABLE;

IF USER_ID(N'${login}') IS NULL
    CREATE USER [${login}] FOR LOGIN [${login}];
ELSE IF NOT EXISTS (
    SELECT 1 FROM sys.database_principals
    WHERE principal_id = USER_ID(N'${login}')
      AND sid = SUSER_SID(N'${login}') AND type = 'S'
)
    THROW 53230, 'Existing runtime user has a different login mapping.', 1;

GRANT SELECT ON OBJECT::dbo.PublicArticles TO [${login}];
COMMIT TRANSACTION;`,
  );
  runSql("Owner preflight", owner, dryRun, {
    OwnerPreflightPassed: 1,
    ExistingPublicArticleSelect: 1,
  });
  runSql("Owner apply", owner, apply, { GrantsCommittedAndPostcheckPassed: 1 });
  runSql("Runtime status", runtime, status, {
    EffectiveAuthContractPassed: 1,
    PublicArticleSelect: 1,
  });
  runSql("Runtime denial probes", runtime, probes, {
    Passed: 1,
    AllPassed: 1,
    FinalOpenTransactions: 0,
    FinalTransactionState: 0,
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    verify();
  } catch (error) {
    console.error(
      error instanceof Error && !error.code
        ? error.message
        : "Runtime permission verification failed.",
    );
    process.exitCode = 1;
  }
}
