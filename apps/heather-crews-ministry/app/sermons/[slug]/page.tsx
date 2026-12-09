import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Stack, Typography } from "@mui/material";
import { loadCatalogue } from "../../../catalogue/load-catalogue";
import {
  formatLocation,
  formatSermonDate,
} from "../../../components/sermon-details";
import { YouTubePlayer } from "../../../components/youtube-player";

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
    description: `${sermon.title}, preached by Dr. Heather Ripley Crews on ${formatSermonDate(sermon)} at ${formatLocation(sermon)}.`,
  };
}

export default async function SermonPage({ params }: SermonPageProps) {
  const sermon = loadCatalogue().sermon((await params).slug);
  if (!sermon) notFound();
  const [recording] = sermon.recordings;

  return (
    <Stack component="article" spacing={3}>
      <Stack spacing={1}>
        <Typography component="h1" variant="h3">
          {sermon.title}
        </Typography>
        <Typography color="text.secondary">
          <time dateTime={sermon.date}>{formatSermonDate(sermon)}</time> ·{" "}
          {formatLocation(sermon)}
        </Typography>
      </Stack>
      {recording ? (
        <YouTubePlayer videoId={recording.videoId} title={sermon.title} />
      ) : null}
    </Stack>
  );
}
