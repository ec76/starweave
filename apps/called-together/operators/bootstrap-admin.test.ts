import { afterEach, expect, it, vi } from "vitest";
import { run } from "./bootstrap-admin.ts";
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

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

it.each(["mailpit", "resend"] as const)(
  "reports the configured %s delivery",
  async (provider) => {
    vi.stubEnv("SQL_SERVER", "localhost");
    vi.stubEnv("SQL_DATABASE", "bootstrap_test");
    vi.stubEnv("SQL_AUTH", "azure-cli");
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
    const request = {
      input: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue(undefined),
    };
    const getPool = vi.spyOn(database, "getPool");
    getPool.mockResolvedValue({ request: () => request } as unknown as Awaited<
      ReturnType<typeof database.getPool>
    >);
    vi.spyOn(database, "close").mockResolvedValue(undefined);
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

it("refuses bootstrap and SQL verification on Render before opening a pool", async () => {
  vi.stubEnv("RENDER", "true");
  const getPool = vi.spyOn(database, "getPool");
  vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(run(args)).rejects.toThrow("authorized local operator");
  await expect(verifySql()).resolves.toBe(1);
  expect(getPool).not.toHaveBeenCalled();
});
