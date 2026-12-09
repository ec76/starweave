import type { Metadata } from "next";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import type { Photo, Position, PositionKind } from "../../catalogue/catalogue";
import { loadCatalogue } from "../../catalogue/load-catalogue";
import { formatWorkDate } from "../../formatting/formatting";
import { MarkdownText } from "../../components/markdown-text";
import { SitePhoto } from "../../components/site-photo";
import { navy, red } from "../../components/site-theme";
import { pageMetadata } from "../../seo/page-metadata";
import { preacherName } from "../../site";

export const metadata: Metadata = pageMetadata({
  path: "/about",
  title: "About",
  description: `The story, education and ministry of ${preacherName}.`,
});

const kindHeadings: Record<PositionKind, string> = {
  ministry: "Ministry",
  service: "Service",
};

/** Photos shown across the page, by slug. */
const bannerPhoto = "campus-regalia";
const portraitPhoto = "portrait-outdoors";
const galleryPhotos = [
  "pulpit-2022",
  "effective-communication",
  "regalia-among-books",
  "portrait-red",
];

/** "2023–present", "2016–2021", "Until 2023" or "From 2004"; nothing when
 * no year is known. */
function positionYears({ startYear, endYear, current }: Position) {
  if (current) {
    return startYear === undefined ? "Present" : `${startYear}–present`;
  }
  if (startYear !== undefined && endYear !== undefined) {
    return startYear === endYear ? `${startYear}` : `${startYear}–${endYear}`;
  }
  if (endYear !== undefined) return `Until ${endYear}`;
  if (startYear !== undefined) return `From ${startYear}`;
  return undefined;
}

function PositionItem({ position }: { position: Position }) {
  const years = positionYears(position);
  return (
    <Box
      component="li"
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "1fr",
          sm: position.photo ? "1fr 160px" : "1fr",
        },
        gap: 2,
        alignItems: "start",
        pl: 2,
        borderLeft: `3px solid ${red}`,
      }}
    >
      <Box>
        <Typography sx={{ fontSize: "1.125rem", fontWeight: 700 }}>
          {position.role}
        </Typography>
        <Typography>
          {position.district
            ? `${position.district}, ${position.organization}`
            : position.organization}
        </Typography>
        {years ? (
          <Typography variant="body2" color="text.secondary">
            {years}
          </Typography>
        ) : null}
      </Box>
      {position.photo ? (
        <SitePhoto
          photo={position.photo}
          sizes="160px"
          aspectRatio="1 / 1"
          sx={{ maxWidth: 160 }}
        />
      ) : null}
    </Box>
  );
}

function requirePhoto(slug: string): Photo {
  const photo = loadCatalogue().photo(slug);
  if (!photo) throw new Error(`The About page needs the photo "${slug}"`);
  return photo;
}

export default function AboutPage() {
  const catalogue = loadCatalogue();
  const positionGroups = catalogue.positionsByKind();
  const coverage = catalogue.coverage();
  const pullQuote = catalogue.pullQuote();

  return (
    <Stack spacing={6}>
      <Box component="header">
        <SitePhoto
          photo={requirePhoto(bannerPhoto)}
          sizes="(min-width: 900px) 852px, 100vw"
          aspectRatio="21 / 9"
          objectPosition="50% 20%"
          priority
        />
        <Typography component="h1" variant="h3" sx={{ mt: 3 }}>
          About Heather
        </Typography>
      </Box>

      <Box
        component="section"
        aria-labelledby="story-heading"
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 260px" },
          gap: 4,
          alignItems: "start",
        }}
      >
        <Box>
          <Typography
            id="story-heading"
            component="h2"
            variant="h5"
            sx={{ mb: 2 }}
          >
            Her story
          </Typography>
          <MarkdownText markdown={catalogue.copy("long-bio")} />
        </Box>
        <SitePhoto
          photo={requirePhoto(portraitPhoto)}
          sizes="(min-width: 900px) 260px, 100vw"
        />
      </Box>

      {pullQuote ? (
        <Box
          component="figure"
          sx={{
            m: 0,
            bgcolor: "background.paper",
            color: "common.white",
            borderRadius: 4,
            px: { xs: 3, md: 6 },
            py: { xs: 4, md: 5 },
            "& :focus-visible": { outlineColor: "common.white" },
          }}
        >
          <Box component="blockquote" sx={{ m: 0 }}>
            <Typography
              sx={{
                fontSize: { xs: "1.3rem", md: "1.6rem" },
                fontWeight: 600,
                lineHeight: 1.35,
              }}
            >
              “{pullQuote.text}”
            </Typography>
          </Box>
          <Typography component="figcaption" sx={{ mt: 2 }}>
            — Heather Crews, in{" "}
            <SiteAnchor
              href={pullQuote.source.url}
              sx={{ color: "common.white", fontWeight: 700 }}
            >
              {pullQuote.source.outlet}, {formatWorkDate(pullQuote.source.date)}
            </SiteAnchor>
          </Typography>
        </Box>
      ) : null}

      <Box component="section" aria-labelledby="positions-heading">
        <Typography
          id="positions-heading"
          component="h2"
          variant="h5"
          sx={{ mb: 3 }}
        >
          Positions
        </Typography>
        <Stack spacing={4}>
          {positionGroups.map(({ kind, positions }) => (
            <Box
              key={kind}
              component="section"
              aria-labelledby={`${kind}-heading`}
            >
              <Typography
                id={`${kind}-heading`}
                component="h3"
                variant="h6"
                sx={{ mb: 2 }}
              >
                {kindHeadings[kind]}
              </Typography>
              <Stack
                component="ul"
                spacing={2.5}
                sx={{ listStyle: "none", p: 0, m: 0 }}
              >
                {positions.map((position) => (
                  <PositionItem key={position.slug} position={position} />
                ))}
              </Stack>
            </Box>
          ))}
        </Stack>
      </Box>

      <Box component="section" aria-labelledby="photos-heading">
        <Typography
          id="photos-heading"
          component="h2"
          variant="h5"
          sx={{ mb: 3 }}
        >
          Photos
        </Typography>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
            gap: 3,
          }}
        >
          {galleryPhotos.map((slug) => (
            <SitePhoto
              key={slug}
              photo={requirePhoto(slug)}
              sizes="(min-width: 900px) 414px, (min-width: 600px) 50vw, 100vw"
              aspectRatio="4 / 5"
              objectPosition="50% 20%"
            />
          ))}
        </Box>
      </Box>

      {coverage.length > 0 ? (
        <Box component="section" aria-labelledby="news-heading">
          <Typography
            id="news-heading"
            component="h2"
            variant="h5"
            sx={{ mb: 2 }}
          >
            In the news
          </Typography>
          <Stack
            component="ul"
            spacing={2}
            sx={{ listStyle: "none", p: 0, m: 0 }}
          >
            {coverage.map((item) => (
              <Box component="li" key={item.slug}>
                <SiteAnchor
                  href={item.url}
                  sx={{ fontSize: "1.125rem", fontWeight: 600 }}
                >
                  {item.title}
                </SiteAnchor>
                <Typography variant="body2" color="text.secondary">
                  {item.outlet} ·{" "}
                  <time dateTime={item.date}>{formatWorkDate(item.date)}</time>
                </Typography>
              </Box>
            ))}
          </Stack>
        </Box>
      ) : null}
    </Stack>
  );
}
