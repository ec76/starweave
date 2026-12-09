"use client";

import NextLink from "next/link";
import {
  Box,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { useState, useSyncExternalStore } from "react";
import type { Recording, WatchItem } from "../catalogue/catalogue";
import { filterByTopic, type Topic } from "../catalogue/topic-filter";
import { formatDate, formatWorkDate } from "../formatting/formatting";
import { GivenAtLine } from "./given-at";
import { RecordingPlayer } from "./recording-player";

/** A Watch item with its Recording's self-hosted still, if it has one;
 * Devotionals and Interviews show their player in the list, an Interview
 * its Primary Recording. */
export type WatchListItem = (
  | Exclude<WatchItem, { kind: "interview" }>
  | (Extract<WatchItem, { kind: "interview" }> & { recording: Recording })
) & { thumbnail?: string };

export type WatchListProps = {
  /** The Topics to offer, in display order. */
  topics: Topic[];
  /** Every Watch item, in display order. */
  items: WatchListItem[];
};

/** Watch's parts, in page order. A grid suits
 * kinds shown with their player, such as the short Devotionals. */
const sections: {
  kind: WatchItem["kind"];
  heading: string;
  grid?: boolean;
}[] = [
  { kind: "sermon", heading: "Sermons" },
  { kind: "presentation", heading: "Presentations" },
  { kind: "devotional", heading: "Devotionals", grid: true },
  { kind: "interview", heading: "Interviews & appearances", grid: true },
];

const noSubscription = () => () => {};

/** True once React runs in the browser; false while rendering the static
 * page, so the filter (which needs JavaScript) is left out of the HTML. */
function useHydrated() {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

/**
 * Watch items in their sections, under one Topic filter. The filter is the
 * site's only client-side interactivity and works on the items already in
 * the page; without JavaScript it is hidden and every item is listed.
 */
export function WatchList({ topics, items }: WatchListProps) {
  const hydrated = useHydrated();
  const [topicSlug, setTopicSlug] = useState("");
  const shown = filterByTopic(items, topicSlug);

  return (
    <Stack spacing={4}>
      {hydrated && topics.length > 0 && (
        <ToggleButtonGroup
          aria-label="Filter by Topic"
          exclusive
          size="small"
          value={topicSlug}
          onChange={(_event, value: string | null) => setTopicSlug(value ?? "")}
          sx={{ flexWrap: "wrap" }}
        >
          <ToggleButton value="">All topics</ToggleButton>
          {topics.map((topic) => (
            <ToggleButton key={topic.slug} value={topic.slug}>
              {topic.name}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      )}
      {sections.map(({ kind, heading, grid }) => {
        const sectionItems = shown.filter((item) => item.kind === kind);
        if (sectionItems.length === 0) return null;
        const headingId = `${kind}-heading`;
        return (
          <Box component="section" key={kind} aria-labelledby={headingId}>
            <Typography
              id={headingId}
              component="h2"
              variant="h5"
              sx={{ mb: 2 }}
            >
              {heading}
            </Typography>
            <Box
              component="ul"
              sx={{
                listStyle: "none",
                p: 0,
                m: 0,
                display: "grid",
                gap: grid ? 3 : 2,
                gridTemplateColumns: grid
                  ? "repeat(auto-fill, minmax(16rem, 1fr))"
                  : "1fr",
              }}
            >
              {sectionItems.map((item) => (
                <Box component="li" key={item.slug}>
                  <WatchItemSummary item={item} />
                </Box>
              ))}
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}

function WatchItemSummary({ item }: { item: WatchListItem }) {
  switch (item.kind) {
    case "sermon":
    case "presentation":
      return (
        <>
          <SiteAnchor
            href={`/${item.kind}s/${item.slug}`}
            LinkComponent={NextLink}
            sx={{ fontSize: "1.125rem", fontWeight: 600 }}
          >
            {item.title}
          </SiteAnchor>
          <GivenAtLine given={item} variant="body2" />
        </>
      );
    case "devotional":
      return (
        <>
          <RecordingPlayer
            recording={item.recording}
            title={item.title}
            thumbnail={item.thumbnail}
          />
          <Typography
            component="h3"
            variant="subtitle1"
            sx={{ mt: 1, fontWeight: 600 }}
          >
            {item.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            <time dateTime={item.date}>{formatDate(item.date)}</time>
          </Typography>
        </>
      );
    case "interview":
      return (
        <>
          <RecordingPlayer
            recording={item.recording}
            title={item.title}
            thumbnail={item.thumbnail}
          />
          <Typography
            component="h3"
            variant="subtitle1"
            sx={{ mt: 1, fontWeight: 600 }}
          >
            {item.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {item.outlet},{" "}
            <time dateTime={item.date}>{formatWorkDate(item.date)}</time>
          </Typography>
        </>
      );
  }
}
