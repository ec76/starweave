import { z } from "zod";
import { parseSingleFile, slugSchema, type ContentFile } from "./content-files";
import type { Event, Location, Presentation, Sermon } from "./preaching";
import type { Topic } from "./topic-filter";

/** What the Invite page shows: highlighted Sermons, and where and on what
 * Heather has spoken. */

/** The Invite page's highlighted Sermons, by slug, in the order shown. */
const highlightedSermonsSchema = z.array(slugSchema);

/** The highlighted Sermons, in the order listed, collecting problems. */
export function parseHighlightedSermons(
  file: ContentFile | undefined,
  sermons: Sermon[],
  problems: string[],
): Sermon[] {
  if (!file) return [];
  const slugs = parseSingleFile(file, highlightedSermonsSchema, problems);
  return (slugs ?? []).flatMap((slug, index) => {
    const sermon = sermons.find((candidate) => candidate.slug === slug);
    if (sermon) return [sermon];
    problems.push(`${file.path}: ${index}: no Sermon has the slug "${slug}"`);
    return [];
  });
}

/** The Events and Locations of Sermons and Presentations, each once, by
 * name; and their Topics, in Topic list order. */
export function speakingSummary(
  spoken: (Sermon | Presentation)[],
  topics: Topic[],
): {
  spokenAt: { events: Event[]; locations: Location[] };
  speakingTopics: Topic[];
} {
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name);
  const distinct = <T extends { slug: string }>(items: (T | undefined)[]) => [
    ...new Map(
      items.flatMap((item) => (item ? [[item.slug, item] as const] : [])),
    ).values(),
  ];
  const speakingTopicSlugs = new Set(
    spoken.flatMap(({ topics }) => topics.map(({ slug }) => slug)),
  );
  return {
    spokenAt: {
      events: distinct(spoken.map(({ event }) => event)).sort(byName),
      locations: distinct(spoken.map(({ location }) => location)).sort(byName),
    },
    speakingTopics: topics.filter(({ slug }) => speakingTopicSlugs.has(slug)),
  };
}
