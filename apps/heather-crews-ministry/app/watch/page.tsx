import type { Metadata } from "next";
import { Stack, Typography } from "@mui/material";
import { loadCatalogue } from "../../catalogue/load-catalogue";
import { WatchList } from "../../components/watch-list";
import { preacherName } from "../../site";

export const metadata: Metadata = {
  title: "Watch",
  description: `Sermons, Presentations and Devotionals by ${preacherName}.`,
};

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
      <WatchList topics={topics} items={catalogue.watchItems()} />
    </Stack>
  );
}
