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
import { GivenAtLine } from "../../../components/given-at";
import { OtherRecordings } from "../../../components/other-recordings";
import { RecordingPlayer } from "../../../components/recording-player";
import { SeriesNavigation } from "../../../components/series-navigation";
import { SitePhoto } from "../../../components/site-photo";
import { formatDate, formatLocation } from "../../../formatting/formatting";
import { preacherName } from "../../../site";
import { recordingThumbnail } from "../../../thumbnails/recording-thumbnail";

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
  const where = sermon.location
    ? `at ${formatLocation(sermon.location)}`
    : `online for the ${sermon.event?.name ?? "online gathering"}`;
  return `${sermon.title}, preached by ${preacherName} on ${formatDate(sermon.date)} ${where}.`;
}

export default async function SermonPage({ params }: SermonPageProps) {
  const catalogue = loadCatalogue();
  const sermon = catalogue.sermon((await params).slug);
  if (!sermon) notFound();
  const recording = catalogue.primaryRecording(sermon);
  const thumbnail = recordingThumbnail(recording);
  const otherDeliveries = catalogue.alsoPreachedAt(sermon);
  const place = catalogue.seriesPlace({ kind: "sermon", slug: sermon.slug });

  return (
    <Stack component="article" spacing={3}>
      <JsonLd
        data={videoObject({
          name: sermon.title,
          description: describe(sermon),
          uploadDate: sermon.date,
          recording,
          thumbnail,
          fallbackThumbnailUrl: defaultShareImage().url,
        })}
      />
      <Stack spacing={1}>
        <Typography component="h1" variant="h3">
          {sermon.title}
        </Typography>
        <GivenAtLine given={sermon} />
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
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            md: sermon.photo ? "2fr 1fr" : "1fr",
          },
          gap: 3,
          alignItems: "start",
        }}
      >
        <Stack spacing={1}>
          <RecordingPlayer
            recording={recording}
            title={sermon.title}
            thumbnail={thumbnail}
          />
          <OtherRecordings
            recordings={catalogue.otherRecordings(sermon)}
            primaryLanguage={recording.language}
          />
        </Stack>
        {sermon.photo && (
          <SitePhoto
            photo={sermon.photo}
            sizes="(min-width: 900px) 33vw, 100vw"
          />
        )}
      </Box>
      {otherDeliveries.length > 0 && (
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
            {otherDeliveries.map((other) => (
              <Box component="li" key={other.slug}>
                <SiteAnchor
                  href={`/sermons/${other.slug}`}
                  LinkComponent={NextLink}
                >
                  {other.event?.name ?? other.location?.name ?? other.title}
                </SiteAnchor>
                <GivenAtLine given={other} variant="body2" />
              </Box>
            ))}
          </Stack>
        </Box>
      )}
    </Stack>
  );
}
