import { controlCharacters } from "./articles";
import type { ArticleBodyV1, JsonValue } from "./editorial";

/**
 * The version 1 article body (app ADR 0001): ProseMirror JSON from Tiptap, limited
 * to these elements. The server parses every saved body with `parseArticleBody`, and
 * the shared renderer draws only these elements.
 */
export const articleBlockTypes = [
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "blockquote",
  "horizontalRule",
  "image",
] as const;
export const articleMarkTypes = [
  "bold",
  "italic",
  "underline",
  "strike",
  "link",
] as const;
export const articleHeadingLevels = [2, 3, 4] as const;
export const articleLinkSchemes = ["https:", "http:", "mailto:"] as const;

export type ArticleMark =
  | { type: Exclude<(typeof articleMarkTypes)[number], "link"> }
  | { type: "link"; attrs: { href: string } };
export interface ArticleText {
  type: "text";
  text: string;
  marks?: ArticleMark[];
}
export type ArticleBlock =
  | { type: "paragraph"; content?: ArticleText[] }
  | {
      type: "heading";
      attrs: { level: (typeof articleHeadingLevels)[number] };
      content?: ArticleText[];
    }
  | { type: "bulletList"; content: ArticleListItem[] }
  | {
      type: "orderedList";
      attrs?: { start: number };
      content: ArticleListItem[];
    }
  | { type: "blockquote"; content: ArticleBlock[] }
  | { type: "horizontalRule" }
  | {
      type: "image";
      attrs: { src: string; alt: string; caption?: string };
    };
export interface ArticleListItem {
  type: "listItem";
  content: ArticleBlock[];
}
export interface ArticleDocument {
  type: "doc";
  content: ArticleBlock[];
}

/** `document` is the parsed `body.content`, typed for the renderer. */
export type ArticleBodyResult =
  | { ok: true; body: ArticleBodyV1; document: ArticleDocument }
  | { ok: false; problem: string };

/** Deepest nesting of lists and quotes, and most nodes, a body may contain. */
const maxDepth = 24;
const maxNodes = 20_000;
/** Longest link or image address, and image alt text or caption, a body may hold. */
export const articleUrlMaxLength = 2048;
export const articleAltMaxLength = 500;
const maxUrlLength = articleUrlMaxLength;
const maxAltLength = articleAltMaxLength;

class BodyProblem extends Error {}

type Node = Record<string, unknown>;

function record(value: unknown, where: string): Node {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BodyProblem(`${where} must be an object.`);
  return value as Node;
}

function list(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value)) throw new BodyProblem(`${where} must be a list.`);
  return value;
}

function attrs(node: Node, where: string): Node {
  return node.attrs === undefined || node.attrs === null
    ? {}
    : record(node.attrs, `${where} attributes`);
}

function safeUrl(
  value: unknown,
  schemes: readonly string[],
  what: string,
): string {
  if (typeof value !== "string" || value.length > maxUrlLength)
    throw new BodyProblem(
      `${what} needs an address of at most ${maxUrlLength} characters.`,
    );
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new BodyProblem(`${what} address is not a full web address.`);
  }
  if (!schemes.includes(url.protocol))
    throw new BodyProblem(
      `${what} address must start with ${schemes.map((s) => s.replace(":", "")).join(", ")}.`,
    );
  return value;
}

function plainText(value: unknown, max: number, what: string): string {
  if (
    typeof value !== "string" ||
    value.length > max ||
    controlCharacters.test(value)
  )
    throw new BodyProblem(
      `${what} must be plain text of at most ${max} characters.`,
    );
  return value;
}

class Parser {
  private nodes = 0;

  private count(depth: number) {
    if (depth > maxDepth)
      throw new BodyProblem("The body is nested too deeply.");
    if (++this.nodes > maxNodes) throw new BodyProblem("The body is too long.");
  }

  document(value: unknown): ArticleDocument {
    const doc = record(value, "The body");
    if (doc.type !== "doc")
      throw new BodyProblem("The body must be a document.");
    return { type: "doc", content: this.blocks(doc.content ?? [], 1) };
  }

  private blocks(value: unknown, depth: number): ArticleBlock[] {
    return list(value, "Block content").map((block) =>
      this.block(block, depth),
    );
  }

  private block(value: unknown, depth: number): ArticleBlock {
    this.count(depth);
    const node = record(value, "A block");
    switch (node.type) {
      case "paragraph":
        return withContent({ type: "paragraph" }, this.inline(node.content));
      case "heading": {
        const level = attrs(node, "A heading").level;
        if (!articleHeadingLevels.includes(level as 2))
          throw new BodyProblem("A heading must be level 2, 3 or 4.");
        return withContent(
          { type: "heading", attrs: { level: level as 2 | 3 | 4 } },
          this.inline(node.content),
        );
      }
      case "bulletList":
        return { type: "bulletList", content: this.items(node.content, depth) };
      case "orderedList": {
        const start = attrs(node, "A numbered list").start;
        const content = this.items(node.content, depth);
        if (start === undefined || start === null)
          return { type: "orderedList", content };
        if (
          !Number.isInteger(start) ||
          (start as number) < 1 ||
          (start as number) > 100_000
        )
          throw new BodyProblem(
            "A numbered list must start at a whole number from 1.",
          );
        return {
          type: "orderedList",
          attrs: { start: start as number },
          content,
        };
      }
      case "blockquote":
        return {
          type: "blockquote",
          content: this.nonEmpty(
            this.blocks(node.content ?? [], depth + 1),
            "A quote",
          ),
        };
      case "horizontalRule":
        return { type: "horizontalRule" };
      case "image": {
        const a = attrs(node, "An image");
        const src = safeUrl(a.src, ["https:"], "An image");
        const alt = plainText(a.alt, maxAltLength, "Image alt text");
        if (!alt.trim()) throw new BodyProblem("An image needs alt text.");
        const caption =
          a.caption === undefined || a.caption === null || a.caption === ""
            ? undefined
            : plainText(a.caption, maxAltLength, "An image caption");
        return {
          type: "image",
          attrs: caption === undefined ? { src, alt } : { src, alt, caption },
        };
      }
      default:
        throw new BodyProblem(
          `"${String(node.type)}" is not an element articles can contain.`,
        );
    }
  }

  private items(value: unknown, depth: number): ArticleListItem[] {
    const items = list(value, "A list").map((item) => {
      this.count(depth + 1);
      const node = record(item, "A list item");
      if (node.type !== "listItem")
        throw new BodyProblem("A list may contain only list items.");
      return {
        type: "listItem" as const,
        content: this.nonEmpty(
          this.blocks(node.content ?? [], depth + 2),
          "A list item",
        ),
      };
    });
    return this.nonEmpty(items, "A list");
  }

  private nonEmpty<T>(value: T[], what: string): T[] {
    if (value.length === 0) throw new BodyProblem(`${what} cannot be empty.`);
    return value;
  }

  private inline(value: unknown): ArticleText[] {
    if (value === undefined || value === null) return [];
    return list(value, "Text content").map((item) => {
      this.nodes++;
      const node = record(item, "Text");
      if (node.type !== "text")
        throw new BodyProblem(
          `"${String(node.type)}" cannot appear inside a paragraph or heading.`,
        );
      if (typeof node.text !== "string" || node.text.length === 0)
        throw new BodyProblem("Text cannot be empty.");
      if (controlCharacters.test(node.text))
        throw new BodyProblem("Text contains characters that are not allowed.");
      const marks =
        node.marks === undefined || node.marks === null
          ? []
          : list(node.marks, "Text formatting").map((mark) => this.mark(mark));
      return marks.length
        ? { type: "text" as const, text: node.text, marks }
        : { type: "text" as const, text: node.text };
    });
  }

  private mark(value: unknown): ArticleMark {
    const mark = record(value, "Formatting");
    switch (mark.type) {
      case "bold":
      case "italic":
      case "underline":
      case "strike":
        return { type: mark.type };
      case "link":
        return {
          type: "link",
          attrs: {
            href: safeUrl(
              attrs(mark, "A link").href,
              articleLinkSchemes,
              "A link",
            ),
          },
        };
      default:
        throw new BodyProblem(
          `"${String(mark.type)}" is not formatting articles can use.`,
        );
    }
  }
}

function withContent<T extends object>(node: T, content: ArticleText[]) {
  return content.length ? { ...node, content } : node;
}

/**
 * Checks a stored or submitted article body against the version 1 elements and
 * returns a normalised copy holding only allowed elements and attributes.
 */
export function parseArticleBody(value: unknown): ArticleBodyResult {
  try {
    const envelope = record(value, "The body");
    if (
      envelope.version !== 1 ||
      envelope.format !== "called-together.rich-text"
    )
      throw new BodyProblem("The body format is not supported.");
    const content = new Parser().document(envelope.content);
    return {
      ok: true,
      document: content,
      body: {
        version: 1,
        format: "called-together.rich-text",
        content: content as unknown as { [key: string]: JsonValue },
      },
    };
  } catch (error) {
    if (error instanceof BodyProblem)
      return { ok: false, problem: error.message };
    throw error;
  }
}
