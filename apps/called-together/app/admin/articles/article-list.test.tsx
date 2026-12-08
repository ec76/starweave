// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import type {
  ArticleSearchPage,
  ArticleSearchResult,
} from "../../../domain/articles";
import { ArticleList } from "./article-list";
import { CreateArticle } from "./create-article";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
});

const result = (
  id: string,
  overrides: Partial<ArticleSearchResult> = {},
): ArticleSearchResult => ({
  id,
  language: "en",
  title: `Draft ${id}`,
  publishedTitle: null,
  slug: `draft-${id}`,
  publishedSlug: null,
  authorName: "Wren Writer",
  guestAuthor: false,
  status: "editing",
  updatedAt: "2026-12-08T10:00:00.000Z",
  publishedAt: null,
  ...overrides,
});

it("lists articles as links to their editors, with status and publication", () => {
  renderWithProviders(
    <ArticleList
      initial={{
        articles: [
          result("1", { status: "changes_requested" }),
          result("2", {
            title: "",
            publishedTitle: "Live title",
            publishedAt: "2026-12-01T10:00:00.000Z",
            language: "es",
          }),
        ],
        hasMore: false,
      }}
      search={vi.fn()}
    />,
  );
  const first = screen.getByRole("link", { name: "Draft 1" });
  expect(first.getAttribute("href")).toBe("/admin/articles/1");
  const items = screen.getAllByRole("listitem");
  expect(within(items[0]!).getByText("Changes requested")).toBeTruthy();
  // An untitled Draft is still reachable, by its published title.
  expect(screen.getByRole("link", { name: "Live title" })).toBeTruthy();
  expect(within(items[1]!).getByText("Published")).toBeTruthy();
  expect(within(items[1]!).getByText(/Español/)).toBeTruthy();
});

it("searches after typing stops and loads further pages", async () => {
  const search = vi.fn(
    async (query: string, page: number): Promise<ArticleSearchPage> => ({
      articles: [result(`${query}-${page}`)],
      hasMore: page === 1,
    }),
  );
  const user = userEvent.setup();
  renderWithProviders(
    <ArticleList initial={{ articles: [], hasMore: false }} search={search} />,
  );
  expect(screen.getByText(/No articles yet/)).toBeTruthy();
  await user.type(screen.getByRole("searchbox", { name: /Find/ }), "grace");
  expect(
    await screen.findByRole("link", { name: "Draft grace-1" }),
  ).toBeTruthy();
  expect(search).toHaveBeenLastCalledWith("grace", 1);
  await user.click(screen.getByRole("button", { name: "Load more" }));
  expect(
    await screen.findByRole("link", { name: "Draft grace-2" }),
  ).toBeTruthy();
  expect(screen.getByRole("link", { name: "Draft grace-1" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
});

/** Answers each article action; records what was posted. */
const stubServer = (answer: Response) => {
  const posts: FormData[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, options?: RequestInit) => {
      if (options?.method !== "POST")
        return Response.json({ csrfToken: "a".repeat(43) });
      posts.push(options.body as FormData);
      return answer;
    }),
  );
  return posts;
};

it("creates an article in the chosen language and opens its editor", async () => {
  const posts = stubServer(
    Response.json({ created: true, articleId: "new-id", rowVersion: "0x01" }),
  );
  const user = userEvent.setup();
  renderWithProviders(<CreateArticle canPickAuthor={false} />);
  await user.click(screen.getByRole("button", { name: "New article" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).queryByRole("combobox", { name: /Author/ })).toBeNull();
  await user.click(within(dialog).getByRole("radio", { name: "Español" }));
  await user.click(within(dialog).getByRole("button", { name: "Create" }));
  await vi.waitFor(() =>
    expect(push).toHaveBeenCalledWith("/admin/articles/new-id"),
  );
  expect(Object.fromEntries(posts[0]!)).toMatchObject({
    action: "create",
    language: "es",
  });
  expect(posts[0]!.has("authorId")).toBe(false);
});

it("explains when the Writer needs an author profile first", async () => {
  stubServer(
    Response.json(
      { error: "Create your author profile first." },
      { status: 400 },
    ),
  );
  const user = userEvent.setup();
  renderWithProviders(<CreateArticle canPickAuthor={false} />);
  await user.click(screen.getByRole("button", { name: "New article" }));
  await user.click(screen.getByRole("button", { name: "Create" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Create your author profile first.",
  );
  expect(
    screen.getByRole("link", { name: /author profile/i }).getAttribute("href"),
  ).toBe("/admin/profiles");
  expect(push).not.toHaveBeenCalled();
});
