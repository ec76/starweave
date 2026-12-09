import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import type { CopyName, Photo } from "../../catalogue/catalogue";
import { loadCatalogue } from "../../catalogue/load-catalogue";
import { formatLocation } from "../../formatting/formatting";
import { MarkdownText } from "../../components/markdown-text";
import { SermonOccasion } from "../../components/sermon-occasion";
import { SitePhoto } from "../../components/site-photo";
import { red } from "../../components/site-theme";
import { inviteAddress, inviteMailto } from "../../invite/invite-email";
import { photoDownloadPath } from "../../photos/photo-sizes";
import { pageMetadata } from "../../seo/page-metadata";
import { invitation, preacherName } from "../../site";

export const metadata: Metadata = pageMetadata({
  path: "/invite",
  title: "Invite",
  description: `Invite ${preacherName} to speak, and download her Press Kit.`,
});

/** The official headshot offered in the Press Kit. */
const headshotPhoto = "headshot-navy";

function requirePhoto(slug: string): Photo {
  const photo = loadCatalogue().photo(slug);
  if (!photo?.download) {
    throw new Error(
      `The Invite page needs the photo "${slug}", offered for download`,
    );
  }
  return photo;
}

function Section({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <Box component="section" aria-labelledby={id}>
      <Typography id={id} component="h2" variant="h5" sx={{ mb: 2 }}>
        {heading}
      </Typography>
      {children}
    </Box>
  );
}

function PlainList({ items }: { items: { key: string; text: string }[] }) {
  return (
    <Stack component="ul" spacing={1} sx={{ listStyle: "none", p: 0, m: 0 }}>
      {items.map(({ key, text }) => (
        <Box
          component="li"
          key={key}
          sx={{ pl: 2, borderLeft: `3px solid ${red}` }}
        >
          {text}
        </Box>
      ))}
    </Stack>
  );
}

/** A bio in a bordered block, its text selectable for copying. */
function BioBlock({ name, heading }: { name: CopyName; heading: string }) {
  const id = `${name}-heading`;
  return (
    <Box component="section" aria-labelledby={id}>
      <Typography id={id} component="h3" variant="h6" sx={{ mb: 1 }}>
        {heading}
      </Typography>
      <Box
        sx={{
          p: 2.5,
          border: 1,
          borderColor: "divider",
          borderRadius: 3,
          bgcolor: "grey.50",
          userSelect: "text",
        }}
      >
        <MarkdownText markdown={loadCatalogue().copy(name)} />
      </Box>
    </Box>
  );
}

export default function InvitePage() {
  const catalogue = loadCatalogue();
  const topics = catalogue.speakingTopics();
  const { events, locations } = catalogue.spokenAt();
  const highlights = catalogue.highlightedSermons();
  const headshot = requirePhoto(headshotPhoto);

  return (
    <Stack spacing={6}>
      <Box component="header">
        <Typography component="h1" variant="h3">
          {invitation.label}
        </Typography>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={2}
          sx={{ mt: 3, alignItems: { sm: "center" } }}
        >
          <Button
            variant="contained"
            color="secondary"
            size="large"
            href={inviteMailto()}
          >
            Email an invitation
          </Button>
          <Typography color="text.secondary">{inviteAddress}</Typography>
        </Stack>
      </Box>

      {topics.length > 0 ? (
        <Section id="topics-heading" heading="What she speaks on">
          <PlainList
            items={topics.map(({ slug, name }) => ({ key: slug, text: name }))}
          />
        </Section>
      ) : null}

      {events.length > 0 || locations.length > 0 ? (
        <Section id="spoken-at-heading" heading="Where she has spoken">
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
              gap: 4,
            }}
          >
            {events.length > 0 ? (
              <Box>
                <Typography component="h3" variant="h6" sx={{ mb: 1.5 }}>
                  Events
                </Typography>
                <PlainList
                  items={events.map(({ slug, name }) => ({
                    key: slug,
                    text: name,
                  }))}
                />
              </Box>
            ) : null}
            {locations.length > 0 ? (
              <Box>
                <Typography component="h3" variant="h6" sx={{ mb: 1.5 }}>
                  Locations
                </Typography>
                <PlainList
                  items={locations.map((location) => ({
                    key: location.slug,
                    text: formatLocation(location),
                  }))}
                />
              </Box>
            ) : null}
          </Box>
        </Section>
      ) : null}

      {highlights.length > 0 ? (
        <Section id="highlights-heading" heading="Highlighted Sermons">
          <Stack
            component="ul"
            spacing={2}
            sx={{ listStyle: "none", p: 0, m: 0 }}
          >
            {highlights.map((sermon) => (
              <Box component="li" key={sermon.slug}>
                <SiteAnchor
                  href={`/sermons/${sermon.slug}`}
                  sx={{ fontSize: "1.125rem", fontWeight: 600 }}
                >
                  {sermon.title}
                </SiteAnchor>
                <SermonOccasion sermon={sermon} variant="body2" />
              </Box>
            ))}
          </Stack>
        </Section>
      ) : null}

      <Section id="press-kit-heading" heading="Press Kit">
        <Stack spacing={4}>
          <Box
            component="section"
            aria-labelledby="headshot-heading"
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "220px 1fr" },
              gap: 3,
              alignItems: "start",
            }}
          >
            <SitePhoto photo={headshot} sizes="220px" sx={{ maxWidth: 220 }} />
            <Box>
              <Typography
                id="headshot-heading"
                component="h3"
                variant="h6"
                sx={{ mb: 1.5 }}
              >
                Official headshot
              </Typography>
              <Button
                variant="outlined"
                href={photoDownloadPath(headshot.slug)}
                download
              >
                Download headshot (JPG, {headshot.width} × {headshot.height})
              </Button>
            </Box>
          </Box>
          <BioBlock name="short-bio" heading="Short bio" />
          <BioBlock name="long-bio" heading="Long bio" />
        </Stack>
      </Section>
    </Stack>
  );
}
