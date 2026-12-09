import type { ReactNode } from "react";
import { Box, Link, Stack, Typography } from "@mui/material";

export type MarkdownTextProps = { markdown: string };

const inlinePattern =
  /\*\*(.+?)\*\*|\*(.+?)\*|_(.+?)_|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(inlinePattern)) {
    const [whole, strong, em, underscoreEm, linkText, href] = match;
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const key = match.index;
    if (strong !== undefined) {
      nodes.push(<strong key={key}>{renderInline(strong)}</strong>);
    } else if (em !== undefined || underscoreEm !== undefined) {
      nodes.push(<em key={key}>{renderInline(em ?? underscoreEm ?? "")}</em>);
    } else if (linkText !== undefined && href !== undefined) {
      nodes.push(
        <Link key={key} href={href}>
          {renderInline(linkText)}
        </Link>,
      );
    }
    last = match.index + whole.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/** Lines of a block joined into one line, as Markdown does. */
function joinLines(lines: string[]): string {
  return lines.map((line) => line.trim()).join(" ");
}

const headingVariants = ["h4", "h5", "h6"] as const;

function renderBlock(block: string, key: number): ReactNode {
  const lines = block.split("\n");
  const heading = /^(#{1,3})\s+(.*)$/.exec(block);
  if (heading && lines.length === 1) {
    const level = heading[1]?.length ?? 1;
    // The page's title is the h1, so the text's top headings are h2.
    return (
      <Typography
        key={key}
        component={`h${level + 1}` as "h2" | "h3" | "h4"}
        variant={headingVariants[level - 1]}
      >
        {renderInline(heading[2] ?? "")}
      </Typography>
    );
  }
  if (lines.every((line) => /^>\s?/.test(line))) {
    return (
      <Box
        key={key}
        component="blockquote"
        sx={{ borderLeft: 4, borderColor: "divider", pl: 2, mx: 0 }}
      >
        <Typography>
          {renderInline(joinLines(lines.map((l) => l.replace(/^>\s?/, ""))))}
        </Typography>
      </Box>
    );
  }
  if (lines.every((line) => /^[-*]\s+/.test(line))) {
    return (
      <Box key={key} component="ul" sx={{ my: 0, pl: 3 }}>
        {lines.map((line, index) => (
          <Typography key={index} component="li">
            {renderInline(line.replace(/^[-*]\s+/, ""))}
          </Typography>
        ))}
      </Box>
    );
  }
  return <Typography key={key}>{renderInline(joinLines(lines))}</Typography>;
}

/** The Markdown a republished Work is written in: blocks separated by blank
 * lines, `#` headings, `>` quotes, `-` lists and paragraphs; inline
 * `**strong**`, `*emphasis*` and `[links](https://…)`. Anything else shows
 * as plain text. Rendered as React elements, never as raw HTML. */
export function MarkdownText({ markdown }: MarkdownTextProps) {
  const blocks = markdown
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
  return <Stack spacing={2}>{blocks.map(renderBlock)}</Stack>;
}
