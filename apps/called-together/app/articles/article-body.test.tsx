// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { ThemeProvider } from "../theme-provider";
import {
  articleBlockTypes,
  articleMarkTypes,
  type ArticleBlock,
} from "../../domain/article-body";
import type { ArticleBodyV1 } from "../../domain/editorial";
import { ArticleBody } from "./article-body";

afterEach(cleanup);

const text = (value: string, marks?: unknown[]) =>
  marks ? { type: "text", text: value, marks } : { type: "text", text: value };
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
function envelope(...content: unknown[]): ArticleBodyV1 {
  return {
    version: 1,
    format: "called-together.rich-text",
    content: { type: "doc", content } as unknown as ArticleBodyV1["content"],
  };
}
function renderBody(body: ArticleBodyV1) {
  return render(
    <ThemeProvider>
      <ArticleBody body={body} />
    </ThemeProvider>,
  );
}

describe("ArticleBody", () => {
  it("renders headings at their stored level below the page title", () => {
    renderBody(
      envelope(
        { type: "heading", attrs: { level: 2 }, content: [text("Section")] },
        { type: "heading", attrs: { level: 3 }, content: [text("Part")] },
        { type: "heading", attrs: { level: 4 }, content: [text("Detail")] },
      ),
    );
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Section",
    );
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Part");
    expect(screen.getByRole("heading", { level: 4 }).textContent).toBe(
      "Detail",
    );
  });

  it("renders lists, a numbered list's start, quotes and a divider", () => {
    renderBody(
      envelope(
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [paragraph(text("First point"))] },
            { type: "listItem", content: [paragraph(text("Second point"))] },
          ],
        },
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [{ type: "listItem", content: [paragraph(text("Third"))] }],
        },
        { type: "blockquote", content: [paragraph(text("Quoted words"))] },
        { type: "horizontalRule" },
      ),
    );
    const [bullets, numbers] = screen.getAllByRole("list");
    expect(bullets!.tagName).toBe("UL");
    expect(within(bullets!).getAllByRole("listitem")).toHaveLength(2);
    expect(numbers!.tagName).toBe("OL");
    expect(numbers!.getAttribute("start")).toBe("3");
    expect(screen.getByText("Quoted words").closest("blockquote")).not.toBe(
      null,
    );
    expect(screen.getByRole("separator").tagName).toBe("HR");
  });

  it("renders an image as a lazy figure with alt text and caption", () => {
    renderBody(
      envelope(
        {
          type: "image",
          attrs: {
            src: "https://images.example/garden.jpg",
            alt: "A garden path",
            caption: "The path in spring",
          },
        },
        {
          type: "image",
          attrs: { src: "https://images.example/hills.jpg", alt: "Hills" },
        },
      ),
    );
    const garden = screen.getByRole("img", { name: "A garden path" });
    expect(garden.getAttribute("src")).toBe(
      "https://images.example/garden.jpg",
    );
    expect(garden.getAttribute("loading")).toBe("lazy");
    expect(
      screen
        .getByText("The path in spring", { selector: "figcaption" })
        .closest("figure")!
        .contains(garden),
    ).toBe(true);
    const hills = screen.getByRole("img", { name: "Hills" });
    expect(hills.closest("figure")!.querySelector("figcaption")).toBeNull();
  });

  it("renders formatting and links, protecting the reader on web links", () => {
    renderBody(
      envelope(
        paragraph(
          text("Bold", [{ type: "bold" }]),
          text("Italic", [{ type: "italic" }]),
          text("Under", [{ type: "underline" }]),
          text("Struck", [{ type: "strike" }]),
          text("Read more", [
            { type: "bold" },
            { type: "link", attrs: { href: "https://example.org/more" } },
          ]),
          text("Write to us", [
            { type: "link", attrs: { href: "mailto:hello@example.org" } },
          ]),
        ),
      ),
    );
    expect(screen.getByText("Bold").tagName).toBe("STRONG");
    expect(screen.getByText("Italic").tagName).toBe("EM");
    expect(screen.getByText("Under").tagName).toBe("U");
    expect(screen.getByText("Struck").tagName).toBe("S");
    const more = screen.getByRole("link", { name: "Read more" });
    expect(more.getAttribute("href")).toBe("https://example.org/more");
    expect(more.getAttribute("rel")).toBe("noopener noreferrer");
    expect(within(more).getByText("Read more").tagName).toBe("STRONG");
    const mail = screen.getByRole("link", { name: "Write to us" });
    expect(mail.getAttribute("href")).toBe("mailto:hello@example.org");
    expect(mail.hasAttribute("rel")).toBe(false);
  });

  it("keeps empty paragraphs as spacing without inventing text", () => {
    const { container } = renderBody(
      envelope(paragraph(text("Before")), { type: "paragraph" }),
    );
    expect(container.querySelectorAll("p")).toHaveLength(2);
    expect(container.textContent).toBe("Before");
  });

  it("refuses a body outside the allowed elements instead of drawing it", () => {
    expect(() =>
      renderBody(envelope({ type: "script", text: "untrusted" })),
    ).toThrow(/not an element articles can contain/);
    expect(() =>
      renderBody(
        envelope(
          paragraph(
            text("Click", [
              { type: "link", attrs: { href: "javascript:alert(1)" } },
            ]),
          ),
        ),
      ),
    ).toThrow(/must start with/);
  });

  it("draws every element and formatting type the validator allows", () => {
    const samples: Record<ArticleBlock["type"], unknown> = {
      paragraph: paragraph(text("Paragraph sample")),
      heading: {
        type: "heading",
        attrs: { level: 2 },
        content: [text("Heading sample")],
      },
      bulletList: {
        type: "bulletList",
        content: [
          { type: "listItem", content: [paragraph(text("Bullet sample"))] },
        ],
      },
      orderedList: {
        type: "orderedList",
        content: [
          { type: "listItem", content: [paragraph(text("Number sample"))] },
        ],
      },
      blockquote: {
        type: "blockquote",
        content: [paragraph(text("Quote sample"))],
      },
      horizontalRule: { type: "horizontalRule" },
      image: {
        type: "image",
        attrs: { src: "https://images.example/a.jpg", alt: "Image sample" },
      },
    };
    expect(Object.keys(samples).sort()).toEqual([...articleBlockTypes].sort());
    for (const type of articleBlockTypes) {
      const { container } = renderBody(envelope(samples[type]));
      expect(
        container.querySelector("[data-article-body]")!.childElementCount,
      ).toBe(1);
      cleanup();
    }
    for (const type of articleMarkTypes) {
      const mark =
        type === "link"
          ? { type, attrs: { href: "https://example.org" } }
          : { type };
      renderBody(envelope(paragraph(text("Marked", [mark]))));
      expect(screen.getByText("Marked").tagName).not.toBe("P");
      cleanup();
    }
  });
});
