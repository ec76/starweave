import { afterEach, beforeEach, expect, it, vi } from "vitest";
import sql from "mssql";
vi.mock("server-only", () => ({}));
vi.mock("./admin/access", () => ({ requestAdminSession: vi.fn() }));
vi.mock("./admin/config", () => ({ adminConfig: vi.fn() }));
vi.mock("./admin/handlers", async (original) => ({
  ...(await original<typeof import("./admin/handlers")>()),
  csrfForm: vi.fn(),
}));
vi.mock("./database.ts", () => ({ database: { getPool: vi.fn() } }));
import { requestAdminSession } from "./admin/access";
import { csrfForm } from "./admin/handlers";
import { database } from "./database.ts";
import { POST } from "../app/api/admin/profiles/route";
import type { AdminSession } from "../domain/admin-auth";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(database.getPool).mockResolvedValue({
    request: () => new sql.Request(),
  } as sql.ConnectionPool);
});
afterEach(() => vi.restoreAllMocks());

// #85: a taken name is a field error the editor can show on Name, the same
// for every role, never a generic "could not be saved" failure.
it.each([["Writer"], ["Writer", "Administrator"]])(
  "answers a taken name with a Name field error (%s)",
  async (...roles) => {
    vi.mocked(requestAdminSession).mockResolvedValue({
      id: "session",
      roles,
    } as unknown as AdminSession);
    const form = new FormData();
    form.set("action", "autosave");
    form.set("displayName", "Jane Doe");
    vi.mocked(csrfForm).mockResolvedValue(form);
    vi.spyOn(sql.Request.prototype, "execute").mockRejectedValue(
      Object.assign(new sql.RequestError("Internal detail"), { number: 53310 }),
    );
    const response = await POST(
      new Request("https://localhost:3001/api/admin/profiles", {
        method: "POST",
      }),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Another author already uses this name.",
      field: "displayName",
    });
  },
);

// #86 Add author: the new Guest Author's id, or the taken name on the Name field.
const addAuthor = async (execute: () => Promise<unknown>) => {
  vi.mocked(requestAdminSession).mockResolvedValue({
    id: "session",
    roles: ["Administrator", "Writer"],
  } as unknown as AdminSession);
  const form = new FormData();
  form.set("action", "add_author");
  form.set("displayName", " Grace Okafor ");
  vi.mocked(csrfForm).mockResolvedValue(form);
  const spy = vi
    .spyOn(sql.Request.prototype, "execute")
    .mockImplementation(execute as never);
  const response = await POST(
    new Request("https://localhost:3001/api/admin/profiles", {
      method: "POST",
    }),
  );
  return { response, spy };
};

it("adds a Guest Author and answers with its id", async () => {
  const id = "22222222-2222-4222-8222-222222222222";
  const { response, spy } = await addAuthor(async () => ({
    recordset: [{ id: id.toUpperCase() }],
    recordsets: [[{ id: id.toUpperCase() }]],
  }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ added: true, profileId: id });
  expect(spy).toHaveBeenCalledWith("dbo.AuthorProfileOperation");
});

it("answers Add author with a taken name as a Name field error", async () => {
  const { response } = await addAuthor(async () => {
    throw Object.assign(new sql.RequestError("Internal detail"), {
      number: 53310,
    });
  });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    error: "Another author already uses this name.",
    field: "displayName",
  });
});
