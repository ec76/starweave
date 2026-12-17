import type { ReactNode } from "react";
import { Box, Link, Stack, Typography } from "@mui/material";
import type { Photo } from "../catalogue/catalogue";
import { markdownBlocks, photoBlock } from "../catalogue/works";
import { SitePhoto } from "./site-photo";

export type MarkdownTextProps = {
  markdown: string;
  /** The photos the text shows, found by the catalogue; a photo line whose
   * photo is not here is left out. */
  photos?: readonly Photo[];
  /** A class for the text's container, for a page that styles it. */
  className?: string;
};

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

/** A block of photo lines: its photos side by side, each with its caption. */
function renderPhotos(
  lines: { caption: string; slug: string }[],
  photos: readonly Photo[],
  key: number,
): ReactNode {
  const shown = lines.flatMap(({ caption, slug }) => {
    const photo = photos.find((candidate) => candidate.slug === slug);
    return photo ? [{ photo, caption: caption || undefined }] : [];
  });
  if (shown.length === 0) return null;
  const only = shown.length === 1 ? shown[0] : undefined;
  if (only && only.photo.width > only.photo.height) {
    // A landscape photo on its own spans the text column, uncropped.
    return (
      <SitePhoto
        key={key}
        photo={only.photo}
        caption={only.caption}
        sizes="(max-width: 720px) 100vw, 680px"
        sx={{ py: 1 }}
      />
    );
  }
  return (
    <Stack
      key={key}
      direction="row"
      spacing={2}
      sx={{ alignItems: "flex-start", justifyContent: "center", py: 1 }}
    >
      {shown.map(({ photo, caption }) => (
        // Each photo the same modest size, cropped to one portrait shape.
        <SitePhoto
          key={photo.slug}
          photo={photo}
          caption={caption}
          aspectRatio="5 / 7"
          sizes="260px"
          sx={{ flex: "0 1 260px", minWidth: 0 }}
        />
      ))}
    </Stack>
  );
}

function renderBlock(
  block: string,
  key: number,
  photos: readonly Photo[],
): ReactNode {
  const photoLines = photoBlock(block);
  if (photoLines) return renderPhotos(photoLines, photos, key);
  const lines = block.split("\n");
  const heading = /^(#{1,3})\s+(.*)$/.exec(block);
  if (heading && lines.length === 1) {
    const level = heading[1]?.length ?? 1;
    const text = heading[2] ?? "";
    // A numbered point, such as "1. Every place teaches.", keeps its number
    // apart so it can be styled.
    const numbered = /^(\d+\.)\s+(.*)$/.exec(text);
    // The page's title is the h1, so the text's top headings are h2.
    return (
      <Typography
        key={key}
        component={`h${level + 1}` as "h2" | "h3" | "h4"}
        variant={headingVariants[level - 1]}
      >
        {numbered ? (
          <>
            <span className="point-number">{numbered[1]}</span>{" "}
            {renderInline(numbered[2] ?? "")}
          </>
        ) : (
          renderInline(text)
        )}
      </Typography>
    );
  }
  if (lines.every((line) => /^>\s?>\s?/.test(line))) {
    // A pull quote repeats words from the text, so screen readers skip it.
    return (
      <Box key={key} component="aside" className="pull-quote" aria-hidden>
        <Typography>
          {renderInline(
            joinLines(lines.map((l) => l.replace(/^>\s?>\s?/, ""))),
          )}
        </Typography>
      </Box>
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
 * lines, `#` headings (a leading "1." marked as a point number), `>`
 * quotes, `> >` pull quotes (a quote in a
 * quote, as Prettier writes `>>`), `-` lists and paragraphs; inline
 * `**strong**`, `*emphasis*` and `[links](https://…)`; and blocks of
 * `![caption](photo:slug)` lines, shown side by side. Anything else shows
 * as plain text. Rendered as React elements, never as raw HTML. */
export function MarkdownText({
  markdown,
  photos = [],
  className,
}: MarkdownTextProps) {
  const blocks = markdownBlocks(markdown);
  return (
    <Stack spacing={2} className={className}>
      {blocks.map((block, key) => renderBlock(block, key, photos))}
    </Stack>
  );
}
