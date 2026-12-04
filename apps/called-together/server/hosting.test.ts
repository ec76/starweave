import { afterEach, expect, it, vi } from "vitest";
import { run as bootstrap } from "../operators/bootstrap-admin.ts";
import { migrationConfig } from "../operators/migrate.ts";
import { authSqlArguments } from "../operators/verify-auth-sql.ts";
import { sqlAuthMode, SqlConfigurationError } from "./database.ts";
import { isHostedEnvironment } from "./hosting.ts";

const credentials = vi.hoisted(() => ({ cli: vi.fn(), managed: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@azure/identity", () => ({
  AzureCliCredential: credentials.cli,
  ManagedIdentityCredential: credentials.managed,
}));

const hostedMarkers = [
  ["WEBSITE_INSTANCE_ID", "instance"],
  ["WEBSITE_SITE_NAME", "site"],
  ["RENDER", "true"],
  ["DEPLOY_ENV", "hosted"],
] as const;
const target = {
  SQL_SERVER: "localhost",
  SQL_DATABASE: "ct_explicit_auth_test",
};

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it.each(hostedMarkers)(
  "detects a hosted environment with %s",
  (name, value) => {
    expect(isHostedEnvironment({ [name]: value })).toBe(true);
  },
);

it("treats absent and empty host markers as local and requires the exact DEPLOY_ENV value", () => {
  expect(isHostedEnvironment({})).toBe(false);
  expect(
    isHostedEnvironment({
      WEBSITE_INSTANCE_ID: "",
      WEBSITE_SITE_NAME: "",
      RENDER: "",
      DEPLOY_ENV: "development",
    }),
  ).toBe(false);
});

it.each(hostedMarkers)(
  "refuses migration with %s before constructing credentials",
  (name, value) => {
    expect(() => migrationConfig({ ...target, [name]: value })).toThrow(
      /outside hosted environments/,
    );
    expect(credentials.cli).not.toHaveBeenCalled();
    expect(credentials.managed).not.toHaveBeenCalled();
  },
);

it.each(hostedMarkers)(
  "refuses bootstrap with %s before constructing credentials",
  async (name, value) => {
    for (const [marker] of hostedMarkers) vi.stubEnv(marker, undefined);
    vi.stubEnv(name, value);
    vi.stubEnv("SQL_SERVER", target.SQL_SERVER);
    vi.stubEnv("SQL_DATABASE", target.SQL_DATABASE);
    vi.stubEnv("SQL_AUTH", "azure-cli");
    await expect(
      bootstrap([
        "--email",
        "fixture@example.invalid",
        "--name",
        "Fixture",
        "--apply",
      ]),
    ).rejects.toThrow(/authorized local operator identity/);
    expect(credentials.cli).not.toHaveBeenCalled();
    expect(credentials.managed).not.toHaveBeenCalled();
  },
);

it.each(hostedMarkers)(
  "refuses to parse a matching disposable verification target with %s",
  (name, value) => {
    const args = ["--database", target.SQL_DATABASE, "--run"];
    expect(authSqlArguments(args, target).run).toBe(true);
    expect(() => authSqlArguments(args, { ...target, [name]: value })).toThrow(
      /Explicit local disposable target/,
    );
  },
);

it.each([{ RENDER: "true" }, { DEPLOY_ENV: "hosted" }])(
  "requires an explicit SQL auth mode on other hosts (%j)",
  (env) => {
    expect(() => sqlAuthMode(env)).toThrow(SqlConfigurationError);
    expect(sqlAuthMode({ ...env, SQL_AUTH: "sql-password" })).toBe(
      "sql-password",
    );
  },
);
