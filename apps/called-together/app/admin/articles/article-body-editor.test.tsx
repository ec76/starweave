// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { generateJSON } from "@tiptap/react";
import { ThemeProvider } from "../../theme-provider";
import { parseArticleBody } from "../../../domain/article-body";
import type { ArticleBodyV1 } from "../../../domain/editorial";
import {
  ArticleBodyEditor,
  articleEditorExtensions,
} from "./article-body-editor";

afterEach(cleanup);

// jsdom has no layout; ProseMirror asks for it when focusing and scrolling.
const noRects = () => Object.assign([], { item: () => null });
const zeroRect = () => new DOMRect();
document.elementFromPoint ??= () => null;
Range.prototype.getClientRects ??= noRects as never;
Range.prototype.getBoundingClientRect ??= zeroRect;
Element.prototype.getClientRects = noRects as never;

const envelope = (content: unknown): ArticleBodyV1 => ({
  version: 1,
  format: "called-together.rich-text",
  content: content as ArticleBodyV1["content"],
});
const accepted = (body: ArticleBodyV1 | null) => {
  const result = parseArticleBody(body);
  if (!result.ok) throw new Error(result.problem);
  return result.document;
};

describe("article body editor schema", () => {
  it("turns pasted rich text into a body the server accepts", () => {
    const json = generateJSON(
      `<h1>Title</h1><p>One<br>two <code>x</code> <a href="javascript:alert(1)">bad</a>
       <a href="https://example.org" target="_blank">good</a></p>
       <img src="http://insecure.example/a.png" alt="insecure">
       <img src="https://images.example/b.png">
       <figure><img src="https://images.example/c.png" alt="Hills"><figcaption>Spring</figcaption></figure>
       <pre><code>code block</code></pre><h5>Small</h5><table><tr><td>cell</td></tr></table>`,
      articleEditorExtensions,
    );
    const document = accepted(envelope(json));
    const types = document.content.map((block) => block.type);
    expect(types).not.toContain("codeBlock");
    expect(document.content).toContainEqual({
      type: "image",
      attrs: {
        src: "https://images.example/c.png",
        alt: "Hills",
        caption: "Spring",
      },
    });
    // Images without HTTPS or alt text are dropped, not kept for the server to refuse.
    expect(JSON.stringify(document)).not.toMatch(/insecure|b\.png|javascript/);
    expect(JSON.stringify(document)).toContain("https://example.org");
  });
});

describe("ArticleBodyEditor", () => {
  function renderEditor(value: ArticleBodyV1 | null) {
    const onChange = vi.fn();
    render(
      <ThemeProvider>
        <ArticleBodyEditor
          label="Body"
          value={value}
          onChange={onChange}
          onBlur={() => {}}
        />
      </ThemeProvider>,
    );
    return onChange;
  }
  const paragraph = envelope({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Opening" }] },
    ],
  });

  it("is a labelled text box with a formatting toolbar", async () => {
    renderEditor(paragraph);
    expect(await screen.findByRole("textbox", { name: "Body" })).toBeTruthy();
    expect(
      screen.getByRole("toolbar", { name: "Body formatting" }),
    ).toBeTruthy();
  });

  it("makes the current paragraph a heading the server accepts", async () => {
    const onChange = renderEditor(paragraph);
    await userEvent.click(await screen.findByRole("textbox", { name: "Body" }));
    await userEvent.click(screen.getByRole("button", { name: "Heading 2" }));
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(accepted(onChange.mock.lastCall![0]).content[0]).toEqual({
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Opening" }],
    });
    expect(
      screen
        .getByRole("button", { name: "Heading 2" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("inserts an image only with an HTTPS address and a description", async () => {
    const onChange = renderEditor(paragraph);
    await userEvent.click(await screen.findByRole("textbox", { name: "Body" }));
    await userEvent.click(screen.getByRole("button", { name: "Image" }));
    await userEvent.type(
      screen.getByRole("textbox", { name: /Image address/ }),
      "http://images.example/a.png",
    );
    await userEvent.click(screen.getByRole("button", { name: "Insert image" }));
    expect(screen.getByText(/starting with https/)).toBeTruthy();
    expect(screen.getByText(/Describe the image/)).toBeTruthy();
    const address = screen.getByRole("textbox", { name: /Image address/ });
    await userEvent.clear(address);
    await userEvent.type(address, "https://images.example/a.png");
    await userEvent.type(
      screen.getByRole("textbox", { name: /Image description/ }),
      "A garden",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: /Caption/ }),
      "In spring",
    );
    await userEvent.click(screen.getByRole("button", { name: "Insert image" }));
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(accepted(onChange.mock.lastCall![0]).content).toContainEqual({
      type: "image",
      attrs: {
        src: "https://images.example/a.png",
        alt: "A garden",
        caption: "In spring",
      },
    });
  });
});
