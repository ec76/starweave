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

  it("sends only the parameters 0018 knows for draft actions, so the app can deploy before 0019", async () => {
    const input = vi.spyOn(sql.Request.prototype, "input");
    vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
      recordset: [{ id, rowVersion, slug: "", slugError: null }],
    } as never);
    await articles.autosave("session", id, "0x00000000000007d0", content, {
      mode: "keep",
    });
    const names = input.mock.calls.map(([name]) => name);
    for (const added of [
      "SubmissionId",
      "ExpectedRevisionId",
      "Feedback",
      "FeedbackLanguage",
    ])
      expect(names).not.toContain(added);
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
  it("reads the Approver's feedback and the language it is written in", async () => {
    vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
      recordset: [
        {
          id,
          language: "en",
          status: "changes_requested",
          rowVersion,
          updatedAt: new Date("2027-03-01T10:00:00Z"),
          openSubmissionId: null,
          feedback: "Add a closing paragraph.",
          feedbackLanguage: "es",
          feedbackBy: "Ana Approver",
          feedbackAt: new Date("2027-03-02T09:00:00Z"),
        },
      ],
    } as never);
    expect(await articles.read("session", id)).toMatchObject({
      openSubmissionId: null,
      feedback: {
        text: "Add a closing paragraph.",
        language: "es",
        reviewedBy: "Ana Approver",
        decidedAt: "2027-03-02T09:00:00.000Z",
      },
    });
  });

  it("reads the open Submission's Submitted Version, its contributors and the history", async () => {
    const submission = "22222222-2222-4222-8222-222222222222";
    const at = new Date("2027-03-01T10:00:00Z");
    vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
      recordsets: [
        [
          {
            id,
            language: "es",
            authorName: "Invitada",
            guest: 1,
            ownerActorId: null,
            openSubmissionId: submission,
            publishedAt: null,
          },
        ],
        [
          {
            submissionId: submission,
            versionId: id,
            title: "Spring appeal",
            summary: "A summary",
            bodyJson:
              '{"version":1,"format":"called-together.rich-text","content":{"type":"doc","content":[]}}',
            slug: "spring-appeal",
            seoDescription: null,
            sharingImageUrl: null,
            sharingImageAlt: null,
            submittedByActorId: "writer",
            submittedBy: "Wren Writer",
            submittedAt: at,
          },
        ],
        [{ actorId: "writer", name: "Wren Writer" }],
        [
          {
            id: submission,
            submittedBy: "Wren Writer",
            submittedAt: at,
            decision: null,
            feedback: null,
            reviewedBy: null,
            decidedAt: null,
            selfReview: null,
            withdrawnAt: null,
          },
          {
            id,
            submittedBy: "Wren Writer",
            submittedAt: at,
            decision: "changes_requested",
            feedback: "Shorter",
            feedbackLanguage: "en",
            reviewedBy: "Ana Approver",
            decidedAt: at,
            selfReview: false,
            withdrawnAt: null,
          },
        ],
      ],
    } as never);
    const review = await articles.readForReview("session", id);
    expect(review).toMatchObject({
      guestAuthor: true,
      ownerActorId: null,
      openSubmissionId: submission,
      published: null,
      submittedVersion: {
        versionId: id,
        slug: "spring-appeal",
        seoDescription: "",
        submittedByActorId: "writer",
        submittedAt: "2027-03-01T10:00:00.000Z",
      },
      contributors: [{ actorId: "writer", name: "Wren Writer" }],
    });
    expect(review?.submittedVersion?.body).toEqual({
      version: 1,
      format: "called-together.rich-text",
      content: { type: "doc", content: [] },
    });
    expect(
      review?.submissions.map((record) => [
        record.decision,
        record.feedbackLanguage,
      ]),
    ).toEqual([
      [null, null],
      ["changes_requested", "en"],
    ]);
  });

  it("asks for changes on exactly the Submission and Submitted Version the Approver read, in the chosen language", async () => {
    const input = vi.spyOn(sql.Request.prototype, "input");
    vi.spyOn(sql.Request.prototype, "execute").mockResolvedValue({
      recordset: [{ id }],
    } as never);
    const submission = "22222222-2222-4222-8222-222222222222";
    await articles.requestChanges("session", {
      articleId: id,
      submissionId: submission,
      versionId: id,
      feedback: "Shorter",
      feedbackLanguage: "en",
    });
    expect(input).toHaveBeenCalledWith(
      "Action",
      expect.anything(),
      "request_changes",
    );
    expect(input).toHaveBeenCalledWith(
      "SubmissionId",
      expect.anything(),
      submission,
    );
    expect(input).toHaveBeenCalledWith(
      "ExpectedRevisionId",
      expect.anything(),
      id,
    );
    expect(input).toHaveBeenCalledWith(
      "Feedback",
      expect.anything(),
      "Shorter",
    );
  });
});
