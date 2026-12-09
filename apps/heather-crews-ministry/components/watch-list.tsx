"use client";

import NextLink from "next/link";
import {
  Box,
  Button,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import type { Recording, Series, WatchItem } from "../catalogue/catalogue";
import { filterByTopic, type Topic } from "../catalogue/topic-filter";
import {
  formatDate,
  formatDateRange,
  formatWorkDate,
} from "../formatting/formatting";
import { GivenAtLine } from "./given-at";
import { PlayGlyph, RecordingPlayer } from "./recording-player";

/** A Watch item or a Series, with its Recording's self-hosted still if it
 * has one (a Series shows its first part's); Devotionals and Interviews show
 * their player in the list, an Interview its Primary Recording. */
export type WatchListItem = (
  | Exclude<WatchItem, { kind: "interview" }>
  | (Extract<WatchItem, { kind: "interview" }> & { recording: Recording })
  | ({ kind: "series" } & Series)
) & { thumbnail?: string };

type Kind = WatchListItem["kind"];

export type WatchListProps = {
  /** The Topics to offer, in display order. */
  topics: Topic[];
  /** Every Watch item, in display order. */
  items: WatchListItem[];
};

/** Watch's parts, in page order. */
const sections: { kind: Kind; heading: string }[] = [
  { kind: "series", heading: "Series" },
  { kind: "sermon", heading: "Sermons" },
  { kind: "presentation", heading: "Presentations" },
  { kind: "devotional", heading: "Devotionals" },
  { kind: "interview", heading: "Interviews & appearances" },
];

/** The Topics any of a Series' parts carry, so a Topic shows the Series
 * when it shows one of its parts. */
function seriesTopics(series: Series): Topic[] {
  const topics = new Map<string, Topic>();
  for (const part of series.parts) {
    for (const topic of part.topics) topics.set(topic.slug, topic);
  }
  return [...topics.values()];
}

/** How many cards a collapsed category shows: one row on a wide screen. */
const collapsedCount = 3;

const noSubscription = () => () => {};

/** True once React runs in the browser; false while rendering the static
 * page, so the controls (which need JavaScript) are left out of the HTML. */
function useHydrated() {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

/**
 * Watch items as cards in their categories, under one Topic filter. Each
 * category shows its first row until the visitor asks for the rest. The
 * filter and the show-all buttons are the site's only client-side
 * interactivity and work on the items already in the page; without
 * JavaScript they are hidden and every item is listed.
 */
export function WatchList({ topics, items }: WatchListProps) {
  const hydrated = useHydrated();
  const [topicSlug, setTopicSlug] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<Kind>>(() => new Set());
  const shown = filterByTopic(
    items.map((item) =>
      item.kind === "series" ? { ...item, topics: seriesTopics(item) } : item,
    ),
    topicSlug,
  );

  function toggle(kind: Kind) {
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(kind)) next.add(kind);
      return next;
    });
  }

  return (
    <Stack spacing={4}>
      {hydrated && topics.length > 0 && (
        <ToggleButtonGroup
          aria-label="Filter by Topic"
          exclusive
          size="small"
          value={topicSlug}
          onChange={(_event, value: string | null) => {
            setTopicSlug(value ?? "");
            setExpanded(new Set());
          }}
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
        const listId = `${kind}-list`;
        const collapsible = hydrated && sectionItems.length > collapsedCount;
        const isExpanded = expanded.has(kind);
        const visible =
          collapsible && !isExpanded
            ? sectionItems.slice(0, collapsedCount)
            : sectionItems;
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
              id={listId}
              sx={{
                listStyle: "none",
                p: 0,
                m: 0,
                display: "grid",
                gap: 3,
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "repeat(2, minmax(0, 1fr))",
                  md: "repeat(3, minmax(0, 1fr))",
                },
              }}
            >
              {visible.map((item) => (
                <Box component="li" key={item.slug} sx={{ display: "flex" }}>
                  <WatchCard item={item} />
                </Box>
              ))}
            </Box>
            {collapsible && (
              <Button
                variant="outlined"
                aria-expanded={isExpanded}
                aria-controls={listId}
                onClick={() => toggle(kind)}
                sx={{ mt: 2 }}
              >
                {isExpanded ? "Show fewer" : `Show all ${sectionItems.length}`}
              </Button>
            )}
          </Box>
        );
      })}
    </Stack>
  );
}

/** A card's panel, on the page's navy. */
function Card({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        position: "relative",
        width: "100%",
        bgcolor: "background.paper",
        borderRadius: 1,
        overflow: "hidden",
      }}
    >
      {children}
    </Box>
  );
}

/** A Sermon's or Presentation's still, or the plain play panel without one. */
function Still({ thumbnail }: { thumbnail?: string }) {
  return (
    <Box
      sx={{
        aspectRatio: "16 / 9",
        display: "grid",
        placeItems: "center",
        bgcolor: "common.black",
        backgroundImage: thumbnail ? `url(${thumbnail})` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <PlayGlyph />
    </Box>
  );
}

/** A card's title as its one link, stretched over the whole card and
 * named by the title. */
function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <SiteAnchor
      href={href}
      LinkComponent={NextLink}
      sx={{
        "&::after": {
          content: '""',
          position: "absolute",
          inset: 0,
          borderRadius: 1,
        },
        "&:focus-visible": { outline: "none" },
        "&:focus-visible::after": {
          outline: "3px solid",
          outlineColor: "primary.main",
          outlineOffset: -3,
        },
      }}
    >
      {children}
    </SiteAnchor>
  );
}

/** A card's title and the line under it. */
function CardText({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <Box sx={{ p: 2 }}>
      <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 600 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function WatchCard({ item }: { item: WatchListItem }) {
  switch (item.kind) {
    case "series": {
      const dates = item.parts.map((part) => part.date).sort();
      return (
        <Card>
          <Still thumbnail={item.thumbnail} />
          <CardText
            title={
              <CardLink href={`/series/${item.slug}`}>{item.title}</CardLink>
            }
          >
            <Typography variant="body2" color="text.secondary">
              {item.parts.length} parts
              {dates.length > 0 &&
                ` · ${formatDateRange(dates[0]!, dates.at(-1)!)}`}
            </Typography>
          </CardText>
        </Card>
      );
    }
    case "sermon":
    case "presentation":
      return (
        <Card>
          <Still thumbnail={item.thumbnail} />
          <CardText
            title={
              <CardLink href={`/${item.kind}s/${item.slug}`}>
                {item.title}
              </CardLink>
            }
          >
            <GivenAtLine given={item} variant="body2" />
          </CardText>
        </Card>
      );
    case "devotional":
      return (
        <Card>
          <RecordingPlayer
            recording={item.recording}
            title={item.title}
            thumbnail={item.thumbnail}
          />
          <CardText title={item.title}>
            <Typography variant="body2" color="text.secondary">
              <time dateTime={item.date}>{formatDate(item.date)}</time>
            </Typography>
          </CardText>
        </Card>
      );
    case "interview":
      return (
        <Card>
          <RecordingPlayer
            recording={item.recording}
            title={item.title}
            thumbnail={item.thumbnail}
          />
          <CardText title={item.title}>
            <Typography variant="body2" color="text.secondary">
              {item.outlet},{" "}
              <time dateTime={item.date}>{formatWorkDate(item.date)}</time>
            </Typography>
          </CardText>
        </Card>
      );
  }
}
