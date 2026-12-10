import { Box, Container, Stack, Typography } from "@mui/material";
import { invitation, siteName } from "../site";
import { ButtonLink } from "./button-link";
import { red } from "./site-theme";

/** The site footer, in the style of an invitation band: the site name, a
 * note that this is a personal site, and the invitation. White on the red
 * is about 5.1:1, enough for normal-size text. No institutional logos. */
export function SiteFooter() {
  return (
    <Box
      component="footer"
      sx={{
        bgcolor: red,
        color: "common.white",
        mt: "auto",
        // The site's red focus ring would vanish on red.
        "& :focus-visible": { outlineColor: "common.white" },
      }}
    >
      <Container
        maxWidth="md"
        sx={{
          py: { xs: 5, md: 6 },
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          alignItems: { xs: "flex-start", sm: "center" },
          gap: 3,
        }}
      >
        <Stack spacing={1} sx={{ flex: 1 }}>
          <Typography
            sx={{ fontWeight: 800, fontSize: "1.8rem", lineHeight: 1.1 }}
          >
            {siteName}
          </Typography>
          <Typography sx={{ fontSize: "0.9rem", maxWidth: 520 }}>
            This is a personal site. It is not an official site of the North
            American Division Evangelism Institute, the North American Division
            or Andrews University.
          </Typography>
        </Stack>
        <ButtonLink
          href={invitation.href}
          variant="contained"
          size="large"
          sx={{
            flexShrink: 0,
            bgcolor: "common.white",
            color: red,
            "&:hover": { bgcolor: "#FBE9EB" },
          }}
        >
          {invitation.label}
        </ButtonLink>
      </Container>
    </Box>
  );
}
