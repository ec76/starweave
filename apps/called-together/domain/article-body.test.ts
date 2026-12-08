import { describe, expect, it } from "vitest";
import { parseArticleBody } from "./article-body.js";

const envelope = (content: unknown[]) => ({
  version: 1,
  format: "called-together.rich-text",
  content: { type: "doc", content },
});
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const text = (value: string, marks?: unknown[]) =>
  marks ? { type: "text", text: value, marks } : { type: "text", text: value };
const problem = (value: unknown) => {
  const result = parseArticleBody(value);
  return result.ok ? null : result.problem;
};

describe("parseArticleBody", () => {
  it("accepts every version 1 element and mark", () => {
    const body = envelope([
      { type: "heading", attrs: { level: 2 }, content: [text("Why")] },
      paragraph(
        text("Bold", [{ type: "bold" }]),
        text(" italic", [{ type: "italic" }, { type: "underline" }]),
        text(" gone", [{ type: "strike" }]),
        text(" link", [
          { type: "link", attrs: { href: "https://example.org/a" } },
        ]),
      ),
      {
        type: "bulletList",
        content: [{ type: "listItem", content: [paragraph(text("One"))] }],
      },
      {
        type: "orderedList",
        attrs: { start: 3 },
        content: [{ type: "listItem", content: [paragraph(text("Three"))] }],
      },
      { type: "blockquote", content: [paragraph(text("Quoted"))] },
      { type: "horizontalRule" },
      {
        type: "image",
        attrs: {
          src: "https://example.org/p.jpg",
          alt: "A choir",
          caption: "Easter",
        },
      },
      { type: "paragraph" },
    ]);
    expect(parseArticleBody(body)).toEqual({
      ok: true,
      body,
      document: body.content,
    });
  });

  it("keeps only allowed attributes, dropping editor defaults", () => {
    const result = parseArticleBody(
      envelope([
        paragraph(
          text("x", [
            {
              type: "link",
              attrs: {
                href: "mailto:a@example.org",
                target: "_blank",
                rel: "noopener noreferrer nofollow",
                class: null,
              },
            },
          ]),
        ),
        {
          type: "orderedList",
          attrs: { start: 1, type: null },
          content: [{ type: "listItem", content: [paragraph(text("a"))] }],
        },
      ]),
    );
    expect(result.ok && result.body).toEqual(
      envelope([
        paragraph(
          text("x", [
            { type: "link", attrs: { href: "mailto:a@example.org" } },
          ]),
        ),
        {
          type: "orderedList",
          attrs: { start: 1 },
          content: [{ type: "listItem", content: [paragraph(text("a"))] }],
        },
      ]),
    );
  });

  it("refuses elements and marks outside version 1", () => {
    expect(problem(envelope([{ type: "table", content: [] }]))).toMatch(
      /table/,
    );
    expect(
      problem(envelope([{ type: "heading", attrs: { level: 1 } }])),
    ).toMatch(/heading/i);
    expect(
      problem(envelope([paragraph(text("x", [{ type: "textStyle" }]))])),
    ).toMatch(/textStyle/);
    expect(problem(envelope([paragraph({ type: "image" })]))).toBeTruthy();
  });

  it("refuses unsafe link and image addresses", () => {
    const link = (href: string) =>
      problem(
        envelope([paragraph(text("x", [{ type: "link", attrs: { href } }]))]),
      );
    expect(link("javascript:alert(1)")).toMatch(/link/i);
    expect(link("data:text/html,x")).toMatch(/link/i);
    expect(link("http://example.org")).toBeNull();
    const image = (src: string, alt = "Alt") =>
      problem(envelope([{ type: "image", attrs: { src, alt } }]));
    expect(image("http://example.org/p.jpg")).toMatch(/https/i);
    expect(image("https://example.org/p.jpg", "  ")).toMatch(/alt/i);
  });

  it("refuses a wrong envelope and control characters", () => {
    expect(problem({ version: 2, format: "x", content: {} })).toBeTruthy();
    expect(problem(envelope([paragraph(text("a\u0000b"))]))).toBeTruthy();
    expect(problem(envelope([paragraph(text(""))]))).toBeTruthy();
  });

  it("refuses bodies nested too deeply", () => {
    let node: unknown = paragraph(text("deep"));
    for (let i = 0; i < 40; i++) node = { type: "blockquote", content: [node] };
    expect(problem(envelope([node]))).toMatch(/nested/i);
  });
});
