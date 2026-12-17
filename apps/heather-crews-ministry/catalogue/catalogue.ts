import { copyReader, parseAbout, positionKinds } from "./about";
import type {
  CopyName,
  Coverage,
  Photo,
  Position,
  PositionKind,
} from "./about";
import { ContentError, type ContentFile, type TextFile } from "./content-files";
import { parseHighlightedSermons, speakingSummary } from "./invite";
import {
  otherRecordings,
  parseDevotionals,
  parseInterviews,
  parsePreaching,
  primaryRecording,
  sermonTitleKey,
  type Devotional,
  type Event,
  type Interview,
  type Location,
  type Presentation,
  type Recorded,
  type Recording,
  type Series,
  type SeriesPart,
  type SeriesPlace,
  type Sermon,
} from "./preaching";
import { parseAboutQuote, parseQuotes, type Quote } from "./quotes";
import { filterByTopic, type Topic } from "./topic-filter";
import { parseWorks, workGroups, type Work, type WorkGroup } from "./works";

/* The Catalogue: every piece of content, validated and cross-referenced,
 * with the queries the pages use. Schemas and parsing live beside it, one
 * module per area: preaching (Watch), works (Read), about and invite. */

export { positionKinds } from "./about";
export type {
  CopyName,
  Coverage,
  Photo,
  Position,
  PositionKind,
} from "./about";
export { ContentError, type ContentFile, type TextFile } from "./content-files";
export { recordingSchema } from "./preaching";
export type { Quote, QuoteSource } from "./quotes";
export type {
  Devotional,
  Event,
  Interview,
  Location,
  Platform,
  Presentation,
  Recorded,
  Recording,
  Series,
  SeriesPart,
  SeriesPlace,
  Sermon,
} from "./preaching";
export type { Topic } from "./topic-filter";
export { workGroups } from "./works";
export type { Work, WorkGroup, WorkSource } from "./works";

/** Every content file, grouped by kind. */
export type ContentSource = {
  /** The one file listing every Topic, in display order. */
  topics: ContentFile;
  locations: ContentFile[];
  events: ContentFile[];
  sermons: ContentFile[];
  works: ContentFile[];
  /** The Markdown files that republished Works name, from the same folder. */
  workTexts: TextFile[];
  devotionals: ContentFile[];
  interviews: ContentFile[];
  presentations: ContentFile[];
  series: ContentFile[];
  photos: ContentFile[];
  positions: ContentFile[];
  coverage: ContentFile[];
  /** The approved copy's Markdown files, such as `content/copy/long-bio.md`. */
  copyTexts: TextFile[];
  quotes: ContentFile[];
  /** The Quote the About page features, by slug. */
  aboutQuote?: ContentFile;
  /** The Sermons the Invite page highlights: a list of Sermon slugs. */
  highlightedSermons?: ContentFile;
};
/** Anything listed on Watch. Devotionals and Interviews carry no Topics,
 * so a Topic filter leaves them out. */
export type WatchItem =
  | ({ kind: "sermon" } & Sermon)
  | ({ kind: "presentation" } & Presentation)
  | ({ kind: "devotional"; topics: Topic[] } & Devotional)
  | ({ kind: "interview"; topics: Topic[] } & Interview);

export type Catalogue = {
  /** Every Sermon, newest first. */
  sermons(): Sermon[];
  /** The Sermon with this slug, if there is one. */
  sermon(slug: string): Sermon | undefined;
  /** Every Presentation, newest first. */
  presentations(): Presentation[];
  /** The Presentation with this slug, if there is one. */
  presentation(slug: string): Presentation | undefined;
  /** Every Series, in title order. */
  allSeries(): Series[];
  /** The Series with this slug, if there is one. */
  series(slug: string): Series | undefined;
  /** The Series a Sermon or Presentation is part of, with its number and
   * the parts before and after it; undefined when it is in none. */
  seriesPlace(part: Pick<SeriesPart, "kind" | "slug">): SeriesPlace | undefined;
  /** Every Devotional, newest first. */
  devotionals(): Devotional[];
  /** Every Interview, newest first. */
  interviews(): Interview[];
  /** Every Topic in the curated list, in its order. */
  topics(): Topic[];
  /** Everything listed on Watch, newest first; only the items with the
   * given Topic when one is given. */
  watchItems(topicSlug?: string): WatchItem[];
  /** Other Sermons with the same title (ignoring case, punctuation and
   * spacing), newest first: the same Sermon preached elsewhere. */
  alsoPreachedAt(sermon: Sermon): Sermon[];
  /** The Recording to show first: English if there is one, then by
   * platform preference (YouTube, then Vimeo, then Facebook). */
  primaryRecording(recorded: Recorded): Recording;
  /** Every Work, newest first. */
  works(): Work[];
  /** The Works of each group that has any, in Read page order, newest first. */
  worksByGroup(): { group: WorkGroup; works: Work[] }[];
  /** The Work with this slug, if there is one. */
  work(slug: string): Work | undefined;
  /** The republished Work to read after this one: the next in its group in
   * Read page order, wrapping round; none when it is the only one. */
  nextWork(slug: string): Work | undefined;
  /** Every Recording but the Primary one, in the same order of preference. */
  otherRecordings(recorded: Recorded): Recording[];
  /** The photo with this slug, if there is one. */
  photo(slug: string): Photo | undefined;
  /** Every photo. */
  photos(): Photo[];
  /** Positions grouped into ministry then service roles, leaving out a kind
   * with none. Newest first: current Positions, then by end year (a missing
   * end counts as the start year), then the later start (a missing start
   * counts as the end year); Positions with no known years last, in content
   * order. */
  positionsByKind(): { kind: PositionKind; positions: Position[] }[];
  /** Every Coverage item, newest first. */
  coverage(): Coverage[];
  /** Every Quote, in slug order. */
  quotes(): Quote[];
  /** The Quote the About page features, if there is one. */
  aboutQuote(): Quote | undefined;
  /** A piece of approved copy as Markdown. Throws, naming the file, if it is
   * missing. */
  copy(name: CopyName): string;
  /** The Events and Locations of Heather's Sermons and Presentations, each
   * once, by name. */
  spokenAt(): { events: Event[]; locations: Location[] };
  /** The Topics of Heather's Sermons and Presentations, in Topic list
   * order. */
  speakingTopics(): Topic[];
  /** The Sermons the Invite page highlights, in the order listed. */
  highlightedSermons(): Sermon[];
};

export function createCatalogue(source: ContentSource): Catalogue {
  const problems: string[] = [];
  const { photos, photosBySlug, positions, coverage } = parseAbout(
    source,
    problems,
  );
  const { topics, sermons, presentations, allSeries, seriesPlace } =
    parsePreaching(source, problems, photosBySlug);
  const works = parseWorks(
    source.works,
    source.workTexts,
    photosBySlug,
    problems,
  );
  const devotionals = parseDevotionals(source.devotionals, problems);
  const interviews = parseInterviews(source.interviews, problems);
  const highlightedSermons = parseHighlightedSermons(
    source.highlightedSermons,
    sermons,
    problems,
  );
  const quotes = parseQuotes(
    source.quotes,
    { sermons, presentations, devotionals, interviews, works, coverage },
    problems,
  );
  const aboutQuote = parseAboutQuote(source.aboutQuote, quotes, problems);
  const copy = copyReader(source.copyTexts);

  if (problems.length > 0) throw new ContentError(problems);

  const { spokenAt, speakingTopics } = speakingSummary(
    [...sermons, ...presentations],
    topics,
  );

  return {
    sermons: () => [...sermons],
    sermon: (slug) => sermons.find((sermon) => sermon.slug === slug),
    presentations: () => [...presentations],
    presentation: (slug) =>
      presentations.find((presentation) => presentation.slug === slug),
    allSeries: () => [...allSeries],
    series: (slug) => allSeries.find((series) => series.slug === slug),
    seriesPlace,
    devotionals: () => [...devotionals],
    interviews: () => [...interviews],
    topics: () => [...topics],
    watchItems: (topicSlug) =>
      filterByTopic<WatchItem>(
        [
          ...sermons.map((sermon) => ({ kind: "sermon" as const, ...sermon })),
          ...presentations.map((presentation) => ({
            kind: "presentation" as const,
            ...presentation,
          })),
          ...devotionals.map((devotional) => ({
            kind: "devotional" as const,
            ...devotional,
            topics: [],
          })),
          ...interviews.map((interview) => ({
            kind: "interview" as const,
            ...interview,
            topics: [],
          })),
        ].sort((a, b) => b.date.localeCompare(a.date)),
        topicSlug,
      ),
    alsoPreachedAt: ({ slug, title }) =>
      sermons.filter(
        (other) =>
          other.slug !== slug &&
          sermonTitleKey(other.title) === sermonTitleKey(title),
      ),
    primaryRecording,
    works: () => [...works],
    worksByGroup: () =>
      workGroups
        .map((group) => ({
          group,
          works: works.filter((work) => work.group === group),
        }))
        .filter(({ works }) => works.length > 0),
    work: (slug) => works.find((work) => work.slug === slug),
    nextWork: (slug) => {
      const work = works.find((candidate) => candidate.slug === slug);
      if (!work) return undefined;
      const readHere = works.filter(
        ({ group, source }) =>
          group === work.group && source.kind === "republished",
      );
      const index = readHere.indexOf(work);
      if (index === -1 || readHere.length < 2) return undefined;
      return readHere[(index + 1) % readHere.length];
    },
    otherRecordings,
    photo: (slug) => photosBySlug.get(slug),
    photos: () => [...photos],
    positionsByKind: () =>
      positionKinds
        .map((kind) => ({
          kind,
          positions: positions.filter((position) => position.kind === kind),
        }))
        .filter(({ positions }) => positions.length > 0),
    coverage: () => [...coverage],
    quotes: () => [...quotes],
    aboutQuote: () => aboutQuote,
    spokenAt: () => ({
      events: [...spokenAt.events],
      locations: [...spokenAt.locations],
    }),
    speakingTopics: () => [...speakingTopics],
    highlightedSermons: () => [...highlightedSermons],
    copy,
  };
}
