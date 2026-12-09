import type { Metadata } from "next";
import NextLink from "next/link";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { loadCatalogue } from "../../catalogue/load-catalogue";
import { WatchList } from "../../components/watch-list";
import { pageMetadata } from "../../seo/page-metadata";
import { preacherName } from "../../site";
import { recordingThumbnail } from "../../thumbnails/recording-thumbnail";

export const metadata: Metadata = pageMetadata({
  path: "/watch",
  title: "Watch",
  description: `Sermons, Presentations, Devotionals and interviews with ${preacherName}.`,
});

export default function WatchPage() {
  const catalogue = loadCatalogue();
  // Offer only the Topics that something on Watch carries.
  const topics = catalogue
    .topics()
    .filter((topic) => catalogue.watchItems(topic.slug).length > 0);

  const allSeries = catalogue.allSeries();

  return (
    <Stack spacing={4}>
      <Typography component="h1" variant="h3">
        Watch
      </Typography>
      {allSeries.length > 0 && (
        <Stack component="section" aria-labelledby="series-heading" spacing={2}>
          <Typography id="series-heading" component="h2" variant="h5">
            Series
          </Typography>
          <Stack component="ul" spacing={1} sx={{ pl: 3, m: 0 }}>
            {allSeries.map((series) => (
              <Box component="li" key={series.slug}>
                <SiteAnchor
                  href={`/series/${series.slug}`}
                  LinkComponent={NextLink}
                  sx={{ fontWeight: 600 }}
                >
                  {series.title}
                </SiteAnchor>{" "}
                <Typography component="span" color="text.secondary">
                  ({series.parts.length} parts)
                </Typography>
              </Box>
            ))}
          </Stack>
        </Stack>
      )}
      <WatchList
        topics={topics}
        items={catalogue.watchItems().map((item) => {
          if (item.kind === "devotional") {
            return { ...item, thumbnail: recordingThumbnail(item.recording) };
          }
          if (item.kind === "interview") {
            const recording = catalogue.primaryRecording(item);
            return {
              ...item,
              recording,
              thumbnail: recordingThumbnail(recording),
            };
          }
          return {
            ...item,
            thumbnail: recordingThumbnail(catalogue.primaryRecording(item)),
          };
        })}
      />
    </Stack>
  );
}
