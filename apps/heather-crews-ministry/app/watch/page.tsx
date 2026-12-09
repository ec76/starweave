import type { Metadata } from "next";
import NextLink from "next/link";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { loadCatalogue } from "../../catalogue/load-catalogue";
import {
  formatLocation,
  formatSermonDate,
} from "../../components/sermon-details";

export const metadata: Metadata = {
  title: "Watch",
  description: "Sermons preached by Dr. Heather Ripley Crews.",
};

export default function WatchPage() {
  const sermons = loadCatalogue().sermons();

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
              <Typography variant="body2" color="text.secondary">
                {formatSermonDate(sermon)} · {formatLocation(sermon)}
              </Typography>
            </Box>
          ))}
        </Stack>
      </Box>
    </Stack>
  );
}
