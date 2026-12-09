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
import { GET, POST } from "../app/api/admin/articles/route";
import type { AdminSession } from "../domain/admin-auth";

const id = "11111111-1111-4111-8111-111111111111";
const rowVersion = Buffer.from("00000000000007d1", "hex");
const url = "https://localhost:3001/api/admin/articles";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(database.getPool).mockResolvedValue({
    request: () => new sql.Request(),
  } as sql.ConnectionPool);
  vi.mocked(requestAdminSession).mockResolvedValue({
    id: "session",
    roles: ["Writer"],
  } as unknown as AdminSession);
});
afterEach(() => vi.restoreAllMocks());

const post = async (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  vi.mocked(csrfForm).mockResolvedValue(form);
  return POST(new Request(url, { method: "POST" }));
};
const autosave = (fields: Record<string, string> = {}) =>
  post({
    action: "autosave",
    articleId: id,
    expectedRowVersion: "0x00000000000007d0",
    ...fields,
  });

it("creates an article and answers with its id", async () => {
  vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
    recordset: [{ id, rowVersion }],
  } as never);
  const response = await post({ action: "create", language: "en" });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    created: true,
    articleId: id,
    rowVersion: "0x00000000000007d1",
  });
});

it("tells a Writer without an author profile to create one first", async () => {
  vi.spyOn(sql.Request.prototype, "execute").mockRejectedValue(
    Object.assign(new sql.RequestError("Internal"), { number: 53312 }),
  );
  const response = await post({ action: "create", language: "en" });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    error: "Create your author profile first.",
  });
});

it("refuses a stale tab's autosave with a conflict", async () => {
  vi.spyOn(sql.Request.prototype, "execute").mockRejectedValue(
    Object.assign(
      new sql.RequestError(
        "Article changed in another tab. Reload before editing.",
      ),
      { number: 53309 },
    ),
  );
  const response = await autosave({ title: "Mine" });
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({
    error: "Article changed in another tab. Reload before editing.",
  });
});

it("saves the draft but reports a taken slug on the Slug field", async () => {
  vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
    recordset: [{ id, rowVersion, slug: "old", slugError: "taken" }],
  } as never);
  const response = await autosave({ slugMode: "set", slug: "spring-appeal" });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    saved: true,
    rowVersion: "0x00000000000007d1",
    slug: "old",
    slugError: "taken",
    field: "slug",
    error: "Another article already uses this address.",
  });
});

it("refuses an unsafe body on the Body field without saving", async () => {
  const execute = vi.spyOn(sql.Request.prototype, "execute");
  const body = JSON.stringify({
    version: 1,
    format: "called-together.rich-text",
    content: { type: "doc", content: [{ type: "script" }] },
  });
  const response = await autosave({ body });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ field: "body" });
  expect(execute).not.toHaveBeenCalled();
});

it("does not let an Administrator who is not a Writer search articles", async () => {
  vi.mocked(requestAdminSession).mockResolvedValue({
    id: "session",
    roles: ["Administrator"],
  } as unknown as AdminSession);
  const execute = vi.spyOn(sql.Request.prototype, "execute");
  const response = await GET(new Request(`${url}?q=appeal`));
  expect(response.status).toBe(403);
  expect(execute).not.toHaveBeenCalled();
});

it("refuses anonymous search", async () => {
  vi.mocked(requestAdminSession).mockResolvedValue(null);
  const response = await GET(new Request(`${url}?q=appeal`));
  expect(response.status).toBe(401);
});

const body =
  '{"version":1,"format":"called-together.rich-text","content":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hi"}]}]}}';
const draftRow = {
  id,
  language: "en",
  authorId: id,
  authorName: "María López",
  guest: 0,
  ownArticle: 1,
  createdYear: 2027,
  title: "Spring appeal",
  summary: "A summary",
  bodyJson: body,
  slug: "spring-appeal",
  status: "editing",
  rowVersion,
  updatedAt: new Date("2027-03-01T10:00:00Z"),
};

it("submits the Draft last seen and answers with the new token", async () => {
  const submission = "22222222-2222-4222-8222-222222222222";
  vi.spyOn(sql.Request.prototype, "execute")
    .mockResolvedValueOnce({ recordset: [draftRow] } as never)
    .mockResolvedValueOnce({
      recordset: [
        {
          id: submission,
          versionId: id,
          rowVersion: Buffer.from("00000000000007d2", "hex"),
        },
      ],
    } as never);
  const response = await post({
    action: "submit",
    articleId: id,
    expectedRowVersion: "0x00000000000007d1",
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    submitted: true,
    submissionId: submission,
    rowVersion: "0x00000000000007d2",
  });
});

it("relays why the database refused a submission", async () => {
  vi.spyOn(sql.Request.prototype, "execute")
    .mockResolvedValueOnce({ recordset: [draftRow] } as never)
    .mockRejectedValueOnce(
      Object.assign(
        new sql.RequestError(
          "Nothing to submit: the draft matches the published article.",
        ),
        { number: 53300 },
      ),
    );
  const response = await post({
    action: "submit",
    articleId: id,
    expectedRowVersion: "0x00000000000007d1",
  });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    error: "Nothing to submit: the draft matches the published article.",
  });
});

it("records requested changes for an independent Approver", async () => {
  vi.mocked(requestAdminSession).mockResolvedValue({
    id: "session",
    actorId: "reviewer",
    roles: ["Approver"],
  } as unknown as AdminSession);
  const submission = "22222222-2222-4222-8222-222222222222";
  const execute = vi
    .spyOn(sql.Request.prototype, "execute")
    .mockResolvedValueOnce({
      recordsets: [
        [
          {
            id,
            language: "en",
            ownerActorId: "owner",
            openSubmissionId: submission,
          },
        ],
        [
          {
            submissionId: submission,
            versionId: id,
            submittedByActorId: "owner",
            submittedAt: new Date("2027-03-01T10:00:00Z"),
          },
        ],
        [],
        [],
      ],
    } as never)
    .mockResolvedValueOnce({ recordset: [{ id: submission }] } as never);
  const response = await post({
    action: "request_changes",
    articleId: id,
    submissionId: submission,
    versionId: id,
    feedback: "Add a closing paragraph.",
    feedbackLanguage: "es",
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ reviewed: "request_changes" });
  expect(execute).toHaveBeenCalledTimes(2);
});

it.each([
  ["submit", ["Approver"], { expectedRowVersion: "0x00000000000007d1" }],
  [
    "request_changes",
    ["Writer"],
    {
      submissionId: id,
      versionId: id,
      feedback: "Mine",
      feedbackLanguage: "en",
    },
  ],
] as const)(
  "refuses a direct %s POST without the role, touching no data",
  async (action, roles, fields) => {
    vi.mocked(requestAdminSession).mockResolvedValue({
      id: "session",
      actorId: "actor",
      roles,
    } as unknown as AdminSession);
    const execute = vi.spyOn(sql.Request.prototype, "execute");
    const response = await post({ action, articleId: id, ...fields });
    expect(response.status).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  },
);
