import { Container } from "@mui/material";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThemeProvider } from "../../theme-provider";
import type { ArticleReview, PendingArticle } from "../../../domain/articles";
import { ArticleBody } from "../../articles/article-body";
import { ArticleReviewDetail, PendingArticles } from "./article-review";

// Fictional content used only to review the Approver's article pages.
const pending: PendingArticle[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    language: "en",
    title: "A fictional conversation notebook",
    authorName: "Example author (fictional)",
    guestAuthor: false,
    submissionId: "22222222-2222-4222-8222-222222222222",
    submittedBy: "Example writer (fictional)",
    submittedAt: "2026-12-08T10:00:00.000Z",
    published: true,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    language: "es",
    title: "Un cuaderno de conversación ficticio",
    authorName: "Autora invitada (ficticia)",
    guestAuthor: true,
    submissionId: "44444444-4444-4444-8444-444444444444",
    submittedBy: "Example writer (fictional)",
    submittedAt: "2026-12-08T11:00:00.000Z",
    published: false,
  },
];
const review: ArticleReview = {
  id: "11111111-1111-4111-8111-111111111111",
  language: "en",
  authorName: "Example author (fictional)",
  guestAuthor: false,
  ownerActorId: "55555555-5555-4555-8555-555555555555",
  openSubmissionId: "22222222-2222-4222-8222-222222222222",
  published: {
    slug: "a-fictional-notebook",
    title: "A fictional notebook",
    publishedAt: "2026-12-01T10:00:00.000Z",
  },
  submittedVersion: {
    submissionId: "22222222-2222-4222-8222-222222222222",
    versionId: "66666666-6666-4666-8666-666666666666",
    title: "A fictional conversation notebook",
    summary: "A fictional summary of what the article covers.",
    body: {
      version: 1,
      format: "called-together.rich-text",
      content: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "A fictional opening paragraph." }],
          },
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "A fictional section" }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: "More fictional text." }],
          },
        ],
      },
    },
    slug: "a-fictional-conversation-notebook",
    seoDescription: "",
    sharingImageUrl: "",
    sharingImageAlt: "",
    submittedByActorId: "55555555-5555-4555-8555-555555555555",
    submittedBy: "Example writer (fictional)",
    submittedAt: "2026-12-08T10:00:00.000Z",
  },
  contributors: [
    {
      actorId: "55555555-5555-4555-8555-555555555555",
      name: "Example writer (fictional)",
    },
  ],
  submissions: [
    {
      id: "22222222-2222-4222-8222-222222222222",
      submittedBy: "Example writer (fictional)",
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
      id: "77777777-7777-4777-8777-777777777777",
      submittedBy: "Example writer (fictional)",
      submittedAt: "2026-12-07T10:00:00.000Z",
      decision: "changes_requested",
      feedback: "Please add a closing paragraph.",
      feedbackLanguage: "en",
      reviewedBy: "Example approver (fictional)",
      decidedAt: "2026-12-07T12:00:00.000Z",
      selfReview: false,
      withdrawnAt: null,
    },
  ],
};

const meta = {
  title: "Called Together/Article reviews",
  decorators: [
    (Story) => (
      <ThemeProvider>
        <Container sx={{ py: 3 }}>
          <Story />
        </Container>
      </ThemeProvider>
    ),
  ],
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Pending: Story = {
  render: () => <PendingArticles pending={pending} />,
};
export const NothingPending: Story = {
  render: () => <PendingArticles pending={[]} />,
};
export const Review: Story = {
  render: () => (
    <ArticleReviewDetail
      review={review}
      body={<ArticleBody body={review.submittedVersion!.body!} />}
      selfReview={false}
      canDecide
    />
  ),
};
export const OwnArticle: Story = {
  render: () => (
    <ArticleReviewDetail
      review={review}
      body={<ArticleBody body={review.submittedVersion!.body!} />}
      selfReview
      canDecide={false}
    />
  ),
};
export const HistoryOnly: Story = {
  render: () => (
    <ArticleReviewDetail
      review={{ ...review, openSubmissionId: null, submittedVersion: null }}
      selfReview={false}
      canDecide
    />
  ),
};
