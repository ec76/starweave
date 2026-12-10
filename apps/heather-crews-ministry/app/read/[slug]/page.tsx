import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Stack, Typography } from "@mui/material";
import { loadCatalogue } from "../../../catalogue/load-catalogue";
import { MarkdownText } from "../../../components/markdown-text";
import { formatWorkDate } from "../../../formatting/formatting";
import { pageMetadata } from "../../../seo/page-metadata";
import { preacherName } from "../../../site";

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
    description: `${work.title}, by ${preacherName}, ${formatWorkDate(work.date)}.`,
  });
}

export default async function WorkPage({ params }: WorkPageProps) {
  const work = republishedWork((await params).slug);
  if (!work) notFound();

  return (
    <Stack component="article" spacing={3}>
      <Stack spacing={1}>
        <Typography component="h1" variant="h3">
          {work.title}
        </Typography>
        <Typography color="text.secondary">
          {preacherName} ·{" "}
          <time dateTime={work.date}>{formatWorkDate(work.date)}</time>
          {work.source.outlet
            ? ` · First published on ${work.source.outlet}`
            : ""}
        </Typography>
      </Stack>
      <MarkdownText markdown={work.source.markdown} />
    </Stack>
  );
}
