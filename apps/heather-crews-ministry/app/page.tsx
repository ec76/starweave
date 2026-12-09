import NextLink from "next/link";
import { Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";

export default function Home() {
  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h3">
        Pastoral Pointers
      </Typography>
      <Typography color="text.secondary">
        The preaching, teaching and writing of Dr. Heather Ripley Crews.
      </Typography>
      <SiteAnchor href="/watch" LinkComponent={NextLink}>
        Watch her Sermons
      </SiteAnchor>
    </Stack>
  );
}
