import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  Pool: vi.fn(),
  managed: vi.fn(),
  cli: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("mssql", () => ({ default: { ConnectionPool: mocks.Pool } }));
vi.mock("@azure/identity", () => ({
  ManagedIdentityCredential: mocks.managed,
  AzureCliCredential: mocks.cli,
}));

import { Connection } from "tedious";
import {
  connectionConfig,
  createDatabase,
  database,
  guardCertificateTrust,
  sqlFailureMessage,
} from "./database.js";
import { verifySql, sqlVerificationMode } from "../operators/verify-sql.js";

function poolFixture() {
  const query = vi.fn().mockResolvedValue({ recordset: [{ ok: 1 }] });
  const pool = {
    connect: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
    request: vi.fn(() => ({ query })),
  };
  mocks.Pool.mockImplementation(function () {
    return pool;
  });
  return { pool, query };
}

it("preserves the Azure resume number that Tedious drops from the login error", async () => {
  poolFixture();
  const database = createDatabase();
  await database.getPool();
  const config = mocks.Pool.mock.calls[0]![0];
  const connection = new EventEmitter();
  const error = Object.assign(new Error("private driver details"), {
    code: "ELOGIN",
  });
  const mssqlCallback = vi.fn((failure: unknown) => {
    expect(failure).toMatchObject({ number: 40613 });
  });
  connection.once("connect", mssqlCallback);
  config.beforeConnect(connection);
  connection.emit("errorMessage", { number: 40613 });
  connection.emit("connect", error);
  expect(mssqlCallback).toHaveBeenCalledOnce();
  expect(connection.listenerCount("errorMessage")).toBe(0);
  await database.close();
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SQL_SERVER", "example.database.windows.net");
  vi.stubEnv("SQL_DATABASE", "example-db");
  vi.stubEnv("WEBSITE_INSTANCE_ID", "");
  vi.stubEnv("WEBSITE_SITE_NAME", "");
  // Keep a developer's local SQL settings out of the default-environment tests.
  vi.stubEnv("SQL_AUTH", "");
  vi.stubEnv("SQL_PORT", "");
  vi.stubEnv("SQL_TRUST_SERVER_CERTIFICATE", "");
  mocks.managed.mockImplementation(function () {
    return { getToken: vi.fn() };
  });
  mocks.cli.mockImplementation(function () {
    return { getToken: vi.fn() };
  });
});
afterEach(async () => {
  await database.close();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("SQL configuration", () => {
  it("requires settings lazily and never reflects their values in errors", async () => {
    const connection = createDatabase();
    expect(mocks.Pool).not.toHaveBeenCalled();
    vi.stubEnv("SQL_SERVER", "https://sensitive-host;token=secret");
    expect(() => connectionConfig()).toThrow(
      "SQL connection settings are missing or invalid.",
    );
    await expect(connection.getPool()).rejects.toThrow();
    expect(mocks.Pool).not.toHaveBeenCalled();
    vi.stubEnv("SQL_SERVER", "example.database.windows.net");
    poolFixture();
    await connection.getPool();
    await connection.close();
  });
  it.each([
    {},
    { SQL_SERVER: "example.database.windows.net" },
    { SQL_SERVER: "example.database.windows.net", SQL_DATABASE: "bad\nname" },
  ])("rejects missing or malformed configuration", (env) => {
    expect(() => connectionConfig(env)).toThrow();
  });
  it("uses only system-assigned managed identity in App Service", () => {
    const config = connectionConfig({
      SQL_SERVER: "example.database.windows.net",
      SQL_DATABASE: "example-db",
      WEBSITE_INSTANCE_ID: "instance",
      AZURE_CLIENT_ID: "unrelated-oidc-client",
    });
    expect(mocks.managed).toHaveBeenCalledWith();
    expect(mocks.cli).not.toHaveBeenCalled();
    expect(config.authentication?.type).toBe("token-credential");
    expect(config.authentication?.options).not.toHaveProperty("token");
    expect(config.authentication?.options).toHaveProperty("credential");
  });
  it("uses Azure CLI locally and requires certificate validation with bounded timeouts", () => {
    const config = connectionConfig();
    expect(mocks.cli).toHaveBeenCalledWith({ processTimeoutInMs: 10000 });
    expect(mocks.managed).not.toHaveBeenCalled();
    expect(config.options).toMatchObject({
      encrypt: true,
      trustServerCertificate: false,
    });
    expect(config).toMatchObject({
      connectionTimeout: 15000,
      requestTimeout: 10000,
      pool: { min: 0, max: 3, acquireTimeoutMillis: 20000 },
    });
  });
});

describe("SQL authentication selection", () => {
  const local = {
    SQL_SERVER: "localhost",
    SQL_DATABASE: "called_together",
    SQL_AUTH: "sql-password",
    SQL_USER: "sa",
    SQL_PASSWORD: "local-only-password",
  };
  it("uses a SQL login without creating Azure credentials", () => {
    const config = connectionConfig(local);
    expect(mocks.cli).not.toHaveBeenCalled();
    expect(mocks.managed).not.toHaveBeenCalled();
    expect(config.authentication).toEqual({
      type: "default",
      options: { userName: "sa", password: "local-only-password" },
    });
    expect(config.port).toBe(1433);
    expect(config.options?.trustServerCertificate).toBe(false);
  });
  it("trusts a self-signed certificate only for an opted-in loopback SQL login", () => {
    const config = connectionConfig({
      ...local,
      SQL_PORT: "14333",
      SQL_TRUST_SERVER_CERTIFICATE: "1",
    });
    expect(config.port).toBe(14333);
    expect(config.options).toMatchObject({
      encrypt: true,
      trustServerCertificate: true,
    });
  });
  it.each([
    {
      ...local,
      SQL_SERVER: "example.database.windows.net",
      SQL_TRUST_SERVER_CERTIFICATE: "1",
    },
    { ...local, SQL_AUTH: "azure-cli", SQL_TRUST_SERVER_CERTIFICATE: "1" },
    { ...local, SQL_TRUST_SERVER_CERTIFICATE: "true" },
    { ...local, SQL_PASSWORD: "" },
    { ...local, SQL_PASSWORD: "Local$HOME-1234" },
    { ...local, SQL_PASSWORD: "Local#only-1234" },
    { ...local, SQL_PASSWORD: '"Local-only-1234"' },
    { ...local, SQL_PASSWORD: "Local only 1234" },
    { ...local, SQL_PASSWORD: "Short-1" },
    { ...local, SQL_USER: undefined },
    { ...local, SQL_PORT: "70000" },
    { ...local, SQL_AUTH: "client-secret" },
    { ...local, WEBSITE_INSTANCE_ID: "instance" },
    { ...local, SQL_AUTH: "azure-cli", WEBSITE_SITE_NAME: "site" },
  ])("rejects unsafe or incomplete authentication settings", (env) => {
    expect(() => connectionConfig(env)).toThrow(
      "SQL connection settings are missing or invalid.",
    );
  });
  it("honors an explicit Azure mode", () => {
    connectionConfig({ ...local, SQL_AUTH: "managed-identity" });
    expect(mocks.managed).toHaveBeenCalledWith();
    connectionConfig({ ...local, SQL_AUTH: "azure-cli" });
    expect(mocks.cli).toHaveBeenCalledWith({ processTimeoutInMs: 10000 });
  });
});

describe("certificate trust after a server redirect", () => {
  // A real, unconnected Tedious connection pins the internals the guard relies on.
  function trustingConnection() {
    return new Connection({
      server: "localhost",
      authentication: {
        type: "default",
        options: { userName: "sa", password: "local-only-password" },
      },
      options: { encrypt: true, trustServerCertificate: true },
    });
  }
  function reroute(connection: Connection, server: string) {
    connection.routingData = { server, port: 1433, instance: "" };
    connection.emit("rerouting");
  }
  it.each(["example.database.windows.net", "10.0.0.5", "LOCALHOST.evil.test"])(
    "validates the certificate of a non-loopback destination (%s)",
    (server) => {
      const connection = trustingConnection();
      guardCertificateTrust(connection);
      reroute(connection, server);
      expect(connection.config.options.trustServerCertificate).toBe(false);
    },
  );
  it("keeps trust for a loopback destination", () => {
    const connection = trustingConnection();
    guardCertificateTrust(connection);
    reroute(connection, "127.0.0.1");
    expect(connection.config.options.trustServerCertificate).toBe(true);
  });
  it("installs the guard on pool connections only when trust is enabled", () => {
    const local = {
      SQL_SERVER: "localhost",
      SQL_DATABASE: "called_together",
      SQL_AUTH: "sql-password",
      SQL_USER: "sa",
      SQL_PASSWORD: "local-only-password",
    };
    expect(connectionConfig(local).beforeConnect).toBeUndefined();
    expect(
      connectionConfig({ ...local, SQL_TRUST_SERVER_CERTIFICATE: "1" })
        .beforeConnect,
    ).toBe(guardCertificateTrust);
  });
});

describe("lazy SQL pool", () => {
  it("does not initialize at import or holder creation", () => {
    expect(database).toBeDefined();
    createDatabase();
    expect(mocks.Pool).not.toHaveBeenCalled();
    expect(mocks.managed).not.toHaveBeenCalled();
    expect(mocks.cli).not.toHaveBeenCalled();
  });
  it("shares a pending initialization and reuses its connected pool", async () => {
    const { pool } = poolFixture();
    let release!: () => void;
    pool.connect.mockReturnValue(
      new Promise<void>((resolve) => {
        release = resolve;
      }),
    );
    const connection = createDatabase();
    const first = connection.getPool();
    const second = connection.getPool();
    await Promise.resolve();
    expect(pool.connect).toHaveBeenCalledTimes(1);
    release();
    expect(await first).toBe(pool);
    expect(await second).toBe(pool);
    expect(await connection.getPool()).toBe(pool);
    expect(mocks.Pool).toHaveBeenCalledTimes(1);
    await connection.close();
    expect(pool.close).toHaveBeenCalledTimes(1);
  });
  it("closes failed initialization, discards its promise, and retries later", async () => {
    const { pool } = poolFixture();
    pool.connect.mockRejectedValueOnce(new Error("private connection details"));
    const connection = createDatabase();
    await expect(connection.getPool()).rejects.toThrow();
    expect(pool.close).toHaveBeenCalledTimes(1);
    expect(await connection.getPool()).toBe(pool);
    expect(mocks.Pool).toHaveBeenCalledTimes(2);
    await connection.close();
  });
  it("invalidates a pool after a background error so a later call can recover", async () => {
    const { pool } = poolFixture();
    const connection = createDatabase();
    await connection.getPool();
    const handler = pool.on.mock.calls[0]?.[1] as () => void;
    handler();
    expect(pool.close).toHaveBeenCalled();
    await connection.getPool();
    expect(mocks.Pool).toHaveBeenCalledTimes(2);
    await connection.close();
  });
});

describe("private operator verification", () => {
  it("runs SELECT 1, closes the pool, and prints only success", async () => {
    const { query, pool } = poolFixture();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(await verifySql(createDatabase())).toBe(0);
    expect(query).toHaveBeenCalledWith("SELECT 1 AS ok");
    expect(pool.close).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("SQL verification succeeded: ok=1.");
  });
  it("returns failure and closes connections without logging driver diagnostics", async () => {
    const { pool, query } = poolFixture();
    query.mockRejectedValue({ code: "ELOGIN", message: "SECRET TOKEN CONFIG" });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await verifySql(createDatabase())).toBe(1);
    expect(pool.close).toHaveBeenCalledTimes(1);
    expect(log.mock.calls.flat().join(" ")).not.toContain("SECRET");
    expect(log).toHaveBeenCalledWith(
      "SQL verification failed: check the selected identity and its database access.",
    );
  });
  it("rejects an unexpected result and reports cleanup failure as failure", async () => {
    const { pool, query } = poolFixture();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    query.mockResolvedValue({ recordset: [{ ok: 0 }] });
    expect(await verifySql(createDatabase())).toBe(1);
    query.mockResolvedValue({ recordset: [{ ok: 1 }] });
    pool.close.mockRejectedValue(new Error("SECRET"));
    expect(await verifySql(createDatabase())).toBe(1);
  });
  it("never includes arbitrary error codes or messages in sanitized diagnostics", () => {
    expect(
      sqlFailureMessage({ code: "secret", message: "secret" }),
    ).not.toContain("secret");
  });
});

describe("public article SELECT operator", () => {
  it.each([
    { rows: [] },
    { rows: [{ ArticleId: "DO NOT PRINT ARTICLE CONTENT" }] },
  ])(
    "accepts zero or one view row without logging content",
    async ({ rows }) => {
      const { query, pool } = poolFixture();
      query.mockResolvedValue({ recordset: rows });
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      expect(await verifySql(createDatabase(), "public-articles")).toBe(0);
      expect(query.mock.calls[0]![0]).toContain("SELECT TOP (1)");
      expect(query.mock.calls[0]![0]).toContain("FROM dbo.PublicArticles");
      expect(query.mock.calls[0]![0]).not.toMatch(/SELECT\s+\*/);
      expect(pool.close).toHaveBeenCalledTimes(1);
      expect(log).toHaveBeenCalledExactlyOnceWith(
        "PublicArticles SELECT verification succeeded (zero rows is valid).",
      );
    },
  );
  it("sanitizes permission errors and closes the pool", async () => {
    const { query, pool } = poolFixture();
    query.mockRejectedValue({
      code: "EREQUEST",
      message: "SELECT DENIED SECRET TOKEN",
    });
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    expect(await verifySql(createDatabase(), "public-articles")).toBe(1);
    expect(pool.close).toHaveBeenCalledTimes(1);
    expect(error.mock.calls.flat().join(" ")).not.toContain("SECRET");
  });
  it("requires the exact supported option", () => {
    expect(sqlVerificationMode([])).toBe("connection");
    expect(sqlVerificationMode(["--public-articles"])).toBe("public-articles");
    expect(() =>
      sqlVerificationMode(["--public-articles", "--force"]),
    ).toThrow();
    expect(() => sqlVerificationMode(["--unknown"])).toThrow();
  });
});
