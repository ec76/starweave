import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  configureSql,
  isSqlLoginName,
  verificationFailure,
} from "./local-runtime-permissions.mjs";

const options = { database: "Local_Test", login: "ct_runtime_local" };
const database = "DECLARE @ExpectedDatabase AS sysname = NULL;";
const principal =
  "DECLARE @RuntimePrincipal AS sysname = N'REPLACE_RUNTIME_USER', @Apply AS BIT = 0, @n AS INT;";
const user =
  "DECLARE @ExpectedUser AS sysname = N'REPLACE_RUNTIME_USER', @n AS INT;";

test("accepts only plain SQL login identifiers up to 128 characters", () => {
  for (const name of ["ct_runtime_local", "_Local2", "x".repeat(128)])
    assert.equal(isSqlLoginName(name), true);
  for (const name of [
    undefined,
    "",
    "x".repeat(129),
    "9user",
    "a-b",
    "x\n",
    "x';--",
    "x]",
  ])
    assert.equal(isSqlLoginName(name), false);
});

test("substitutes declarations in the existing scripts and preserves guards", () => {
  for (const [name, apply] of [
    ["permissions", 0],
    ["permissions", 1],
    ["permission-status", undefined],
    ["denial-probes", undefined],
  ]) {
    const source = readFileSync(
      new URL(
        `../apps/called-together/database/verification/password-runtime-${name}.sql`,
        import.meta.url,
      ),
      "utf8",
    );
    const expected = source
      .replace(
        database,
        "DECLARE @ExpectedDatabase AS sysname = N'Local_Test';",
      )
      .replace(
        /^(DECLARE @(?:ExpectedUser|RuntimePrincipal) AS sysname = )N'REPLACE_RUNTIME_USER'/m,
        "$1N'ct_runtime_local'",
      )
      .replace("@Apply AS BIT = 0", `@Apply AS BIT = ${apply}`);
    assert.equal(configureSql(source, { ...options, apply }), expected);
  }
});

test("rejects missing or repeated declaration placeholders", () => {
  for (const source of [
    user,
    database,
    `${database}\n${database}\n${user}`,
    `${database}\n${user}\n${user}`,
  ])
    assert.throws(() => configureSql(source, options), /exactly one/);
  for (const source of [
    `${database}\n${user}`,
    `${database}\n${principal.replace("@Apply AS BIT = 0", "@Apply AS BIT = 1")}`,
  ])
    assert.throws(
      () => configureSql(source, { ...options, apply: 1 }),
      /exactly one/,
    );
  assert.throws(
    () => configureSql(`${database}\n${user}`, { ...options, login: "x';--" }),
    /identifier/,
  );
});

test("shows only the verification scripts' own SQL messages", () => {
  assert.equal(
    verificationFailure(
      "Msg 53231, Level 16, State 1, Server host, Line 9\nServer-level authority is unsafe or unobservable.\n",
    ),
    "Server-level authority is unsafe or unobservable.",
  );
  for (const stderr of [
    undefined,
    "Msg 18456, Level 14, State 1\nLogin failed for user 'sa'.",
    "Msg 53230, Level 16, State 1\n",
  ])
    assert.equal(verificationFailure(stderr), undefined);
});
