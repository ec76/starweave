import { Container } from "@mui/material";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThemeProvider } from "../../theme-provider";
import type {
  ArticleEditorView,
  ArticleSearchResult,
} from "../../../domain/articles";
import type { ArticleBodyV1 } from "../../../domain/editorial";
import { ArticleEditor } from "./article-editor";
import { ArticleList } from "./article-list";
import { DraftPreview } from "./draft-preview";

// Fictional content used only to review the article workspace.
const body: ArticleBodyV1 = {
  version: 1,
  format: "called-together.rich-text",
  content: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "A fictional opening paragraph with " },
          { type: "text", text: "bold", marks: [{ type: "bold" }] },
          { type: "text", text: " and " },
          {
            type: "text",
            text: "a link",
            marks: [{ type: "link", attrs: { href: "https://example.org" } }],
          },
          { type: "text", text: "." },
        ],
      },
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "A fictional section" }],
      },
      {
        type: "bulletList",
        content: ["First point", "Second point"].map((text) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text }] }],
        })),
      },
    ],
  } as unknown as ArticleBodyV1["content"],
};
const article: ArticleEditorView = {
  id: "22222222-2222-4222-8222-222222222222",
  language: "en",
  authorId: "author-1",
  authorName: "Example author (fictional)",
  guestAuthor: false,
  ownArticle: true,
  createdYear: 2026,
  title: "A fictional conversation notebook",
  summary: "Fictional summary used only to review the editor.",
  body,
  slug: "a-fictional-conversation-notebook",
  seoDescription: "",
  sharingImageUrl: "",
  sharingImageAlt: "",
  status: "editing",
  rowVersion: "0x00000000000007d1",
  updatedAt: "2026-12-08T10:00:00.000Z",
  published: null,
  openSubmissionId: null,
  feedback: null,
};
const result = (
  id: string,
  overrides: Partial<ArticleSearchResult> = {},
): ArticleSearchResult => ({
  id,
  language: "en",
  title: "A fictional conversation notebook",
  publishedTitle: null,
  slug: "a-fictional-conversation-notebook",
  publishedSlug: null,
  authorName: "Example author (fictional)",
  guestAuthor: false,
  status: "editing",
  updatedAt: "2026-12-08T10:00:00.000Z",
  publishedAt: null,
  ...overrides,
});

const meta = {
  title: "Called Together/Articles admin",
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

export const NewDraft: Story = {
  render: () => (
    <ArticleEditor
      article={{ ...article, title: "", summary: "", body: null, slug: "" }}
    />
  ),
};
export const ChangesRequested: Story = {
  render: () => (
    <ArticleEditor
      article={{
        ...article,
        status: "changes_requested",
        feedback: {
          text: "Please add a closing paragraph and check the link.",
          language: "en",
          reviewedBy: "Example approver (fictional)",
          decidedAt: "2026-12-08T11:00:00.000Z",
        },
      }}
    />
  ),
};
export const Submitted: Story = {
  render: () => (
    <ArticleEditor
      article={{
        ...article,
        status: "submitted",
        openSubmissionId: "44444444-4444-4444-8444-444444444444",
      }}
    />
  ),
};
export const PublishedWithNewAddress: Story = {
  render: () => (
    <ArticleEditor
      article={{
        ...article,
        slug: "a-renamed-notebook",
        published: {
          slug: "a-fictional-conversation-notebook",
          title: "A fictional conversation notebook",
          publishedAt: "2026-12-01T10:00:00.000Z",
        },
      }}
    />
  ),
};
export const List: Story = {
  render: () => (
    <ArticleList
      search={async () => ({ articles: [], hasMore: false })}
      initial={{
        articles: [
          result("1", { status: "changes_requested" }),
          result("2", {
            language: "es",
            title: "Un cuaderno imaginario",
            authorName: "Nombre de autor (ficticio)",
            guestAuthor: true,
            publishedAt: "2026-12-01T10:00:00.000Z",
            publishedTitle: "Un cuaderno imaginario",
          }),
          result("3", { title: "" }),
        ],
        hasMore: true,
      }}
    />
  ),
};
export const EmptyList: Story = {
  render: () => <ArticleList initial={{ articles: [], hasMore: false }} />,
};
export const Preview: Story = {
  render: () => <DraftPreview article={article} />,
};
