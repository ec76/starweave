// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import type { ArticleReview, PendingArticle } from "../../../domain/articles";
import { ArticleReviewDetail, PendingArticles } from "./article-review";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const pending: PendingArticle = {
  id: "article-1",
  language: "es",
  title: "Llamado de primavera",
  authorName: "María López",
  guestAuthor: false,
  submissionId: "sub-2",
  submittedBy: "Wren Writer",
  submittedAt: "2026-12-08T10:00:00.000Z",
  published: true,
};
const review: ArticleReview = {
  id: "article-1",
  language: "es",
  authorName: "María López",
  guestAuthor: false,
  ownerActorId: "writer-actor",
  openSubmissionId: "sub-2",
  published: {
    slug: "spring-appeal",
    title: "Spring appeal",
    publishedAt: "2026-12-01T10:00:00.000Z",
  },
  submittedVersion: {
    submissionId: "sub-2",
    versionId: "ver-2",
    title: "Llamado de primavera",
    summary: "Un resumen",
    body: {
      version: 1,
      format: "called-together.rich-text",
      content: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Texto del artículo" }],
          },
        ],
      },
    },
    slug: "llamado-de-primavera",
    seoDescription: "",
    sharingImageUrl: "",
    sharingImageAlt: "",
    submittedByActorId: "writer-actor",
    submittedBy: "Wren Writer",
    submittedAt: "2026-12-08T10:00:00.000Z",
  },
  contributors: [{ actorId: "writer-actor", name: "Wren Writer" }],
  submissions: [
    {
      id: "sub-2",
      submittedBy: "Wren Writer",
      submittedAt: "2026-12-08T10:00:00.000Z",
      decision: null,
      feedback: null,
      feedbackLanguage: null,
      reviewedBy: null,
      decidedAt: null,
      selfReview: false,
      withdrawnAt: null,
    },
    {
      id: "sub-1",
      submittedBy: "Wren Writer",
      submittedAt: "2026-12-07T10:00:00.000Z",
      decision: null,
      feedback: null,
      feedbackLanguage: null,
      reviewedBy: null,
      decidedAt: null,
      selfReview: false,
      withdrawnAt: "2026-12-07T11:00:00.000Z",
    },
  ],
};
const stubFetch = (post: () => Response) => {
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.method === "POST"
      ? post()
      : Response.json({ csrfToken: "a".repeat(43) }),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};
const posts = (fetcher: ReturnType<typeof stubFetch>) =>
  fetcher.mock.calls
    .filter(([, options]) => options?.method === "POST")
    .map(([url, options]) => ({
      url,
      fields: Object.fromEntries(options!.body as FormData),
    }));
const requestButton = () =>
  screen.getByRole("button", { name: "Request changes" });

it("lists each Submission awaiting review with a link to read it", () => {
  renderWithProviders(<PendingArticles pending={[pending]} />);
  expect(
    screen
      .getByRole("link", { name: "Llamado de primavera" })
      .getAttribute("href"),
  ).toBe("/admin/article-reviews?article=article-1");
  expect(screen.getByText(/Submitted by Wren Writer/)).toBeTruthy();
  expect(screen.getByText("Replaces the published version.")).toBeTruthy();
});

it("says when nothing awaits review", () => {
  renderWithProviders(<PendingArticles pending={[]} />);
  expect(screen.getByText("No articles are awaiting review.")).toBeTruthy();
});

it("shows the Submitted Version and requests changes on exactly it, without an Approve control", async () => {
  const fetcher = stubFetch(() =>
    Response.json({ reviewed: "request_changes" }),
  );
  const user = userEvent.setup();
  renderWithProviders(
    <ArticleReviewDetail
      review={review}
      body={<p>Rendered on the server</p>}
      selfReview={false}
      canDecide
    />,
  );
  // The page renders the body on the server (app ADR 0001) and passes it in.
  expect(screen.getByText("Rendered on the server")).toBeTruthy();
  expect(screen.getByText("/articles/llamado-de-primavera")).toBeTruthy();
  expect(screen.getByText(/Withdrawn by an edit/)).toBeTruthy();
  expect(screen.queryByText(/Revision/)).toBeNull();
  expect(screen.queryByRole("button", { name: /Approve/ })).toBeNull();
  await vi.waitFor(() =>
    expect(requestButton().hasAttribute("disabled")).toBe(false),
  );
  await user.type(
    screen.getByRole("textbox", { name: "Feedback for the writer" }),
    "Add a closing paragraph.",
  );
  await user.click(requestButton());
  expect((await screen.findByRole("status")).textContent).toContain(
    "Changes requested. The writer can now see your feedback.",
  );
  expect(posts(fetcher)).toEqual([
    {
      url: "/api/admin/articles",
      fields: {
        action: "request_changes",
        articleId: "article-1",
        submissionId: "sub-2",
        versionId: "ver-2",
        feedback: "Add a closing paragraph.",
        // The article's language unless the Approver chooses another.
        feedbackLanguage: "es",
        csrfToken: "a".repeat(43),
      },
    },
  ]);
});

it("sends the feedback in the language the Approver chose", async () => {
  const fetcher = stubFetch(() =>
    Response.json({ reviewed: "request_changes" }),
  );
  const user = userEvent.setup();
  renderWithProviders(
    <ArticleReviewDetail review={review} selfReview={false} canDecide />,
  );
  await vi.waitFor(() =>
    expect(requestButton().hasAttribute("disabled")).toBe(false),
  );
  await user.click(screen.getByRole("radio", { name: "English" }));
  await user.type(
    screen.getByRole("textbox", { name: "Feedback for the writer" }),
    "Please add a closing paragraph.",
  );
  await user.click(requestButton());
  await screen.findByRole("status");
  expect(posts(fetcher)[0]!.fields.feedbackLanguage).toBe("en");
});

it("asks for feedback before requesting changes", async () => {
  const fetcher = stubFetch(() =>
    Response.json({ reviewed: "request_changes" }),
  );
  const user = userEvent.setup();
  renderWithProviders(
    <ArticleReviewDetail review={review} selfReview={false} canDecide />,
  );
  await vi.waitFor(() =>
    expect(requestButton().hasAttribute("disabled")).toBe(false),
  );
  await user.click(requestButton());
  expect(
    screen.getByText("Describe the changes needed before requesting them."),
  ).toBeTruthy();
  expect(posts(fetcher)).toEqual([]);
});

it("tells an author they cannot review their own article", () => {
  stubFetch(() => Response.json({}));
  renderWithProviders(
    <ArticleReviewDetail review={review} selfReview canDecide={false} />,
  );
  expect(
    screen.getByText(
      "You own, submitted or edited this article. Another Approver must review it.",
    ),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Request changes" })).toBeNull();
});

it("shows only the history when nothing awaits review", () => {
  renderWithProviders(
    <ArticleReviewDetail
      review={{ ...review, openSubmissionId: null, submittedVersion: null }}
      selfReview={false}
      canDecide
    />,
  );
  expect(
    screen.getByText(/No submission of this article is awaiting review/),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Request changes" })).toBeNull();
});
