// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { describe, expect, it } from "vitest";
import { MarkdownText } from "./markdown-text";

function render(markdown: string) {
  return renderWithProviders(<MarkdownText markdown={markdown} />);
}

describe("MarkdownText", () => {
  it("makes each blank-line-separated block a paragraph, joining its lines", () => {
    const { container } = render("First line\nsame paragraph\r\n\r\nSecond");

    const paragraphs = [...container.querySelectorAll("p")].map(
      (p) => p.textContent,
    );
    expect(paragraphs).toEqual(["First line same paragraph", "Second"]);
  });

  it("offsets headings by one level, since the page title is the h1", () => {
    render("# Top\n\n## Middle\n\n### Bottom");

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Top");
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Middle",
    );
    expect(screen.getByRole("heading", { level: 4 })).toHaveTextContent(
      "Bottom",
    );
  });

  it("renders a block of > lines as one quote", () => {
    const { container } = render("> Be still,\n> and know");

    expect(container.querySelector("blockquote")).toHaveTextContent(
      "Be still, and know",
    );
  });

  it("renders a block of - or * lines as a list", () => {
    render("- Faith\n* Hope\n- Love");

    const items = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toEqual(["Faith", "Hope", "Love"]);
  });

  it("renders bold and italic text, nested", () => {
    const { container } = render("**bold _and italic_** then *italic*");

    expect(container.querySelector("strong")).toHaveTextContent(
      "bold and italic",
    );
    const emphasis = [...container.querySelectorAll("em")].map(
      (em) => em.textContent,
    );
    expect(emphasis).toEqual(["and italic", "italic"]);
  });

  it("links only to http and https addresses", () => {
    render(
      "[Safe](https://example.org/page) and [Old](http://example.org) " +
        "but not [Bad](javascript:alert(1))",
    );

    expect(screen.getByRole("link", { name: "Safe" })).toHaveAttribute(
      "href",
      "https://example.org/page",
    );
    expect(screen.getByRole("link", { name: "Old" })).toHaveAttribute(
      "href",
      "http://example.org",
    );
    expect(screen.queryByRole("link", { name: "Bad" })).toBeNull();
    expect(screen.getByText(/\[Bad\]\(javascript:alert\(1\)\)/)).toBeVisible();
  });

  it("shows HTML in the text as text, never as markup", () => {
    const { container } = render('<img src="x" onerror="alert(1)"> <b>hi</b>');

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container).toHaveTextContent('<img src="x" onerror="alert(1)">');
  });
});
