import assert from "node:assert/strict";
import { test } from "node:test";
import { bootstrapOptions, localDatabaseName } from "./local-database.mjs";

const local = {
  SQL_AUTH: "sql-password",
  SQL_SERVER: "localhost",
  SQL_DATABASE: "_called_together1",
  SQL_PASSWORD: "fixture-only",
  CALLED_TOGETHER_SQL_PASSWORD: "fixture-only",
};

test("accepts both loopback hosts and the supported identifier length", () => {
  assert.equal(localDatabaseName(local), local.SQL_DATABASE);
  const longest = "a".repeat(128);
  assert.equal(
    localDatabaseName({
      ...local,
      SQL_SERVER: "127.0.0.1",
      SQL_DATABASE: longest,
    }),
    longest,
  );
});

test("rejects every hosted marker even with valid local SQL settings", () => {
  for (const marker of [
    { WEBSITE_INSTANCE_ID: "instance" },
    { WEBSITE_SITE_NAME: "site" },
    { RENDER: "true" },
    { DEPLOY_ENV: "hosted" },
  ])
    assert.throws(
      () => localDatabaseName({ ...local, ...marker }),
      /local developer/,
    );
});

test("rejects wrong auth modes, targets, and missing or different passwords", () => {
  for (const [values, message] of [
    [{ SQL_AUTH: "azure-cli" }, /SQL_AUTH=sql-password/],
    [{ SQL_AUTH: undefined }, /SQL_AUTH=sql-password/],
    [{ SQL_SERVER: "remote.example.invalid" }, /localhost or 127\.0\.0\.1/],
    [{ SQL_PORT: "1434" }, /local Compose SQL port/],
    [{ SQL_PASSWORD: "" }, /must match CALLED_TOGETHER_SQL_PASSWORD/],
    [{ SQL_PASSWORD: "different" }, /must match CALLED_TOGETHER_SQL_PASSWORD/],
    [
      { CALLED_TOGETHER_SQL_PASSWORD: undefined },
      /must match CALLED_TOGETHER_SQL_PASSWORD/,
    ],
  ])
    assert.throws(() => localDatabaseName({ ...local, ...values }), message);
});

test("rejects database names outside the allowed identifier syntax", () => {
  for (const SQL_DATABASE of [
    undefined,
    "",
    "a".repeat(129),
    "1database",
    "another-db",
    "name with spaces",
    "database\n",
    "x']; SELECT 1; --",
  ])
    assert.throws(
      () => localDatabaseName({ ...local, SQL_DATABASE }),
      /identifier/,
    );
});

test("requires both bootstrap flags and forwards a display name as one argument", () => {
  assert.deepEqual(bootstrapOptions([]), []);
  const args = [
    "--name",
    "Example Developer",
    "--email",
    "you@example.invalid",
  ];
  assert.deepEqual(bootstrapOptions(args), [...args, "--apply"]);
  for (const invalid of [
    ["--email", "you@example.invalid"],
    ["--name", "Example"],
    ["--email", "--name", "--name", "Example"],
    ["--email", "you@example.invalid", "--email", "other@example.invalid"],
    ["--email", " ", "--name", "Example"],
    [...args, "--apply"],
  ])
    assert.throws(() => bootstrapOptions(invalid), /both --email and --name/);
});
