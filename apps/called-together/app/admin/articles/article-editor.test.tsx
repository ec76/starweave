// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import type { ArticleEditorView } from "../../../domain/articles";
import { ArticleEditor } from "./article-editor";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
// jsdom has no layout; ProseMirror asks for it when focusing and scrolling.
document.elementFromPoint ??= () => null;

const articleId = "22222222-2222-4222-8222-222222222222";
const token = (n: number) =>
  `0x${n.toString(16).padStart(16, "0")}` as ArticleEditorView["rowVersion"];
const article = (
  draft: Partial<ArticleEditorView> = {},
): ArticleEditorView => ({
  id: articleId,
  language: "en",
  authorId: "author-1",
  authorName: "Wren Writer",
  guestAuthor: false,
  ownArticle: true,
  createdYear: 2026,
  title: "",
  summary: "",
  body: null,
  slug: "",
  seoDescription: "",
  sharingImageUrl: "",
  sharingImageAlt: "",
  status: "editing",
  rowVersion: token(1),
  updatedAt: "2026-12-08T10:00:00.000Z",
  published: null,
  openSubmissionId: null,
  feedback: null,
  ...draft,
});

/** Answers each article action in turn; records what was posted. */
const stubServer = (
  answer: (form: FormData, n: number) => Response | Promise<Response>,
) => {
  const posts: FormData[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, options?: RequestInit) => {
      if (options?.method !== "POST")
        return Response.json({ csrfToken: "a".repeat(43) });
      posts.push(options.body as FormData);
      return answer(options.body as FormData, posts.length);
    }),
  );
  return posts;
};
const saved = (n: number, slug: string, extra: object = {}) =>
  Response.json({ saved: true, rowVersion: token(n), slug, ...extra });
const field = (name: string | RegExp) =>
  screen.getByRole("textbox", { name }) as HTMLInputElement;
const ready = () =>
  vi.waitFor(() => expect(field("Title").disabled).toBe(false));

it("autosaves the whole Draft and asks for an address from the first title", async () => {
  const posts = stubServer((_, n) => saved(n + 1, "a-first-title"));
  const user = userEvent.setup();
  renderWithProviders(
    <ArticleEditor article={article({ summary: "Kept summary" })} />,
  );
  await ready();
  await user.type(field("Title"), "A first title");
  await user.tab(); // Leaving the field saves at once.
  await vi.waitFor(() => expect(posts).toHaveLength(1));
  expect(Object.fromEntries(posts[0]!)).toEqual({
    action: "autosave",
    articleId,
    expectedRowVersion: token(1),
    title: "A first title",
    summary: "Kept summary",
    body: "",
    slugMode: "generate",
    seoDescription: "",
    sharingImageUrl: "",
    sharingImageAlt: "",
    csrfToken: "a".repeat(43),
  });
  expect(await screen.findByText(/^Saved/)).toBeTruthy();
  expect(field(/Address/).value).toBe("a-first-title");
  // With an address, later saves keep it and chain the new token.
  await user.type(field("Summary"), "!");
  await user.tab();
  await vi.waitFor(() => expect(posts).toHaveLength(2));
  expect(posts[1]!.get("slugMode")).toBe("keep");
  expect(posts[1]!.get("expectedRowVersion")).toBe(token(2));
});

it("saves a typed address, and shows why the server kept the previous one", async () => {
  const posts = stubServer((_, n) =>
    saved(n + 1, "old-address", {
      slugError: "taken",
      field: "slug",
      error: "Another article already uses this address.",
    }),
  );
  const user = userEvent.setup();
  renderWithProviders(
    <ArticleEditor article={article({ title: "T", slug: "old-address" })} />,
  );
  await ready();
  await user.clear(field(/Address/));
  await user.type(field(/Address/), "taken-address");
  await user.tab();
  await vi.waitFor(() => expect(posts).toHaveLength(1));
  expect(posts[0]!.get("slugMode")).toBe("set");
  expect(posts[0]!.get("slug")).toBe("taken-address");
  expect(
    await screen.findByText("Another article already uses this address."),
  ).toBeTruthy();
  // The rest of the Draft saved; the field keeps what was typed to correct it.
  expect(screen.getByText(/^Saved/)).toBeTruthy();
  expect(field(/Address/).value).toBe("taken-address");
  // An unrelated save keeps the address, the typed text and the reason.
  await user.type(field("Summary"), "More");
  await user.tab();
  await vi.waitFor(() => expect(posts).toHaveLength(2));
  expect(posts[1]!.get("slugMode")).toBe("keep");
  await vi.waitFor(() => expect(screen.getAllByText(/^Saved/)).toBeTruthy());
  expect(field(/Address/).value).toBe("taken-address");
  expect(
    screen.getByText("Another article already uses this address."),
  ).toBeTruthy();
});

it("generates the address once, even while more of the title is typed", async () => {
  let release!: () => void;
  const answered = new Promise<void>((resolve) => (release = resolve));
  const posts = stubServer((_, n) =>
    n === 1
      ? (answered.then(() => saved(2, "first")) as unknown as Response)
      : saved(n + 1, "first"),
  );
  const user = userEvent.setup();
  renderWithProviders(<ArticleEditor article={article()} />);
  await ready();
  await user.type(field("Title"), "First");
  await user.tab();
  await vi.waitFor(() => expect(posts).toHaveLength(1));
  // Typed while the first save, which generates the address, is in flight.
  await user.type(field("Title"), " and more");
  await user.tab();
  release();
  await vi.waitFor(() => expect(posts).toHaveLength(2));
  expect(posts[0]!.get("slugMode")).toBe("generate");
  expect(posts[1]!.get("slugMode")).toBe("keep");
  await vi.waitFor(() => expect(field(/Address/).value).toBe("first"));
});

it("regenerates the address from the title on request", async () => {
  const posts = stubServer((_, n) => saved(n + 1, "new-title"));
  const user = userEvent.setup();
  renderWithProviders(
    <ArticleEditor
      article={article({ title: "New title", slug: "old-address" })}
    />,
  );
  await ready();
  await user.click(screen.getByRole("button", { name: "Regenerate address" }));
  await vi.waitFor(() => expect(posts).toHaveLength(1));
  expect(posts[0]!.get("slugMode")).toBe("generate");
  await vi.waitFor(() => expect(field(/Address/).value).toBe("new-title"));
});

it("stops on a stale Draft and asks for a reload, keeping what was typed", async () => {
  stubServer(() =>
    Response.json(
      { error: "Article changed in another tab. Reload to continue." },
      { status: 409 },
    ),
  );
  const user = userEvent.setup();
  renderWithProviders(<ArticleEditor article={article({ title: "Mine" })} />);
  await ready();
  await user.type(field("Title"), " and more");
  await user.tab();
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Reload to continue");
  expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
  expect(field("Title").value).toBe("Mine and more");
});

it("shows the Draft Status and a private preview link", async () => {
  stubServer((_, n) => saved(n + 1, "x"));
  renderWithProviders(
    <ArticleEditor article={article({ status: "changes_requested" })} />,
  );
  expect(screen.getByText("Changes requested")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: /Preview/ }).getAttribute("href"),
  ).toBe(`/admin/articles/${articleId}/preview`);
});

const complete = (draft: Partial<ArticleEditorView> = {}) =>
  article({
    title: "Spring appeal",
    summary: "A summary",
    slug: "spring-appeal",
    body: {
      version: 1,
      format: "called-together.rich-text",
      content: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
        ],
      },
    },
    ...draft,
  });
const submitButton = () =>
  screen.getByRole("button", {
    name: "Submit for review",
  }) as HTMLButtonElement;

it("saves what was typed, then submits exactly that Draft by its token", async () => {
  const posts = stubServer((form, n) =>
    form.get("action") === "submit"
      ? Response.json({
          submitted: true,
          submissionId: "s",
          rowVersion: token(n + 1),
        })
      : saved(n + 1, "spring-appeal"),
  );
  const user = userEvent.setup();
  renderWithProviders(<ArticleEditor article={complete()} />);
  await ready();
  await user.type(field("Summary"), "!");
  await user.click(submitButton());
  await vi.waitFor(() => expect(posts).toHaveLength(2));
  expect(posts[0]!.get("action")).toBe("autosave");
  expect(Object.fromEntries(posts[1]!)).toEqual({
    action: "submit",
    articleId,
    expectedRowVersion: token(2),
    csrfToken: "a".repeat(43),
  });
  expect(await screen.findByText("Submitted for review")).toBeTruthy();
  expect(
    screen.getByText(
      "Submitted for review. Editing again will withdraw the submission.",
    ),
  ).toBeTruthy();
  expect(submitButton().disabled).toBe(true);
});

it("says what the Draft still needs before it can be submitted", async () => {
  stubServer((_, n) => saved(n + 1, "spring-appeal"));
  renderWithProviders(<ArticleEditor article={complete({ summary: "" })} />);
  await ready();
  expect(submitButton().disabled).toBe(true);
  expect(screen.getByText("Add a summary.")).toBeTruthy();
});

it("shows why the server refused a submission, and asks for a reload when stale", async () => {
  stubServer((form, n) =>
    form.get("action") !== "submit"
      ? saved(n + 1, "spring-appeal")
      : n === 1
        ? Response.json(
            {
              error:
                "Nothing to submit: the draft matches the published article.",
            },
            { status: 400 },
          )
        : Response.json(
            { error: "Article changed. Reload before submitting." },
            { status: 409 },
          ),
  );
  const user = userEvent.setup();
  renderWithProviders(<ArticleEditor article={complete()} />);
  await ready();
  await user.click(submitButton());
  expect(
    await screen.findByText(
      "Nothing to submit: the draft matches the published article.",
    ),
  ).toBeTruthy();
  await user.click(submitButton());
  expect(await screen.findByRole("button", { name: "Reload" })).toBeTruthy();
});

it("warns that an edit withdraws the submission, then confirms it once saved", async () => {
  let release!: () => void;
  const answered = new Promise<void>((resolve) => (release = resolve));
  stubServer(async (_, n) => {
    await answered;
    return saved(n + 1, "spring-appeal");
  });
  const user = userEvent.setup();
  renderWithProviders(
    <ArticleEditor
      article={complete({ status: "submitted", openSubmissionId: "s" })}
    />,
  );
  await ready();
  expect(
    screen.getByText(
      "An Approver will review it. Editing withdraws it from review.",
    ),
  ).toBeTruthy();
  await user.type(field("Title"), "!");
  await user.tab();
  expect(
    screen.getByText(
      "Your edit will withdraw the submission from review once it is saved.",
    ),
  ).toBeTruthy();
  release();
  expect(
    await screen.findByText(
      "Your edit withdrew the submission from review. Submit again when ready.",
    ),
  ).toBeTruthy();
  expect(screen.getByText("Editing")).toBeTruthy();
});

it("keeps the Approver's feedback through edits, in its language, until the Draft is submitted again", async () => {
  stubServer((form, n) =>
    form.get("action") === "submit"
      ? Response.json({
          submitted: true,
          submissionId: "s",
          rowVersion: token(n + 1),
        })
      : saved(n + 1, "spring-appeal"),
  );
  const user = userEvent.setup();
  renderWithProviders(
    <ArticleEditor
      article={complete({
        language: "es",
        status: "changes_requested",
        feedback: {
          text: "Add a closing paragraph.",
          language: "en",
          reviewedBy: "Ana Approver",
          decidedAt: "2026-12-08T11:00:00.000Z",
        },
      })}
    />,
  );
  await ready();
  const feedback = screen.getByText("Add a closing paragraph.");
  expect(feedback.getAttribute("lang")).toBe("en");
  expect(screen.getByText(/Changes requested by Ana Approver/)).toBeTruthy();
  await user.type(field("Title"), "!");
  await user.tab();
  await vi.waitFor(() => expect(screen.getByText("Editing")).toBeTruthy());
  expect(screen.getByText(/Changes requested by Ana Approver/)).toBeTruthy();
  await user.click(submitButton());
  await vi.waitFor(() =>
    expect(screen.queryByText(/Changes requested by/)).toBeNull(),
  );
});

it("holds Submit while the address shown is not the one saved", async () => {
  const posts = stubServer((_, n) =>
    saved(n + 1, "spring-appeal", {
      slugError: "taken",
      field: "slug",
      error: "Another article already uses this address.",
    }),
  );
  const user = userEvent.setup();
  renderWithProviders(<ArticleEditor article={complete()} />);
  await ready();
  await user.clear(field(/Address/));
  await user.type(field(/Address/), "taken-address");
  await user.tab();
  expect(
    await screen.findByText("Another article already uses this address."),
  ).toBeTruthy();
  // Submitting now would send the previous address, not the one shown.
  expect(submitButton().disabled).toBe(true);
  expect(screen.getByText("Fix the address before submitting.")).toBeTruthy();
  expect(posts.every((form) => form.get("action") === "autosave")).toBe(true);
});
