import { Box, Typography } from "@mui/material";
import { Fragment, type ReactNode } from "react";
import {
  parseArticleBody,
  type ArticleBlock,
  type ArticleListItem,
  type ArticleMark,
  type ArticleText,
} from "../../domain/article-body";
import type { ArticleBodyV1 } from "../../domain/editorial";
import { tokens } from "../design-tokens";

/**
 * The one article renderer (app ADR 0001), for private preview and the public
 * page. It parses the body itself, so only the elements the validator allows are
 * ever drawn, and maps them to React elements: no HTML string is stored or
 * injected. Body headings start at level 2 below the page's title.
 */
export function ArticleBody({ body }: { body: ArticleBodyV1 }) {
  const parsed = parseArticleBody(body);
  if (!parsed.ok)
    throw new Error(`The article body cannot be shown: ${parsed.problem}`);
  return (
    <Box
      data-article-body=""
      sx={{
        ...tokens.article,
        "& > :first-child": { mt: 0 },
        "& p": { my: 2, minHeight: "1lh" },
        "& h2, & h3, & h4": { mt: 5, mb: 2 },
        "& ul, & ol": { my: 2, pl: 4 },
        "& li > p": { my: 1 },
        "& blockquote": {
          my: 3,
          mx: 0,
          pl: 3,
          borderLeft: 4,
          borderColor: "primary.main",
          color: "text.secondary",
        },
        "& hr": {
          my: 4,
          border: 0,
          borderTop: 1,
          borderColor: "divider",
        },
        "& figure": { my: 4, mx: 0 },
        "& img": {
          display: "block",
          maxWidth: "100%",
          height: "auto",
          borderRadius: tokens.radius.surface,
        },
        "& figcaption": { typography: "body2", color: "text.secondary", mt: 1 },
        "& a": { color: "primary.main", textDecoration: "underline" },
      }}
    >
      {parsed.document.content.map(renderBlock)}
    </Box>
  );
}

function renderBlock(node: ArticleBlock, key: number): ReactNode {
  switch (node.type) {
    case "paragraph":
      return <p key={key}>{renderInline(node.content)}</p>;
    case "heading":
      // H2 and H3 use the theme's responsive heading styles; H4 is the
      // article body size in heading weight (design standards, Typography).
      return node.attrs.level === 4 ? (
        <Typography
          key={key}
          component="h4"
          sx={{
            fontSize: tokens.article.fontSize,
            fontWeight: 600,
            lineHeight: 1.2,
          }}
        >
          {renderInline(node.content)}
        </Typography>
      ) : (
        <Typography
          key={key}
          component={`h${node.attrs.level}`}
          variant={`h${node.attrs.level}`}
        >
          {renderInline(node.content)}
        </Typography>
      );
    case "bulletList":
      return <ul key={key}>{node.content.map(renderListItem)}</ul>;
    case "orderedList":
      return (
        <ol key={key} start={node.attrs?.start}>
          {node.content.map(renderListItem)}
        </ol>
      );
    case "blockquote":
      return <blockquote key={key}>{node.content.map(renderBlock)}</blockquote>;
    case "horizontalRule":
      return <hr key={key} />;
    case "image":
      return (
        <figure key={key}>
          {/* A plain lazy image by URL (app ADR 0001), not next/image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={node.attrs.src}
            alt={node.attrs.alt}
            loading="lazy"
            decoding="async"
          />
          {node.attrs.caption ? (
            <figcaption>{node.attrs.caption}</figcaption>
          ) : null}
        </figure>
      );
  }
}

function renderListItem(node: ArticleListItem, key: number) {
  return <li key={key}>{node.content.map(renderBlock)}</li>;
}

function renderInline(content: ArticleText[] = []) {
  return content.map((node, key) => (
    <Fragment key={key}>
      {/* A link wraps the other formatting, whatever order Tiptap stored. */}
      {[...(node.marks ?? [])]
        .sort((a, b) => Number(a.type === "link") - Number(b.type === "link"))
        .reduce<ReactNode>(
          (inner, current) => wrapMark(current, inner),
          node.text,
        )}
    </Fragment>
  ));
}

function wrapMark(node: ArticleMark, children: ReactNode): ReactNode {
  switch (node.type) {
    case "bold":
      return <strong>{children}</strong>;
    case "italic":
      return <em>{children}</em>;
    case "underline":
      return <u>{children}</u>;
    case "strike":
      return <s>{children}</s>;
    case "link":
      return (
        <a
          href={node.attrs.href}
          rel={
            node.attrs.href.startsWith("mailto:")
              ? undefined
              : "noopener noreferrer"
          }
        >
          {children}
        </a>
      );
  }
}
