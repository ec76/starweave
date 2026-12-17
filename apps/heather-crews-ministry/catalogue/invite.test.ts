import { describe, expect, it } from "vitest";
import { ContentError, createCatalogue, type ContentSource } from "./catalogue";

function locationFile(slug: string, name: string) {
  return {
    path: `content/locations/${slug}.json`,
    data: { slug, name, city: "Somewhere", state: "VA" },
  };
}

function eventFile(slug: string, name: string) {
  return { path: `content/events/${slug}.json`, data: { slug, name } };
}

const recordings = [
  { platform: "youtube", videoId: "YQGoSahNHH0", language: "en" },
];

function sermonFile(slug: string, overrides: Record<string, unknown> = {}) {
  return {
    path: `content/sermons/${slug}.json`,
    data: {
      slug,
      title: "Keeping Hope Alive",
      date: "2023-09-10",
      location: "manassas-sda",
      recordings,
      ...overrides,
    },
  };
}

function presentationFile(
  slug: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    path: `content/presentations/${slug}.json`,
    data: {
      slug,
      title: "Creative Community Connections",
      date: "2023-06-29",
      recordings,
      ...overrides,
    },
  };
}

const highlightsPath = "content/highlighted-sermons.json";

function source(overrides: Partial<ContentSource> = {}): ContentSource {
  return {
    topics: {
      path: "content/topics.json",
      data: [
        { slug: "hope", name: "Hope" },
        { slug: "prayer", name: "Prayer" },
        { slug: "gratitude", name: "Gratitude" },
      ],
    },
    locations: [
      locationFile("manassas-sda", "Manassas SDA Church"),
      locationFile("fredericksburg-sda", "Fredericksburg SDA Church"),
      locationFile("never-visited", "Never Visited Church"),
    ],
    events: [
      eventFile("camp-meeting-2019", "Camp Meeting 2019"),
      eventFile("convention-2021", "Convention 2021"),
      eventFile("never-held", "Never Held"),
    ],
    sermons: [],
    works: [],
    workTexts: [],
    devotionals: [],
    interviews: [],
    presentations: [],
    series: [],
    photos: [],
    positions: [],
    coverage: [],
    copyTexts: [],
    quotes: [],
    ...overrides,
  };
}

describe("where Heather has spoken", () => {
  it("lists each Event and Location of her Sermons and Presentations once, by name", () => {
    const catalogue = createCatalogue(
      source({
        sermons: [
          sermonFile("hope-manassas", { event: "convention-2021" }),
          sermonFile("hope-manassas-again", { date: "2024-01-01" }),
          sermonFile("hope-fredericksburg", {
            location: "fredericksburg-sda",
            event: "convention-2021",
          }),
        ],
        presentations: [
          presentationFile("training", { event: "camp-meeting-2019" }),
          presentationFile("workshop", { location: "manassas-sda" }),
        ],
      }),
    );

    const { events, locations } = catalogue.spokenAt();

    expect(events.map((event) => event.name)).toEqual([
      "Camp Meeting 2019",
      "Convention 2021",
    ]);
    expect(locations.map((location) => location.name)).toEqual([
      "Fredericksburg SDA Church",
      "Manassas SDA Church",
    ]);
  });

  it("is empty when she has no Sermons or Presentations", () => {
    expect(createCatalogue(source()).spokenAt()).toEqual({
      events: [],
      locations: [],
    });
  });
});

describe("what Heather speaks on", () => {
  it("lists the Topics of her Sermons and Presentations in Topic list order", () => {
    const catalogue = createCatalogue(
      source({
        sermons: [sermonFile("thankful", { topics: ["gratitude"] })],
        presentations: [
          presentationFile("training", { topics: ["gratitude", "hope"] }),
        ],
      }),
    );

    expect(catalogue.speakingTopics().map((topic) => topic.slug)).toEqual([
      "hope",
      "gratitude",
    ]);
  });
});

describe("highlighted Sermons", () => {
  it("lists the Sermons named in the highlights file, in its order", () => {
    const catalogue = createCatalogue(
      source({
        sermons: [
          sermonFile("hope", { date: "2023-01-01" }),
          sermonFile("prayer", { date: "2024-01-01" }),
          sermonFile("not-highlighted"),
        ],
        highlightedSermons: {
          path: highlightsPath,
          data: ["hope", "prayer"],
        },
      }),
    );

    expect(catalogue.highlightedSermons().map(({ slug }) => slug)).toEqual([
      "hope",
      "prayer",
    ]);
  });

  it("has none without a highlights file", () => {
    const catalogue = createCatalogue(
      source({ sermons: [sermonFile("hope")] }),
    );

    expect(catalogue.highlightedSermons()).toEqual([]);
  });

  it("fails naming the file when a highlight is not a Sermon", () => {
    const build = () =>
      createCatalogue(
        source({
          sermons: [sermonFile("hope")],
          highlightedSermons: { path: highlightsPath, data: ["hope", "gone"] },
        }),
      );

    expect(build).toThrow(ContentError);
    expect(build).toThrow(
      `${highlightsPath}: 1: no Sermon has the slug "gone"`,
    );
  });
});
