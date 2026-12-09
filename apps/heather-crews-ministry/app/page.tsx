import NextLink from "next/link";
import { Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { siteDescription, siteName } from "../site";

export default function Home() {
  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h3">
        {siteName}
      </Typography>
      <Typography color="text.secondary">{siteDescription}</Typography>
      <SiteAnchor href="/watch" LinkComponent={NextLink}>
        Watch her Sermons
      </SiteAnchor>
      <SiteAnchor href="/read" LinkComponent={NextLink}>
        Read her writing
      </SiteAnchor>
    </Stack>
  );
}
