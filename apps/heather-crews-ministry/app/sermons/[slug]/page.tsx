import type { Metadata } from "next";
import NextLink from "next/link";
import { notFound } from "next/navigation";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import type { Sermon } from "../../../catalogue/catalogue";
import { loadCatalogue } from "../../../catalogue/load-catalogue";
import { JsonLd } from "../../../components/json-ld";
import {
  defaultShareImage,
  pageMetadata,
  recordingShareImage,
} from "../../../seo/page-metadata";
import { videoObject } from "../../../seo/structured-data";
import { SermonOccasion } from "../../../components/sermon-occasion";
import { OtherRecordings } from "../../../components/other-recordings";
import { RecordingPlayer } from "../../../components/recording-player";
import { SeriesNavigation } from "../../../components/series-navigation";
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
  const catalogue = loadCatalogue();
  const sermon = catalogue.sermon((await params).slug);
  if (!sermon) return {};
  return pageMetadata({
    path: `/sermons/${sermon.slug}`,
    title: sermon.title,
    description: describe(sermon),
    image: recordingShareImage(
      catalogue.primaryRecording(sermon),
      sermon.title,
    ),
  });
}

function describe(sermon: Sermon): string {
  return `${sermon.title}, preached by ${preacherName} on ${formatDate(sermon.date)} at ${formatLocation(sermon.location)}.`;
}

export default async function SermonPage({ params }: SermonPageProps) {
  const catalogue = loadCatalogue();
  const sermon = catalogue.sermon((await params).slug);
  if (!sermon) notFound();
  const recording = catalogue.primaryRecording(sermon);
  const otherOccasions = catalogue.alsoPreachedAt(sermon);
  const place = catalogue.seriesPlace({ kind: "sermon", slug: sermon.slug });

  return (
    <Stack component="article" spacing={3}>
      <JsonLd
        data={videoObject({
          name: sermon.title,
          description: describe(sermon),
          uploadDate: sermon.date,
          recording,
          fallbackThumbnailUrl: defaultShareImage().url,
        })}
      />
      <Stack spacing={1}>
        <Typography component="h1" variant="h3">
          {sermon.title}
        </Typography>
        <SermonOccasion sermon={sermon} />
        {sermon.scripturePassages.length > 0 && (
          <Typography>
            <Box component="span" sx={{ fontWeight: 600 }}>
              Scripture:
            </Box>{" "}
            {sermon.scripturePassages.join("; ")}
          </Typography>
        )}
        {sermon.topics.length > 0 && (
          <Typography>
            <Box component="span" sx={{ fontWeight: 600 }}>
              Topics:
            </Box>{" "}
            {sermon.topics.map((topic) => topic.name).join(", ")}
          </Typography>
        )}
      </Stack>
      {place && <SeriesNavigation place={place} />}
      <Stack spacing={1}>
        <RecordingPlayer recording={recording} title={sermon.title} />
        <OtherRecordings
          recordings={catalogue.otherRecordings(sermon)}
          primaryLanguage={recording.language}
        />
      </Stack>
      {otherOccasions.length > 0 && (
        <Box component="section" aria-labelledby="also-preached-at-heading">
          <Typography
            id="also-preached-at-heading"
            component="h2"
            variant="h6"
            sx={{ mb: 1 }}
          >
            Also preached at
          </Typography>
          <Stack
            component="ul"
            spacing={1}
            sx={{ listStyle: "none", p: 0, m: 0 }}
          >
            {otherOccasions.map((other) => (
              <Box component="li" key={other.slug}>
                <SiteAnchor
                  href={`/sermons/${other.slug}`}
                  LinkComponent={NextLink}
                >
                  {other.event?.name ?? other.location.name}
                </SiteAnchor>
                <SermonOccasion sermon={other} variant="body2" />
              </Box>
            ))}
          </Stack>
        </Box>
      )}
    </Stack>
  );
}
