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

// #85: the procedure raises 53310 for a taken name on autosave, copy, submit
// and approval. Every caller gets the same field error on Name.
it("turns the taken-name database error into a Name field error", async () => {
  vi.spyOn(sql.Request.prototype, "execute").mockRejectedValue(
    Object.assign(new sql.RequestError("Internal detail"), { number: 53310 }),
  );
  const content = {
    displayName: "jane  DOE",
    biography: "",
    photoUrl: "",
    photoAlt: "",
    affiliation: "",
  };
  const id = "11111111-1111-4111-8111-111111111111";
  for (const call of [
    () => profiles.autosave("session", id, null, content),
    () => profiles.copyToDraft("session", id, id, "0x0000000000000001"),
    () => profiles.submit("session", id, "0x0000000000000001"),
    () =>
      profiles.review("session", {
        profileId: id,
        submissionId: id,
        revisionId: id,
        outcome: "approved",
        feedback: null,
      }),
  ])
    await expect(call()).rejects.toMatchObject({
      message: "Another author already uses this name.",
      status: 400,
      field: "displayName",
    });
});
