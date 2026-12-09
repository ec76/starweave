import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { articleService, type ArticleRepository } from "./articles/service";
import type { AdminSession } from "../domain/admin-auth";
import type {
  ArticleDraftSave,
  ArticleEditorView,
  ArticleReview,
} from "../domain/articles";
import { AdminAccessError } from "../domain/accounts";
import { ArticleError } from "../domain/articles";

const session = (roles: AdminSession["roles"] = ["Writer"]): AdminSession => ({
  id: "session",
  userId: "user",
  actorId: "actor",
  email: "private@example.invalid",
  identity: { issuer: "fixture", subject: "user", displayName: "Account" },
  roles,
  expiresAt: Date.now() / 1000 + 1000,
});
const fake = (
  overrides: Partial<ArticleRepository> = {},
): ArticleRepository => ({
  create: vi.fn(),
  read: vi.fn(),
  autosave: vi.fn(),
  search: vi.fn(),
  submit: vi.fn(),
  reviewQueue: vi.fn(),
  readForReview: vi.fn(),
  requestChanges: vi.fn(),
  ...overrides,
});
const articleId = "11111111-1111-4111-8111-111111111111";
const token = "0x00000000000007d1" as const;
const saved: ArticleDraftSave = {
  articleId,
  rowVersion: token,
  slug: "",
  slugError: null,
};
const body = {
  version: 1,
  format: "called-together.rich-text",
  content: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Hi",
            marks: [
              {
                type: "link",
                attrs: { href: "https://example.org", target: "_blank" },
              },
            ],
          },
        ],
      },
    ],
  },
};
const draftForm = (fields: Record<string, string> = {}) => {
  const form = new FormData();
  form.set("articleId", articleId);
  form.set("expectedRowVersion", token);
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
};
const editor = (overrides: Partial<ArticleEditorView> = {}) =>
  ({
    id: articleId,
    authorName: "María López",
    createdYear: 2027,
    ...overrides,
  }) as ArticleEditorView;

describe("creating an article", () => {
  it("passes the chosen language and author to the repository", async () => {
    const create = vi.fn(async () => saved);
    const form = new FormData();
    form.set("language", "es");
    form.set("authorId", articleId);
    await articleService(fake({ create })).create(session(), form);
    expect(create).toHaveBeenCalledWith("session", "es", articleId);
  });
  it("asks for a language", async () => {
    const service = articleService(fake());
    await expect(
      service.create(session(), new FormData()),
    ).rejects.toMatchObject({ status: 400, field: "language" });
  });
  it("is refused to an Administrator who is not a Writer", async () => {
    const form = new FormData();
    form.set("language", "en");
    await expect(
      articleService(fake()).create(session(["Administrator"]), form),
    ).rejects.toBeInstanceOf(AdminAccessError);
  });
});

describe("autosaving a draft", () => {
  it("saves the draft as typed with a normalised body, ignoring supplied ownership", async () => {
    const autosave = vi.fn<ArticleRepository["autosave"]>(async () => saved);
    await articleService(fake({ autosave })).autosave(
      session(),
      draftForm({
        title: " Spring appeal ",
        body: JSON.stringify(body),
        actorId: "someone-else",
      }),
    );
    expect(autosave).toHaveBeenCalledWith(
      "session",
      articleId,
      token,
      {
        title: "Spring appeal",
        summary: "",
        body: {
          ...body,
          content: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [
                  {
                    type: "text",
                    text: "Hi",
                    marks: [
                      { type: "link", attrs: { href: "https://example.org" } },
                    ],
                  },
                ],
              },
            ],
          },
        },
        seoDescription: "",
        sharingImageUrl: "",
        sharingImageAlt: "",
      },
      { mode: "keep" },
    );
  });
  it("refuses a body with elements articles cannot contain", async () => {
    const autosave = vi.fn();
    const unsafe = {
      ...body,
      content: { type: "doc", content: [{ type: "iframe" }] },
    };
    await expect(
      articleService(fake({ autosave })).autosave(
        session(),
        draftForm({ body: JSON.stringify(unsafe) }),
      ),
    ).rejects.toMatchObject({ status: 400, field: "body" });
    expect(autosave).not.toHaveBeenCalled();
  });
  it("refuses a stale-looking token before reaching the database", async () => {
    await expect(
      articleService(fake()).autosave(
        session(),
        draftForm({ expectedRowVersion: "yesterday" }),
      ),
    ).rejects.toBeInstanceOf(ArticleError);
  });
});

describe("the slug", () => {
  it("sets a typed slug", async () => {
    const autosave = vi.fn<ArticleRepository["autosave"]>(async () => saved);
    await articleService(fake({ autosave })).autosave(
      session(),
      draftForm({ slugMode: "set", slug: " spring-appeal " }),
    );
    expect(autosave.mock.lastCall?.[4]).toEqual({
      mode: "set",
      slug: "spring-appeal",
    });
  });
  it("saves everything else when a typed slug is invalid, reporting it", async () => {
    const autosave = vi.fn<ArticleRepository["autosave"]>(async () => ({
      ...saved,
      slug: "old",
    }));
    const result = await articleService(fake({ autosave })).autosave(
      session(),
      draftForm({ title: "New", slugMode: "set", slug: "Spring Appeal!" }),
    );
    expect(autosave.mock.lastCall?.[4]).toEqual({ mode: "keep" });
    expect(autosave.mock.lastCall?.[3]).toMatchObject({ title: "New" });
    expect(result).toMatchObject({ slug: "old", slugError: "invalid" });
  });
  it("generates candidates from the title, the author's name and the year", async () => {
    const autosave = vi.fn<ArticleRepository["autosave"]>(async () => saved);
    const read = vi.fn<ArticleRepository["read"]>(async () => editor());
    await articleService(fake({ autosave, read })).autosave(
      session(),
      draftForm({ title: "Spring appeal", slugMode: "generate" }),
    );
    expect(read).toHaveBeenCalledWith("session", articleId);
    const change = autosave.mock.lastCall?.[4];
    expect(change).toMatchObject({ mode: "generate" });
    expect(
      change?.mode === "generate" && change.candidates.slice(0, 3),
    ).toEqual([
      "spring-appeal",
      "spring-appeal-maria-lopez",
      "spring-appeal-maria-lopez-2027",
    ]);
  });
  it("keeps the slug and says why when there is no title to generate from", async () => {
    const autosave = vi.fn<ArticleRepository["autosave"]>(async () => saved);
    const result = await articleService(
      fake({ autosave, read: vi.fn() }),
    ).autosave(session(), draftForm({ title: "  ", slugMode: "generate" }));
    expect(autosave.mock.lastCall?.[4]).toEqual({ mode: "keep" });
    expect(result).toMatchObject({ slugError: "untitled" });
  });
});

describe("searching articles", () => {
  it("passes a trimmed query and page", async () => {
    const search = vi.fn(async () => ({ articles: [], hasMore: false }));
    await articleService(fake({ search })).search(session(), " appeal ", "2");
    expect(search).toHaveBeenCalledWith("session", "appeal", 2);
  });
  it("refuses an invalid page", async () => {
    await expect(
      articleService(fake()).search(session(), "", "0"),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("submitting a draft", () => {
  const complete = editor({
    title: "Spring appeal",
    summary: "A summary",
    body: body as ArticleEditorView["body"],
    slug: "spring-appeal",
    rowVersion: token,
  });
  const form = () => {
    const value = new FormData();
    value.set("articleId", articleId);
    value.set("expectedRowVersion", token.toUpperCase().replace("0X", "0x"));
    return value;
  };
  it("submits exactly the Draft the writer last saw", async () => {
    const submit = vi.fn(async () => ({
      submissionId: "s",
      versionId: "r",
      rowVersion: token,
    }));
    const read = vi.fn(async () => complete);
    expect(
      await articleService(fake({ read, submit })).submit(session(), form()),
    ).toEqual({ submissionId: "s", versionId: "r", rowVersion: token });
    expect(submit).toHaveBeenCalledWith("session", articleId, token);
  });
  it("asks for a reload when the Draft changed since the writer saw it", async () => {
    const submit = vi.fn();
    const read = vi.fn(async () =>
      editor({ ...complete, rowVersion: "0x00000000000007d2" }),
    );
    await expect(
      articleService(fake({ read, submit })).submit(session(), form()),
    ).rejects.toMatchObject({ status: 409 });
    expect(submit).not.toHaveBeenCalled();
  });
  it.each([
    ["title", { title: " " }, "Add a title."],
    ["summary", { summary: "" }, "Add a summary."],
    [
      "body",
      {
        body: {
          version: 1,
          format: "called-together.rich-text",
          content: { type: "doc", content: [{ type: "paragraph" }] },
        },
      },
      "Write the article's body.",
    ],
    ["address", { slug: "" }, "Add an address."],
  ] as const)("refuses a Draft without a %s", async (_, change, message) => {
    const submit = vi.fn();
    const read = vi.fn(async () =>
      editor({ ...complete, ...change } as Partial<ArticleEditorView>),
    );
    await expect(
      articleService(fake({ read, submit })).submit(session(), form()),
    ).rejects.toMatchObject({ status: 400, message });
    expect(submit).not.toHaveBeenCalled();
  });
  it("needs the Writer role", async () => {
    await expect(
      articleService(fake()).submit(session(["Approver"]), form()),
    ).rejects.toBeInstanceOf(AdminAccessError);
  });
});

describe("requesting changes", () => {
  const submissionId = "2222aaaa-2222-4222-8222-22222222bbbb";
  const versionId = "3333cccc-3333-4333-8333-33333333dddd";
  const review = (overrides: Partial<ArticleReview> = {}) =>
    ({
      id: articleId,
      ownerActorId: "owner",
      openSubmissionId: submissionId,
      submittedVersion: {
        submissionId,
        versionId,
        submittedByActorId: "submitter",
      },
      contributors: [{ actorId: "contributor", name: "Contributor" }],
      ...overrides,
    }) as ArticleReview;
  const form = (feedback = "  Add a closing paragraph. ") => {
    const value = new FormData();
    value.set("articleId", articleId);
    value.set("submissionId", submissionId);
    value.set("versionId", versionId);
    value.set("feedback", feedback);
    value.set("feedbackLanguage", "en");
    return value;
  };
  it("records trimmed feedback, in its language, on exactly the Submitted Version the Approver read", async () => {
    const requestChanges = vi.fn(async () => undefined);
    const readForReview = vi.fn(async () => review());
    await articleService(
      fake({ readForReview, requestChanges }),
    ).requestChanges(session(["Approver"]), form());
    expect(requestChanges).toHaveBeenCalledWith("session", {
      articleId,
      submissionId,
      versionId,
      feedback: "Add a closing paragraph.",
      feedbackLanguage: "en",
    });
  });
  it("matches identifiers whatever their case, as SQL returns them in capitals", async () => {
    const requestChanges = vi.fn(async () => undefined);
    const readForReview = vi.fn(async () =>
      review({
        openSubmissionId: submissionId.toUpperCase(),
        submittedVersion: {
          submissionId: submissionId.toUpperCase(),
          versionId: versionId.toUpperCase(),
          submittedByActorId: "submitter",
        } as ArticleReview["submittedVersion"],
      }),
    );
    const value = form();
    value.set("submissionId", submissionId.toUpperCase());
    value.set("versionId", versionId.toUpperCase());
    await articleService(
      fake({ readForReview, requestChanges }),
    ).requestChanges(session(["Approver"]), value);
    expect(requestChanges).toHaveBeenCalled();
  });
  it("needs feedback", async () => {
    const requestChanges = vi.fn();
    await expect(
      articleService(
        fake({ readForReview: vi.fn(async () => review()), requestChanges }),
      ).requestChanges(session(["Approver"]), form("   ")),
    ).rejects.toMatchObject({ status: 400, field: "feedback" });
    expect(requestChanges).not.toHaveBeenCalled();
  });
  it.each(["", "fr"])(
    "needs the feedback's language (%j refused)",
    async (language) => {
      const requestChanges = vi.fn();
      const value = form();
      value.set("feedbackLanguage", language);
      await expect(
        articleService(
          fake({ readForReview: vi.fn(async () => review()), requestChanges }),
        ).requestChanges(session(["Approver"]), value),
      ).rejects.toMatchObject({ status: 400, field: "feedbackLanguage" });
      expect(requestChanges).not.toHaveBeenCalled();
    },
  );
  it.each([
    ["submissionId", "Invalid submission reference."],
    ["versionId", "Invalid Submitted Version reference."],
  ])("names a malformed %s in its error", async (key, message) => {
    const value = form();
    value.set(key, "not-an-id");
    await expect(
      articleService(fake()).requestChanges(session(["Approver"]), value),
    ).rejects.toMatchObject({ status: 400, message });
  });
  it("refuses a Submission that is no longer open", async () => {
    const requestChanges = vi.fn();
    const readForReview = vi.fn(async () =>
      review({ openSubmissionId: null, submittedVersion: null }),
    );
    await expect(
      articleService(fake({ readForReview, requestChanges })).requestChanges(
        session(["Approver"]),
        form(),
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(requestChanges).not.toHaveBeenCalled();
  });
  it.each(["owner", "submitter", "contributor"])(
    "refuses an Approver who is the %s without Administrator and Writer",
    async (actorId) => {
      const requestChanges = vi.fn();
      await expect(
        articleService(
          fake({ readForReview: vi.fn(async () => review()), requestChanges }),
        ).requestChanges({ ...session(["Approver"]), actorId }, form()),
      ).rejects.toBeInstanceOf(AdminAccessError);
      expect(requestChanges).not.toHaveBeenCalled();
    },
  );
  it("lets an Administrator who is also a Writer review their own work", async () => {
    const requestChanges = vi.fn(async () => undefined);
    await articleService(
      fake({ readForReview: vi.fn(async () => review()), requestChanges }),
    ).requestChanges(
      { ...session(["Approver", "Administrator", "Writer"]), actorId: "owner" },
      form(),
    );
    expect(requestChanges).toHaveBeenCalled();
  });
  it("needs the Approver role", async () => {
    await expect(
      articleService(fake()).requestChanges(session(["Writer"]), form()),
    ).rejects.toBeInstanceOf(AdminAccessError);
  });
});
