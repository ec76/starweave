import { afterEach, expect, it, vi } from "vitest";
import {
  bootstrapArguments,
  bootstrapFailureMessage,
  run,
} from "./bootstrap-admin.ts";
import { verifySql } from "./verify-sql.ts";
import { database } from "../server/database.js";
import { emailConfig } from "../server/admin/email-config.ts";
import { deliverAccountNotifications } from "../server/admin/notifications.ts";

vi.mock("server-only", () => ({}));
vi.mock("../server/admin/config.ts", () => ({ adminConfig: vi.fn() }));
vi.mock("../server/admin/email-config.ts", () => ({ emailConfig: vi.fn() }));
vi.mock("../server/admin/notifications.ts", () => ({
  deliverAccountNotifications: vi.fn(),
}));

const args = ["--email", "admin@example.invalid", "--name", "Admin", "--apply"];

function bootstrapFixture() {
  vi.stubEnv("SQL_SERVER", "localhost");
  vi.stubEnv("SQL_DATABASE", "bootstrap_test");
  vi.stubEnv("SQL_AUTH", "azure-cli");
  const request = {
    input: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue(undefined),
  };
  vi.spyOn(database, "getPool").mockResolvedValue({
    request: () => request,
  } as unknown as Awaited<ReturnType<typeof database.getPool>>);
  vi.spyOn(database, "close").mockResolvedValue(undefined);
  return request;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

it.each(["mailpit", "resend"] as const)(
  "reports the configured %s delivery",
  async (provider) => {
    const request = bootstrapFixture();
    vi.mocked(emailConfig).mockReturnValue(
      provider === "mailpit"
        ? { provider }
        : {
            provider,
            address: "sender@example.invalid",
            name: "Example",
            apiKey: "fixture",
            allowlist: null,
          },
    );
    vi.mocked(deliverAccountNotifications).mockResolvedValue(1);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await run(args);
    expect(request.execute).toHaveBeenCalledWith(
      "dbo.AuthBootstrapAdministrator",
    );
    expect(deliverAccountNotifications).toHaveBeenCalledWith(
      undefined,
      "admin@example.invalid",
    );
    expect(log).toHaveBeenLastCalledWith(
      expect.stringContaining(
        provider === "mailpit" ? "sent via Mailpit" : "sent via Resend",
      ),
    );
  },
);

it("reports the created account and directs the operator to retry delivery only", async () => {
  const request = bootstrapFixture();
  vi.mocked(emailConfig).mockReturnValue({ provider: "mailpit" });
  vi.mocked(deliverAccountNotifications).mockRejectedValue(
    new Error("private provider details"),
  );
  vi.spyOn(console, "log").mockImplementation(() => {});
  await expect(run(args)).rejects.toThrow(
    "Initial pending administrator created, but notification delivery did not complete. Retry delivery with npm run auth:notify --workspace=called-together -- --run using the same env file.",
  );
  expect(request.execute).toHaveBeenCalledExactlyOnceWith(
    "dbo.AuthBootstrapAdministrator",
  );
  expect(database.close).toHaveBeenCalledTimes(1);
});

it("refuses bootstrap and SQL verification on Render before opening a pool", async () => {
  vi.stubEnv("RENDER", "true");
  const getPool = vi.spyOn(database, "getPool");
  vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(run(args)).rejects.toThrow("authorized local operator");
  await expect(verifySql()).resolves.toBe(1);
  expect(getPool).not.toHaveBeenCalled();
});

const failureFor = (args: string[]) => {
  try {
    bootstrapArguments(args);
  } catch (error) {
    return bootstrapFailureMessage(error);
  }
  throw new Error("Expected the arguments to be refused.");
};

it.each([
  ["--name", ["--email", "admin@example.invalid", "--name", "^Eric^ Crews^"]],
  ["--email", ["--email", "^admin@example.invalid^", "--name", "Eric Crews"]],
])("tells the operator when %s carries a cmd.exe escape caret", (arg, args) => {
  // What the CLI prints, not only what the parser throws.
  const message = failureFor(args);
  expect(message).toContain(`${arg} contains "^"`);
  expect(message).toContain("cmd.exe's escape character");
});

it.each([
  ["DEL", "A\x7f"],
  ["C1 (U+0085)", "A\x85B"],
  ["C1 (U+009F)", "A\x9f"],
])("names the invalid argument and refuses %s in a name", (_label, name) => {
  expect(
    failureFor(["--email", "admin@example.invalid", "--name", name]),
  ).toMatch(/^Invalid --name\./);
});

it("keeps unexpected failures generic", () => {
  expect(
    bootstrapFailureMessage(new Error("SQL login failed for user x")),
  ).toBe(
    "Administrator bootstrap failed. Check arguments, identity, target, migrations and existing administrator state.",
  );
});
