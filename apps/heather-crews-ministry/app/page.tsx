import type { Metadata } from "next";
import NextLink from "next/link";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import type { Photo } from "../catalogue/catalogue";
import { loadCatalogue } from "../catalogue/load-catalogue";
import { ButtonLink } from "../components/button-link";
import { MarkdownText } from "../components/markdown-text";
import { QuoteBand } from "../components/quote-band";
import { quoteCredit } from "../components/quote-credit";
import { GivenAtLine } from "../components/given-at";
import { SitePhoto } from "../components/site-photo";
import { navy } from "../components/site-theme";
import { JsonLd } from "../components/json-ld";
import { photoPath } from "../photos/photo-sizes";
import { absoluteUrl, pageMetadata } from "../seo/page-metadata";
import { personObject } from "../seo/structured-data";
import {
  preacherName,
  preacherProfiles,
  siteDescription,
  siteName,
  siteOrigin,
} from "../site";

export const metadata: Metadata = pageMetadata({
  path: "/",
  description: siteDescription,
});

/** The official headshot, for search engines' picture of Heather. */
const personPhoto = "headshot-navy";

/** Photos shown on Home, by slug: Heather preaching at Newport News, and
 * her portrait in the polka-dot blouse. */
const heroPhoto = "regalia-among-books";
const introductionPhoto = "portrait-outdoors";

/** How many of the newest Sermons Home lists. */
const latestSermonCount = 2;

function requirePhoto(slug: string): Photo {
  const photo = loadCatalogue().photo(slug);
  if (!photo) throw new Error(`The Home page needs the photo "${slug}"`);
  return photo;
}

export default function Home() {
  const catalogue = loadCatalogue();
  const latestSermons = catalogue.sermons().slice(0, latestSermonCount);
  const quotes = catalogue.quotes();

  const headshot = requirePhoto(personPhoto);

  return (
    <Stack spacing={6}>
      <JsonLd
        data={personObject({
          name: preacherName,
          url: siteOrigin,
          image: absoluteUrl(photoPath(headshot.slug, headshot.width)),
          description: siteDescription,
          sameAs: preacherProfiles,
        })}
      />
      <Box
        component="section"
        aria-labelledby="home-heading"
        sx={{
          bgcolor: "background.paper",
          color: "common.white",
          borderRadius: 4,
          px: { xs: 3, sm: 5, md: 6 },
          py: { xs: 4, md: 6 },
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 360px" },
          gap: { xs: 4, md: 5 },
          alignItems: "center",
          "& :focus-visible": { outlineColor: "common.white" },
        }}
      >
        <Box>
          <Typography
            id="home-heading"
            component="h1"
            sx={{
              fontWeight: 800,
              letterSpacing: "-0.03em",
              lineHeight: 0.95,
              fontSize: { xs: "2.6rem", sm: "3.5rem", md: "3.75rem" },
            }}
          >
            {siteName}
          </Typography>
          <Typography sx={{ mt: 2.5, fontSize: "1.15rem" }}>
            {siteDescription}
          </Typography>
          <Box
            component="section"
            aria-labelledby="vision-heading"
            sx={{
              mt: 3,
              pl: 2,
              borderLeft: "3px solid",
              borderColor: "secondary.main",
            }}
          >
            <Typography
              id="vision-heading"
              component="h2"
              sx={{
                fontSize: "0.8rem",
                fontWeight: 700,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                opacity: 0.8,
              }}
            >
              Ministry Vision
            </Typography>
            <Box
              sx={{
                mt: 1,
                "& .MuiTypography-root": {
                  fontSize: "1.15rem",
                  fontWeight: 600,
                },
              }}
            >
              <MarkdownText markdown={catalogue.copy("ministry-vision")} />
            </Box>
          </Box>
          <Stack
            direction="row"
            useFlexGap
            spacing={1.5}
            sx={{
              mt: 4,
              flexWrap: "wrap",
              // Keep each label on one line; a button that doesn't fit moves
              // to the next row instead.
              "& > a": { whiteSpace: "nowrap" },
            }}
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
        <SitePhoto
          photo={requirePhoto(heroPhoto)}
          sizes="(min-width: 900px) 360px, 100vw"
          aspectRatio="4 / 5"
          objectPosition="center top"
          priority
          sx={{
            "& figcaption": { color: "rgba(255,255,255,.75)" },
            // Mirrored so she faces into the box, toward the text.
            "& img": { transform: "scaleX(-1)" },
          }}
        />
      </Box>

      {quotes.length > 0 ? (
        <QuoteBand
          quotes={quotes.map((quote) => ({
            slug: quote.slug,
            text: quote.text,
            credit: quoteCredit(quote),
          }))}
        />
      ) : null}

      <Box
        component="section"
        aria-labelledby="introduction-heading"
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "260px 1fr" },
          gap: 4,
          alignItems: "start",
        }}
      >
        <SitePhoto
          photo={requirePhoto(introductionPhoto)}
          sizes="(min-width: 900px) 260px, 100vw"
          aspectRatio="4 / 5"
          objectPosition="50% 20%"
          sx={{ maxWidth: { xs: 320, md: "none" } }}
        />
        <Box>
          <Typography
            id="introduction-heading"
            component="h2"
            variant="h5"
            sx={{ mb: 2 }}
          >
            Meet Heather
          </Typography>
          <MarkdownText markdown={catalogue.copy("short-bio")} />
          <SiteAnchor
            href="/about"
            LinkComponent={NextLink}
            sx={{ display: "inline-block", mt: 2, fontWeight: 600 }}
          >
            More about Heather
          </SiteAnchor>
        </Box>
      </Box>

      {latestSermons.length > 0 ? (
        <Box component="section" aria-labelledby="latest-heading">
          <Typography
            id="latest-heading"
            component="h2"
            variant="h5"
            sx={{ mb: 2 }}
          >
            Latest Sermons
          </Typography>
          <Stack
            component="ul"
            spacing={2}
            sx={{ listStyle: "none", p: 0, m: 0 }}
          >
            {latestSermons.map((sermon) => (
              <Box component="li" key={sermon.slug}>
                <SiteAnchor
                  href={`/sermons/${sermon.slug}`}
                  LinkComponent={NextLink}
                  sx={{ fontSize: "1.125rem", fontWeight: 600 }}
                >
                  {sermon.title}
                </SiteAnchor>
                <GivenAtLine given={sermon} variant="body2" />
              </Box>
            ))}
          </Stack>
          <ButtonLink href="/watch" variant="outlined" sx={{ mt: 3 }}>
            All recordings on Watch
          </ButtonLink>
        </Box>
      ) : null}
    </Stack>
  );
}
