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
  ...draft,
});

/** Answers each article action in turn; records what was posted. */
const stubServer = (answer: (form: FormData, n: number) => Response) => {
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

it("shows the Draft Status, a private preview link and no working Submit yet", async () => {
  stubServer((_, n) => saved(n + 1, "x"));
  renderWithProviders(
    <ArticleEditor article={article({ status: "changes_requested" })} />,
  );
  expect(screen.getByText("Changes requested")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: /Preview/ }).getAttribute("href"),
  ).toBe(`/admin/articles/${articleId}/preview`);
  expect(screen.queryByRole("button", { name: /Submit/ })).toBeNull();
});
