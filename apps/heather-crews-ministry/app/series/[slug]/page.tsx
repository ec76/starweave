import type { Metadata } from "next";
import NextLink from "next/link";
import { notFound } from "next/navigation";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { loadCatalogue } from "../../../catalogue/load-catalogue";
import { SermonOccasion } from "../../../components/sermon-occasion";
import { seriesPartPath } from "../../../components/series-navigation";
import { pageMetadata, recordingShareImage } from "../../../seo/page-metadata";
import { preacherName } from "../../../site";

type SeriesPageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return loadCatalogue()
    .allSeries()
    .map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: SeriesPageProps): Promise<Metadata> {
  const catalogue = loadCatalogue();
  const series = catalogue.series((await params).slug);
  if (!series) return {};
  const firstPart = series.parts[0];
  return pageMetadata({
    path: `/series/${series.slug}`,
    title: series.title,
    description: `${series.title}, a Series of ${series.parts.length} by ${preacherName}, in order.`,
    // The first part's still stands for the Series.
    image: firstPart
      ? recordingShareImage(catalogue.primaryRecording(firstPart), series.title)
      : undefined,
  });
}

export default async function SeriesPage({ params }: SeriesPageProps) {
  const series = loadCatalogue().series((await params).slug);
  if (!series) notFound();

  return (
    <Stack component="article" spacing={3}>
      <Stack spacing={1}>
        <Typography component="h1" variant="h3">
          {series.title}
        </Typography>
        <Typography color="text.secondary">
          A Series in {series.parts.length} parts. Start with part 1.
        </Typography>
      </Stack>
      <Stack component="ol" spacing={2} sx={{ pl: 3, m: 0 }}>
        {series.parts.map((part) => (
          <Box component="li" key={`${part.kind}/${part.slug}`}>
            <SiteAnchor
              href={seriesPartPath(part)}
              LinkComponent={NextLink}
              sx={{ fontSize: "1.125rem", fontWeight: 600 }}
            >
              {part.title}
            </SiteAnchor>
            <SermonOccasion sermon={part} variant="body2" />
          </Box>
        ))}
      </Stack>
    </Stack>
  );
}
