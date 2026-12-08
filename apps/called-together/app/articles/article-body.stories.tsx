import { Container } from "@mui/material";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThemeProvider } from "../theme-provider";
import { tokens } from "../design-tokens";
import type { ArticleBodyV1 } from "../../domain/editorial";
import { ArticleBody } from "./article-body";

const text = (value: string, marks?: unknown[]) =>
  marks ? { type: "text", text: value, marks } : { type: "text", text: value };
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });

/** Every version 1 element (app ADR 0001), with fictional copy. */
const everyElement: ArticleBodyV1 = {
  version: 1,
  format: "called-together.rich-text",
  content: {
    type: "doc",
    content: [
      paragraph(
        text(
          "Fictional opening paragraph used only to review the article body. It has ",
        ),
        text("bold", [{ type: "bold" }]),
        text(", "),
        text("italic", [{ type: "italic" }]),
        text(", "),
        text("underlined", [{ type: "underline" }]),
        text(" and "),
        text("struck", [{ type: "strike" }]),
        text(" words, a "),
        text("web link", [
          { type: "link", attrs: { href: "https://example.org" } },
        ]),
        text(" and an "),
        text("email link", [
          { type: "link", attrs: { href: "mailto:hello@example.org" } },
        ]),
        text("."),
      ),
      { type: "heading", attrs: { level: 2 }, content: [text("Section")] },
      paragraph(text("A paragraph under a level 2 heading.")),
      { type: "heading", attrs: { level: 3 }, content: [text("Part")] },
      {
        type: "bulletList",
        content: [
          { type: "listItem", content: [paragraph(text("A first point"))] },
          {
            type: "listItem",
            content: [
              paragraph(text("A second point with a nested list")),
              {
                type: "bulletList",
                content: [
                  { type: "listItem", content: [paragraph(text("Nested"))] },
                ],
              },
            ],
          },
        ],
      },
      { type: "heading", attrs: { level: 4 }, content: [text("Detail")] },
      {
        type: "orderedList",
        attrs: { start: 3 },
        content: [
          { type: "listItem", content: [paragraph(text("Step three"))] },
          { type: "listItem", content: [paragraph(text("Step four"))] },
        ],
      },
      {
        type: "blockquote",
        content: [paragraph(text("A fictional quotation for layout review."))],
      },
      { type: "horizontalRule" },
      {
        type: "image",
        attrs: {
          src: "https://placehold.co/960x540/png",
          alt: "Grey placeholder rectangle",
          caption: "A placeholder image with a caption",
        },
      },
      paragraph(text("A closing paragraph.")),
    ],
  } as unknown as ArticleBodyV1["content"],
};

const meta = {
  title: "Called Together/Article body",
  component: ArticleBody,
  decorators: [
    (Story) => (
      <ThemeProvider>
        <Container sx={{ py: tokens.layout.section }}>
          <Story />
        </Container>
      </ThemeProvider>
    ),
  ],
} satisfies Meta<typeof ArticleBody>;
export default meta;
type Story = StoryObj<typeof meta>;
export const EveryElement: Story = { args: { body: everyElement } };
