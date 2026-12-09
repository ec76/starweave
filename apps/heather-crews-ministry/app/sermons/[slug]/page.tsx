import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Stack, Typography } from "@mui/material";
import { loadCatalogue } from "../../../catalogue/load-catalogue";
import { SermonOccasion } from "../../../components/sermon-occasion";
import { OtherRecordings } from "../../../components/other-recordings";
import { RecordingPlayer } from "../../../components/recording-player";
import { formatDate, formatLocation } from "../../../formatting/formatting";
import { preacherName } from "../../../site";

type SermonPageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return loadCatalogue()
    .sermons()
    .map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: SermonPageProps): Promise<Metadata> {
  const sermon = loadCatalogue().sermon((await params).slug);
  if (!sermon) return {};
  return {
    title: sermon.title,
    description: `${sermon.title}, preached by ${preacherName} on ${formatDate(sermon.date)} at ${formatLocation(sermon.location)}.`,
  };
}

export default async function SermonPage({ params }: SermonPageProps) {
  const catalogue = loadCatalogue();
  const sermon = catalogue.sermon((await params).slug);
  if (!sermon) notFound();
  const recording = catalogue.primaryRecording(sermon);

  return (
    <Stack component="article" spacing={3}>
      <Stack spacing={1}>
        <Typography component="h1" variant="h3">
          {sermon.title}
        </Typography>
        <SermonOccasion sermon={sermon} />
      </Stack>
      <Stack spacing={1}>
        <RecordingPlayer recording={recording} title={sermon.title} />
        <OtherRecordings
          recordings={catalogue.otherRecordings(sermon)}
          primaryLanguage={recording.language}
        />
      </Stack>
    </Stack>
  );
}
