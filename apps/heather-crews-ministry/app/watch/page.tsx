import type { Metadata } from "next";
import NextLink from "next/link";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { loadCatalogue } from "../../catalogue/load-catalogue";
import { SermonOccasion } from "../../components/sermon-occasion";
import { YouTubePlayer } from "../../components/youtube-player";
import { formatDate } from "../../formatting/formatting";
import { preacherName } from "../../site";

export const metadata: Metadata = {
  title: "Watch",
  description: `Sermons and Devotionals by ${preacherName}.`,
};

export default function WatchPage() {
  const catalogue = loadCatalogue();
  const sermons = catalogue.sermons();
  const devotionals = catalogue.devotionals();

  return (
    <Stack spacing={4}>
      <Typography component="h1" variant="h3">
        Watch
      </Typography>
      <Box component="section" aria-labelledby="sermons-heading">
        <Typography
          id="sermons-heading"
          component="h2"
          variant="h5"
          sx={{ mb: 2 }}
        >
          Sermons
        </Typography>
        <Stack
          component="ul"
          spacing={2}
          sx={{ listStyle: "none", p: 0, m: 0 }}
        >
          {sermons.map((sermon) => (
            <Box component="li" key={sermon.slug}>
              <SiteAnchor
                href={`/sermons/${sermon.slug}`}
                LinkComponent={NextLink}
                sx={{ fontSize: "1.125rem", fontWeight: 600 }}
              >
                {sermon.title}
              </SiteAnchor>
              <SermonOccasion sermon={sermon} variant="body2" />
            </Box>
          ))}
        </Stack>
      </Box>
      <Box component="section" aria-labelledby="devotionals-heading">
        <Typography
          id="devotionals-heading"
          component="h2"
          variant="h5"
          sx={{ mb: 2 }}
        >
          Devotionals
        </Typography>
        <Box
          component="ul"
          sx={{
            listStyle: "none",
            p: 0,
            m: 0,
            display: "grid",
            gap: 3,
            gridTemplateColumns: "repeat(auto-fill, minmax(16rem, 1fr))",
          }}
        >
          {devotionals.map((devotional) => (
            <Box component="li" key={devotional.slug}>
              <YouTubePlayer
                videoId={devotional.recording.videoId}
                title={devotional.title}
              />
              <Typography
                component="h3"
                variant="subtitle1"
                sx={{ mt: 1, fontWeight: 600 }}
              >
                {devotional.title}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                <time dateTime={devotional.date}>
                  {formatDate(devotional.date)}
                </time>
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
    </Stack>
  );
}
