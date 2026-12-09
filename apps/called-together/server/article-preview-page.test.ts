import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import type { AdminSession } from "../domain/admin-auth";
import type { ArticleEditorView } from "../domain/articles";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  read: vi.fn(),
  redirect: vi.fn((_: string): never => {
    throw new Error("TEST_REDIRECT");
  }),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("./admin/access", () => ({ currentAdminSession: mocks.session }));
vi.mock("./articles/repository", () => ({ articles: { read: mocks.read } }));
vi.spyOn(console, "error").mockImplementation(() => {});
import PreviewPage, { metadata } from "../app/admin/articles/[id]/preview/page";

const id = "33333333-3333-4333-8333-333333333333";
const writer = {
  id: "session-1",
  roles: ["Writer"],
} as unknown as AdminSession;
const draft: ArticleEditorView = {
  id,
  language: "es",
  authorId: "author-1",
  authorName: "Wren Writer",
  guestAuthor: false,
  ownArticle: true,
  createdYear: 2026,
  title: "Borrador privado",
  summary: "Resumen",
  body: {
    version: 1,
    format: "called-together.rich-text",
    content: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Sección" }],
        },
      ],
    },
  },
  slug: "borrador-privado",
  seoDescription: "",
  sharingImageUrl: "",
  sharingImageAlt: "",
  status: "editing",
  rowVersion: "0x0000000000000001",
  updatedAt: "2026-12-08T10:00:00.000Z",
  published: null,
  openSubmissionId: null,
  feedback: null,
};
const render = async () =>
  renderToStaticMarkup(await PreviewPage({ params: Promise.resolve({ id }) }));

beforeEach(() => {
  mocks.session.mockReset();
  mocks.read.mockReset();
  mocks.redirect.mockClear();
});

it("sends anonymous visitors to sign in and reads no Draft", async () => {
  mocks.session.mockResolvedValue(null);
  await expect(render()).rejects.toThrow("TEST_REDIRECT");
  expect(mocks.redirect).toHaveBeenCalledWith(
    `/admin/login?returnTo=${encodeURIComponent(`/admin/articles/${id}/preview`)}`,
  );
  expect(mocks.read).not.toHaveBeenCalled();
});

it("shows nothing of a Draft the session may not read", async () => {
  mocks.session.mockResolvedValue(writer);
  mocks.read.mockResolvedValue(null);
  const html = await render();
  expect(mocks.read).toHaveBeenCalledWith("session-1", id);
  expect(html).toContain("Preview unavailable");
  expect(html).not.toContain("Borrador");
});

it("refuses an account without the Writer role before reading", async () => {
  mocks.session.mockResolvedValue({ ...writer, roles: ["Approver"] });
  const html = await render();
  expect(mocks.read).not.toHaveBeenCalled();
  expect(html).toContain("Preview unavailable");
});

it("renders the Draft through the shared renderer, marked as unpublished", async () => {
  mocks.session.mockResolvedValue(writer);
  mocks.read.mockResolvedValue(draft);
  const html = await render();
  expect(html).toContain("Preview — not published");
  expect(html).toMatch(/<article[^>]*lang="es"/);
  expect(html).toContain("<h1");
  expect(html).toMatch(/<h2[^>]*>Sección<\/h2>/);
  expect(metadata.robots).toEqual({ index: false, follow: false });
});
