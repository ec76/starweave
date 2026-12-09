import NextLink from "next/link";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import type { SeriesPart, SeriesPlace } from "../catalogue/catalogue";

/** The page of a Series part: a Sermon's or a Presentation's. */
export function seriesPartPath({
  kind,
  slug,
}: Pick<SeriesPart, "kind" | "slug">) {
  return `/${kind}s/${slug}`;
}

export type SeriesNavigationProps = { place: SeriesPlace };

/** Which part of which Series this is, with links to the previous and next
 * parts so they can be watched in order. */
export function SeriesNavigation({ place }: SeriesNavigationProps) {
  const { series, number, previous, next } = place;
  return (
    <Box component="nav" aria-label="Series">
      <Typography>
        Part {number} of {series.parts.length} in the Series{" "}
        <SiteAnchor href={`/series/${series.slug}`} LinkComponent={NextLink}>
          {series.title}
        </SiteAnchor>
      </Typography>
      <Stack direction="row" spacing={3} sx={{ mt: 1, flexWrap: "wrap" }}>
        {previous && (
          <SiteAnchor href={seriesPartPath(previous)} LinkComponent={NextLink}>
            Previous: {previous.title}
          </SiteAnchor>
        )}
        {next && (
          <SiteAnchor href={seriesPartPath(next)} LinkComponent={NextLink}>
            Next: {next.title}
          </SiteAnchor>
        )}
      </Stack>
    </Box>
  );
}
