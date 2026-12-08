import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { articleService, type ArticleRepository } from "./articles/service";
import type { AdminSession } from "../domain/admin-auth";
import type { ArticleDraftSave, ArticleEditorView } from "../domain/articles";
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
