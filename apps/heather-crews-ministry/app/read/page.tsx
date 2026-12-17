import type { Metadata } from "next";
import NextLink from "next/link";
import { Box, Stack, Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import type { Work, WorkGroup } from "../../catalogue/catalogue";
import { loadCatalogue } from "../../catalogue/load-catalogue";
import { formatWorkDate } from "../../formatting/formatting";
import { pageMetadata } from "../../seo/page-metadata";
import { preacherName } from "../../site";

export const metadata: Metadata = pageMetadata({
  path: "/read",
  title: "Read",
  description: `The dissertation, writing and interviews of ${preacherName}.`,
});

const groupHeadings: Record<WorkGroup, string> = {
  writing: "Writing",
  dissertation: "Dissertation",
  interviews: "Interviews & appearances",
};

function WorkItem({ work }: { work: Work }) {
  const { source } = work;
  const outlet = source.outlet;
  return (
    <Box component="li">
      {source.kind === "external" ? (
        <SiteAnchor
          href={source.url}
          sx={{ fontSize: "1.125rem", fontWeight: 600 }}
        >
          {work.title}
        </SiteAnchor>
      ) : (
        <SiteAnchor
          href={`/read/${work.slug}`}
          LinkComponent={NextLink}
          sx={{ fontSize: "1.125rem", fontWeight: 600 }}
        >
          {work.title}
        </SiteAnchor>
      )}
      <Typography sx={{ mt: 0.5 }}>{work.summary}</Typography>
      <Typography variant="body2" color="text.secondary">
        {outlet ? `${outlet} · ` : ""}
        <time dateTime={work.date}>{formatWorkDate(work.date)}</time>
      </Typography>
    </Box>
  );
}

export default function ReadPage() {
  const groups = loadCatalogue().worksByGroup();

  return (
    <Stack spacing={4}>
      <Typography component="h1" variant="h3">
        Read
      </Typography>
      {groups.map(({ group, works }) => (
        <Box
          component="section"
          key={group}
          aria-labelledby={`${group}-heading`}
        >
          <Typography
            id={`${group}-heading`}
            component="h2"
            variant="h5"
            sx={{ mb: 2 }}
          >
            {groupHeadings[group]}
          </Typography>
          <Stack
            component="ul"
            spacing={2}
            sx={{ listStyle: "none", p: 0, m: 0 }}
          >
            {works.map((work) => (
              <WorkItem key={work.slug} work={work} />
            ))}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}
