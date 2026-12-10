import type { Metadata } from "next";
import { Stack, Typography } from "@mui/material";
import { ButtonLink } from "../components/button-link";

// The description and preview image come from the layout's site metadata.
export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

/** The 404 page: a short note and the ways back into the site. */
export default function NotFound() {
  return (
    <Stack spacing={3} sx={{ alignItems: "flex-start", py: { xs: 4, md: 8 } }}>
      <Typography component="h1" variant="h3">
        Page not found
      </Typography>
      <Typography>
        There is no page at this address. It may have moved, or the link may be
        mistyped.
      </Typography>
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: "wrap" }}>
        <ButtonLink href="/" variant="contained" color="secondary">
          Go to the home page
        </ButtonLink>
        <ButtonLink href="/watch" variant="outlined">
          Watch Sermons
        </ButtonLink>
      </Stack>
    </Stack>
  );
}
