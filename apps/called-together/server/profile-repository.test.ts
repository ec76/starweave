import { afterEach, beforeEach, expect, it, vi } from "vitest";
import sql from "mssql";
vi.mock("server-only", () => ({}));
vi.mock("./database.ts", () => ({ database: { getPool: vi.fn() } }));
import { database } from "./database.ts";
import { profiles } from "./profiles/repository";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(database.getPool).mockResolvedValue({
    request: () => new sql.Request(),
  } as sql.ConnectionPool);
});
afterEach(() => vi.restoreAllMocks());

// The app and migration 0015 deploy separately: an app that sends @Query on
// every call would break every profile operation on a database without 0015.
it("binds the search text only for author search", async () => {
  const input = vi.spyOn(sql.Request.prototype, "input");
  const execute = vi
    .spyOn(sql.Request.prototype, "execute")
    .mockResolvedValue({ recordset: [], recordsets: [] } as never);
  await profiles.read("session", null);
  expect(input.mock.calls.map(([name]) => name)).not.toContain("Query");
  execute.mockResolvedValue({
    recordset: [
      {
        id: "a",
        displayName: "Jane Doe",
        guest: 1,
        own: 0,
        affiliation: null,
        hasMore: 0,
      },
    ],
  } as never);
  expect(await profiles.search("session", "doe", 1)).toEqual({
    authors: [
      {
        id: "a",
        displayName: "Jane Doe",
        guest: true,
        own: false,
        affiliation: "",
      },
    ],
    hasMore: false,
  });
  expect(input).toHaveBeenCalledWith("Query", expect.anything(), "doe");
});

it("takes whether more pages exist from the procedure", async () => {
  vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
    recordset: [
      {
        id: "a",
        displayName: "A",
        guest: 0,
        own: 0,
        affiliation: "",
        hasMore: 1,
      },
    ],
  } as never);
  expect((await profiles.search("session", "", 1)).hasMore).toBe(true);
});
