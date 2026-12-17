import type { Metadata } from "next";
import { Source_Serif_4 } from "next/font/google";
import NextLink from "next/link";
import { notFound } from "next/navigation";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { loadCatalogue } from "../../../catalogue/load-catalogue";
import { MarkdownText } from "../../../components/markdown-text";
import { PaperSheet } from "../../../components/paper-sheet";
import { serifFamily } from "../../../components/site-theme";
import { formatWorkDate } from "../../../formatting/formatting";
import { pageMetadata } from "../../../seo/page-metadata";
import { preacherName } from "../../../site";

/** The serif a Work's text is set in, loaded only on Work pages. */
const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["400", "600"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

type WorkPageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

/** Only republished Works have a page; external Works open their source. */
function republishedWork(slug: string) {
  const work = loadCatalogue().work(slug);
  return work?.source.kind === "republished"
    ? { ...work, source: work.source }
    : undefined;
}

export function generateStaticParams() {
  return loadCatalogue()
    .works()
    .filter((work) => work.source.kind === "republished")
    .map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: WorkPageProps): Promise<Metadata> {
  const work = republishedWork((await params).slug);
  if (!work) return {};
  return pageMetadata({
    path: `/read/${work.slug}`,
    title: work.title,
    description: work.summary,
  });
}

export default async function WorkPage({ params }: WorkPageProps) {
  const work = republishedWork((await params).slug);
  if (!work) notFound();
  const next = loadCatalogue().nextWork(work.slug);

  return (
    <Box component="article" className={sourceSerif.variable}>
      <PaperSheet>
        <Stack spacing={2}>
          <SiteAnchor
            href="/read"
            LinkComponent={NextLink}
            className="work-muted"
          >
            ← Read
          </SiteAnchor>
          <Typography
            component="h1"
            variant="h3"
            sx={{
              fontFamily: serifFamily,
              fontWeight: 600,
              letterSpacing: "-0.015em",
            }}
          >
            {work.title}
          </Typography>
          <Typography
            sx={{
              fontFamily: serifFamily,
              fontStyle: "italic",
              fontSize: { xs: "1.2rem", md: "1.4rem" },
              lineHeight: 1.5,
              color: "#3A4560",
            }}
          >
            {work.summary}
          </Typography>
          <Typography variant="body2" className="work-muted">
            {preacherName} ·{" "}
            <time dateTime={work.date}>{formatWorkDate(work.date)}</time> ·{" "}
            {work.source.readingMinutes} min read
            {work.source.outlet
              ? ` · First published on ${work.source.outlet}`
              : ""}
          </Typography>
        </Stack>
        <Box sx={{ mt: 4 }}>
          <MarkdownText
            markdown={work.source.markdown}
            photos={work.source.photos}
            className="work-text"
          />
        </Box>
        <Box
          component="nav"
          aria-label="More writing"
          sx={{
            mt: 5,
            pt: 2.5,
            borderTop: "1px solid #E6E2D8",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: 2,
          }}
        >
          <SiteAnchor href="/read" LinkComponent={NextLink}>
            ← All writing
          </SiteAnchor>
          {next ? (
            <SiteAnchor href={`/read/${next.slug}`} LinkComponent={NextLink}>
              Next: {next.title} →
            </SiteAnchor>
          ) : null}
        </Box>
      </PaperSheet>
    </Box>
  );
}
