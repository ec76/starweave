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
import type { WatchItem } from "../catalogue/catalogue";
import { filterByTopic, type Topic } from "../catalogue/topic-filter";
import { SermonOccasion } from "./sermon-occasion";

export type WatchListProps = {
  /** The Topics to offer, in display order. */
  topics: Topic[];
  /** Every Watch item, in display order. */
  items: WatchItem[];
};

/** Watch's parts, in page order. Presentations and Devotionals add theirs. */
const sections: { kind: WatchItem["kind"]; heading: string }[] = [
  { kind: "sermon", heading: "Sermons" },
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
      {sections.map(({ kind, heading }) => {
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
            <Stack
              component="ul"
              spacing={2}
              sx={{ listStyle: "none", p: 0, m: 0 }}
            >
              {sectionItems.map((item) => (
                <Box component="li" key={item.slug}>
                  <WatchItemSummary item={item} />
                </Box>
              ))}
            </Stack>
          </Box>
        );
      })}
    </Stack>
  );
}

function WatchItemSummary({ item }: { item: WatchItem }) {
  switch (item.kind) {
    case "sermon":
      return (
        <>
          <SiteAnchor
            href={`/sermons/${item.slug}`}
            LinkComponent={NextLink}
            sx={{ fontSize: "1.125rem", fontWeight: 600 }}
          >
            {item.title}
          </SiteAnchor>
          <SermonOccasion sermon={item} variant="body2" />
        </>
      );
  }
}
