import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sql from "mssql";
vi.mock("server-only", () => ({}));
vi.mock("./database.ts", () => ({ database: { getPool: vi.fn() } }));
import { database } from "./database.ts";
import { articles } from "./articles/repository";
import { ArticleError } from "../domain/articles";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(database.getPool).mockResolvedValue({
    request: () => new sql.Request(),
  } as sql.ConnectionPool);
});
afterEach(() => vi.restoreAllMocks());

const id = "11111111-1111-4111-8111-111111111111";
const content = {
  title: "Spring appeal",
  summary: "",
  body: null,
  seoDescription: "",
  sharingImageUrl: "",
  sharingImageAlt: "",
};
const rowVersion = Buffer.from("00000000000007d1", "hex");
const failWith = (number: number, message = "") =>
  vi
    .spyOn(sql.Request.prototype, "execute")
    .mockRejectedValue(
      Object.assign(new sql.RequestError(message), { number }),
    );

describe("article repository", () => {
  it("sends generated slug candidates in order and reads back the kept slug", async () => {
    const input = vi.spyOn(sql.Request.prototype, "input");
    vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
      recordset: [{ id, rowVersion, slug: "spring-appeal-2", slugError: null }],
    } as never);
    expect(
      await articles.autosave("session", id, "0x00000000000007d0", content, {
        mode: "generate",
        candidates: ["spring-appeal", "spring-appeal-2"],
      }),
    ).toEqual({
      articleId: id,
      rowVersion: "0x00000000000007d1",
      slug: "spring-appeal-2",
      slugError: null,
    });
    expect(input).toHaveBeenCalledWith(
      "SlugMode",
      expect.anything(),
      "generate",
    );
    expect(input).toHaveBeenCalledWith(
      "SlugCandidates",
      expect.anything(),
      '["spring-appeal","spring-appeal-2"]',
    );
    expect(input).toHaveBeenCalledWith(
      "Title",
      expect.anything(),
      "Spring appeal",
    );
    expect(input).toHaveBeenCalledWith("BodyJson", expect.anything(), null);
  });

  it("reports a taken slug while keeping the previous one", async () => {
    vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
      recordset: [{ id, rowVersion, slug: "old", slugError: "taken" }],
    } as never);
    expect(
      await articles.autosave("session", id, "0x00000000000007d0", content, {
        mode: "set",
        slug: "spring-appeal",
      }),
    ).toMatchObject({ slug: "old", slugError: "taken" });
  });

  it.each([
    [53303, 403, undefined],
    [53309, 409, undefined],
    [53312, 400, undefined],
    [53313, 400, "slug"],
    [53300, 400, undefined],
    [53503, 503, undefined],
  ])(
    "turns database error %i into status %i",
    async (number, status, field) => {
      failWith(number, "Procedure message.");
      const error = await articles
        .create("session", "en", null)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ArticleError);
      expect(error).toMatchObject({ status, field });
    },
  );

  it("reads the draft with its published identity", async () => {
    vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
      recordset: [
        {
          id,
          language: "es",
          authorId: id,
          authorName: "María López",
          guest: 0,
          ownArticle: 1,
          createdYear: 2027,
          title: null,
          summary: null,
          bodyJson: null,
          slug: null,
          seoDescription: null,
          sharingImageUrl: null,
          sharingImageAlt: null,
          status: "editing",
          rowVersion,
          updatedAt: new Date("2027-03-01T10:00:00Z"),
          publishedSlug: null,
          publishedTitle: null,
          publishedAt: null,
        },
      ],
    } as never);
    expect(await articles.read("session", id)).toMatchObject({
      language: "es",
      authorName: "María López",
      guestAuthor: false,
      ownArticle: true,
      title: "",
      body: null,
      slug: "",
      rowVersion: "0x00000000000007d1",
      updatedAt: "2027-03-01T10:00:00.000Z",
      published: null,
    });
  });
});
