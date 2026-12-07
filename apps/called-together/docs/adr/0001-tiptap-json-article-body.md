# ADR 0001: Article bodies are Tiptap (ProseMirror) JSON with a fixed element set

Status: Accepted (2026-12-04)

## Context

Every article revision stores its body in `ArticleRevisions.BodyJson` inside a
versioned envelope (`{ version: 1, format: "called-together.rich-text", content }`,
`domain/editorial.ts`), but `content` was undefined and nothing edits or renders it.
Revisions are unchangeable, so whatever format the first saves use is kept for good.
The owner wants authors to have as much freedom as possible.

## Decision

- **Editor:** Tiptap. `content` is the ProseMirror document JSON Tiptap produces.
- **Freedom over structure, not styling.** Authors choose elements; the Called Together
  design system decides how they look. No font, colour or size controls.
- **Version 1 elements:** paragraph; heading levels 2–4; bold, italic, underline,
  strikethrough; link; bulleted and numbered list; block quote; divider; image by URL
  with required alt text and optional caption. Tables, callouts and embeds are later
  additions.
- **Safety:** links allow `https:`, `http:` and `mailto:` only, with
  `rel="noopener noreferrer"` on external links; images allow `https:` only and render
  as a plain lazy-loading `<img>`. The server validates every saved body against the
  allowed elements and attributes, so requests that bypass the editor are refused.
- **One renderer:** a single server-side renderer turns the JSON into HTML for both
  private preview and the public article page.

## Clarification (2026-12-07, #27)

"Turns the JSON into HTML" means server-rendered markup: the renderer is a server
component that maps the validated JSON to React elements. No HTML string is stored
or injected, so no HTML sanitiser is involved. The validator and the renderer share
one list of allowed elements.

## Considered options

- **Markdown text:** simple, but harder to extend with structured elements and to
  validate element by element.
- **BlockNote:** Notion-like out of the box, but stores its own block format rather
  than standard ProseMirror JSON.
- **Lexical:** capable, with fewer ready-made pieces.
- **Arbitrary HTML or free styling:** most freedom, but unsafe to render and breaks
  the brand's consistency.

## Consequences

Adding an element type means extending the editor, the server validator and the
renderer together. A breaking change to the JSON shape needs `version: 2` in the
envelope and a conversion for older revisions, which are never rewritten in place.
