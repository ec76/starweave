import type { Metadata } from "next";
import { Stack, Typography } from "@mui/material";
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

  return (
    <Stack spacing={4}>
      <Typography component="h1" variant="h3">
        Watch
      </Typography>
      <WatchList
        topics={topics}
        items={[
          // Each Series shows its first part's still.
          ...catalogue.allSeries().map((series) => {
            const [first] = series.parts;
            return {
              kind: "series" as const,
              ...series,
              thumbnail: first
                ? recordingThumbnail(catalogue.primaryRecording(first))
                : undefined,
            };
          }),
          ...catalogue.watchItems().map((item) => {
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
          }),
        ]}
      />
    </Stack>
  );
}
