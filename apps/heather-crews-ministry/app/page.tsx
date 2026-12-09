import { Box, Stack, Typography } from "@mui/material";
import { ButtonLink } from "../components/button-link";
import { navy } from "../components/site-theme";
import { siteDescription, siteName } from "../site";

export default function Home() {
  return (
    <Box
      component="section"
      aria-labelledby="home-heading"
      sx={{
        bgcolor: navy,
        color: "common.white",
        borderRadius: 4,
        px: { xs: 3, sm: 5, md: 7 },
        py: { xs: 5, md: 8 },
      }}
    >
      <Typography
        id="home-heading"
        component="h1"
        sx={{
          fontWeight: 800,
          letterSpacing: "-0.03em",
          lineHeight: 0.95,
          fontSize: { xs: "2.6rem", sm: "3.75rem", md: "4.5rem" },
        }}
      >
        {siteName}
      </Typography>
      <Typography sx={{ mt: 2.5, fontSize: "1.15rem", maxWidth: 560 }}>
        {siteDescription}
      </Typography>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ mt: 4 }}
      >
        <ButtonLink
          href="/watch"
          variant="contained"
          color="secondary"
          size="large"
        >
          Watch her Sermons
        </ButtonLink>
        <ButtonLink
          href="/read"
          variant="outlined"
          size="large"
          sx={{
            color: "common.white",
            borderColor: "rgba(255,255,255,.7)",
            "&:hover": { borderColor: "common.white" },
          }}
        >
          Read her writing
        </ButtonLink>
      </Stack>
    </Box>
  );
}
