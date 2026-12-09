import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Box, Stack, Typography } from "@mui/material";
import { loadCatalogue } from "../../../catalogue/load-catalogue";
import { SermonOccasion } from "../../../components/sermon-occasion";
import { OtherRecordings } from "../../../components/other-recordings";
import { RecordingPlayer } from "../../../components/recording-player";
import { SeriesNavigation } from "../../../components/series-navigation";
import { formatDate } from "../../../formatting/formatting";
import { preacherName } from "../../../site";

type PresentationPageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return loadCatalogue()
    .presentations()
    .map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PresentationPageProps): Promise<Metadata> {
  const presentation = loadCatalogue().presentation((await params).slug);
  if (!presentation) return {};
  const where = presentation.event?.name ?? presentation.location?.name;
  return {
    title: presentation.title,
    description: `${presentation.title}, a Presentation by ${preacherName} on ${formatDate(presentation.date)}${where ? ` at ${where}` : ""}.`,
  };
}

export default async function PresentationPage({
  params,
}: PresentationPageProps) {
  const catalogue = loadCatalogue();
  const presentation = catalogue.presentation((await params).slug);
  if (!presentation) notFound();
  const recording = catalogue.primaryRecording(presentation);
  const place = catalogue.seriesPlace({
    kind: "presentation",
    slug: presentation.slug,
  });

  return (
    <Stack component="article" spacing={3}>
      <Stack spacing={1}>
        <Typography component="h1" variant="h3">
          {presentation.title}
        </Typography>
        <SermonOccasion sermon={presentation} />
        {presentation.topics.length > 0 && (
          <Typography>
            <Box component="span" sx={{ fontWeight: 600 }}>
              Topics:
            </Box>{" "}
            {presentation.topics.map((topic) => topic.name).join(", ")}
          </Typography>
        )}
      </Stack>
      {place && <SeriesNavigation place={place} />}
      <Stack spacing={1}>
        <RecordingPlayer recording={recording} title={presentation.title} />
        <OtherRecordings
          recordings={catalogue.otherRecordings(presentation)}
          primaryLanguage={recording.language}
        />
      </Stack>
    </Stack>
  );
}
