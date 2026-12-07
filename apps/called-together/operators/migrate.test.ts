import { execFileSync } from "node:child_process";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  Pool: vi.fn(),
  load: vi.fn(),
  cli: vi.fn(),
  managed: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("mssql", () => ({ default: { ConnectionPool: mocks.Pool } }));
vi.mock("@azure/identity", () => ({
  AzureCliCredential: mocks.cli,
  ManagedIdentityCredential: mocks.managed,
}));
vi.mock("./migrations.js", async (original) => ({
  ...(await original<typeof import("./migrations.js")>()),
  loadMigrations: mocks.load,
}));
import {
  credentialSource,
  migrate,
  migrationConfig,
  migrationMode,
} from "./migrate.js";
import { historyQuery, migration } from "./migrations.js";
const file = migration("0001_test.sql", "SELECT 1;");

it("loads an explicit env file and forwards the following apply flag to migrate", async () => {
  const directory = await mkdtemp(join(tmpdir(), "called-together-migrate-"));
  try {
    await mkdir(join(directory, "operators"));
    await mkdir(join(directory, "build/sql/operators"), { recursive: true });
    await copyFile(
      "operators/run-sql.mjs",
      join(directory, "operators/run-sql.mjs"),
    );
    await writeFile(
      join(directory, "build/sql/operators/migrate.js"),
      "console.log(JSON.stringify([process.env.CT_MIGRATION_FIXTURE, process.argv.slice(2)]));",
    );
    await writeFile(
      join(directory, ".env.demo"),
      "CT_MIGRATION_FIXTURE=demo\n",
    );
    await writeFile(
      join(directory, ".env.local"),
      "CT_MIGRATION_FIXTURE=local\n",
    );
    const { scripts } = JSON.parse(await readFile("package.json", "utf8"));
    const command = scripts["db:migrate"].split(" && ").at(-1);
    expect(command).toBe("node operators/run-sql.mjs migrate");
    const [target, args] = JSON.parse(
      execFileSync(
        process.execPath,
        [...command.split(" ").slice(1), "--env-file=.env.demo", "--apply"],
        { cwd: directory, encoding: "utf8" },
      ),
    );
    expect(target).toBe("demo");
    expect(migrationMode(args)).toBe("apply");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
function fixture(database = "example-db") {
  const batch = vi.fn().mockResolvedValue({ recordset: [] });
  const pool = {
    connect: vi.fn().mockResolvedValue(undefined),
    request: vi.fn(() => ({
      batch,
      query: vi.fn().mockResolvedValue({ recordset: [{ name: database }] }),
    })),
    close: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
  };
  mocks.Pool.mockImplementation(function () {
    return pool;
  });
  return { pool, batch };
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SQL_SERVER", "example.database.windows.net");
  vi.stubEnv("SQL_DATABASE", "example-db");
  vi.stubEnv("WEBSITE_INSTANCE_ID", "");
  vi.stubEnv("WEBSITE_SITE_NAME", "");
  mocks.cli.mockImplementation(function () {
    return { getToken: vi.fn() };
  });
  mocks.load.mockResolvedValue([file]);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
describe("private migration operator", () => {
  it("requires apply explicitly and refuses ambiguous or unknown flags", () => {
    expect(migrationMode([])).toBe("dry-run");
    expect(migrationMode(["--dry-run"])).toBe("dry-run");
    expect(migrationMode(["--status"])).toBe("status");
    expect(migrationMode(["--apply"])).toBe("apply");
    for (const args of [
      ["--status", "--apply"],
      ["--apply", "--dry-run"],
      ["--force"],
    ])
      expect(() => migrationMode(args)).toThrow();
  });
  it("uses CLI credentials with bounded timeouts and rejects App Service before credential construction", () => {
    expect(migrationConfig()).toMatchObject({
      requestTimeout: 120000,
      pool: { max: 1 },
    });
    expect(mocks.cli).toHaveBeenCalledTimes(1);
    mocks.cli.mockClear();
    expect(() => migrationConfig({ WEBSITE_SITE_NAME: "runtime" })).toThrow(
      /outside hosted environments/,
    );
    expect(() => migrationConfig({ RENDER: "true" })).toThrow(
      /outside hosted environments/,
    );
    expect(mocks.cli).not.toHaveBeenCalled();
    expect(mocks.managed).not.toHaveBeenCalled();
  });
  it("refuses managed identity and names the selected credential source", () => {
    const target = { SQL_SERVER: "localhost", SQL_DATABASE: "called_together" };
    expect(() =>
      migrationConfig({ ...target, SQL_AUTH: "managed-identity" }),
    ).toThrow(/never managed identity/);
    expect(mocks.managed).not.toHaveBeenCalled();
    const local = {
      ...target,
      SQL_AUTH: "sql-password",
      SQL_USER: "sa",
      SQL_PASSWORD: "Local-only-1234",
    };
    expect(migrationConfig(local).authentication?.type).toBe("default");
    expect(credentialSource("sql-password")).toBe("SQL login");
    expect(credentialSource("azure-cli")).toBe("Azure CLI developer");
  });
  it.each([{ args: [] }, { args: ["--status"] }, { args: ["--dry-run"] }])(
    "runs only a history read without the apply option ($args)",
    async ({ args }) => {
      const { pool, batch } = fixture();
      expect(await migrate(args)).toBe(0);
      expect(batch).toHaveBeenCalledExactlyOnceWith(historyQuery);
      expect(pool.close).toHaveBeenCalledTimes(1);
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining(
          "SQL target: server=example.database.windows.net",
        ),
      );
    },
  );
  it("prints the target before connecting, applies one batch and closes", async () => {
    const { pool, batch } = fixture();
    pool.connect.mockImplementation(async () => {
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining('database="example-db"; mode=apply'),
      );
    });
    expect(await migrate(["--apply"])).toBe(0);
    expect(batch).toHaveBeenCalledTimes(2);
    expect(pool.close).toHaveBeenCalledTimes(1);
  });
  it("stops before migration history or SQL when the connected database differs", async () => {
    const { pool, batch } = fixture("different-db");
    expect(await migrate(["--apply"])).toBe(1);
    expect(pool.request).toHaveBeenCalledTimes(1);
    expect(batch).not.toHaveBeenCalled();
    expect(pool.close).toHaveBeenCalledTimes(1);
  });
  it("fails closed for unknown options or App Service without opening a pool", async () => {
    fixture();
    expect(await migrate(["--force"])).toBe(1);
    expect(mocks.Pool).not.toHaveBeenCalled();
    vi.stubEnv("WEBSITE_INSTANCE_ID", "runtime");
    expect(await migrate(["--apply"])).toBe(1);
    expect(mocks.Pool).not.toHaveBeenCalled();
  });
  it("reports connection and batch failures without leaking driver data, retries or success logs", async () => {
    const { pool, batch } = fixture();
    batch.mockResolvedValueOnce({ recordset: [] }).mockRejectedValueOnce(
      Object.assign(new Error("sensitive outer SQL text"), {
        code: "EREQUEST",
        number: 51050,
        precedingErrors: [
          Object.assign(new Error("sensitive nested SQL text"), {
            number: 52050,
            state: 1,
            class: 16,
          }),
        ],
      }),
    );
    expect(await migrate(["--apply"])).toBe(1);
    expect(batch).toHaveBeenCalledTimes(2);
    expect(pool.close).toHaveBeenCalledTimes(1);
    const emitted = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(emitted).not.toContain("sensitive outer SQL text");
    expect(emitted).not.toContain("sensitive nested SQL text");
    expect(emitted).toContain('\\"number\\":52050');
    expect(vi.mocked(console.log).mock.calls.flat().join(" ")).not.toContain(
      "completed",
    );
    pool.connect.mockRejectedValueOnce(new Error("sensitive connection text"));
    expect(await migrate([])).toBe(1);
    expect(pool.close).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
      "sensitive connection text",
    );
  });
  // #85: a duplicate-name guard is written for the operator, so its list of
  // clashing Authors is shown; any other migration error stays hidden.
  it("shows the duplicate Author names guard's own message, and only that one", async () => {
    const failing = (number: number, text: string) =>
      Object.assign(
        new Error(
          `MIGRATION 16 0016_unique_author_names.sql stage=execute error=${number}: ${text}`,
        ),
        { code: "EREQUEST", number: 51998 },
      );
    const { batch } = fixture();
    batch
      .mockResolvedValueOnce({ recordset: [] })
      .mockRejectedValueOnce(
        failing(53311, 'Duplicate Author names: "jane doe" (a, b)'),
      )
      .mockResolvedValueOnce({ recordset: [] })
      .mockRejectedValueOnce(failing(2627, "sensitive key text"));
    expect(await migrate(["--apply"])).toBe(1);
    expect(await migrate(["--apply"])).toBe(1);
    const [guard, other] = vi
      .mocked(console.error)
      .mock.calls.map((call) => call.join(" "));
    expect(guard).toContain('Duplicate Author names: "jane doe" (a, b)');
    expect(guard).toContain("migration=16/0016_unique_author_names.sql");
    expect(other).not.toContain("sensitive key text");
  });
  it("redacts and flattens the guard's list before printing it", async () => {
    const { batch } = fixture();
    batch
      .mockResolvedValueOnce({ recordset: [] })
      .mockRejectedValueOnce(
        Object.assign(
          new Error(
            'MIGRATION 16 0016_unique_author_names.sql stage=execute error=53311: Duplicate Author names: "jane@example.invalid\u0007x" (a, b)\n' +
              "y".repeat(3000),
          ),
          { code: "EREQUEST", number: 51998 },
        ),
      );
    expect(await migrate(["--apply"])).toBe(1);
    const printed = vi.mocked(console.error).mock.calls.flat().join(" ");
    expect(printed).not.toContain("jane@example.invalid");
    expect(printed).toContain("[REDACTED]");
    expect(printed).not.toMatch(/[\x00-\x1f\x7f]/);
    expect(printed.length).toBeLessThan(1500);
  });
  it("treats cleanup failure as a failed command without emitting driver text", async () => {
    const { pool } = fixture();
    pool.close.mockRejectedValue(new Error("sensitive cleanup text"));
    expect(await migrate([])).toBe(1);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
      "sensitive cleanup text",
    );
  });
});
