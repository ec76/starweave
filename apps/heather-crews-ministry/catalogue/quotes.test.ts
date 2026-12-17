import { describe, expect, it } from "vitest";
import { createCatalogue, type ContentSource } from "./catalogue";

function source(overrides: Partial<ContentSource> = {}): ContentSource {
  return {
    topics: { path: "content/topics.json", data: [] },
    locations: [
      {
        path: "content/locations/lawai-valley-sda.json",
        data: {
          slug: "lawai-valley-sda",
          name: "Lawai Valley SDA Church",
          city: "Lawai",
          state: "HI",
        },
      },
    ],
    events: [],
    sermons: [
      {
        path: "content/sermons/keeping-hope-alive.json",
        data: {
          slug: "keeping-hope-alive",
          title: "Keeping Hope Alive",
          date: "2023-09-10",
          location: "lawai-valley-sda",
          recordings: [
            { platform: "youtube", videoId: "YQGoSahNHH0", language: "en" },
          ],
        },
      },
    ],
    works: [
      {
        path: "content/works/dissertation.json",
        data: {
          slug: "dissertation",
          title: "Spiritual Disciplines of Early Adventists",
          group: "dissertation",
          summary: "A short summary.",
          date: "2016-02",
          outlet: "Digital Commons",
          url: "https://digitalcommons.example/139/",
        },
      },
    ],
    workTexts: [],
    devotionals: [
      {
        path: "content/devotionals/abandoned.json",
        data: {
          slug: "abandoned",
          title: "Abandoned",
          date: "2021-04-20",
          recording: {
            platform: "youtube",
            videoId: "reRJRDygYQE",
            language: "en",
          },
        },
      },
    ],
    interviews: [],
    presentations: [],
    series: [],
    photos: [],
    positions: [],
    coverage: [
      {
        path: "content/coverage/nad-news.json",
        data: {
          slug: "nad-news",
          title: "Historic training focuses on church revitalization",
          outlet: "NAD News",
          date: "2021-11-17",
          url: "https://www.nadadventist.org/news/historic-training",
        },
      },
    ],
    copyTexts: [],
    quotes: [],
    ...overrides,
  };
}

function quoteFile(slug: string, data: Record<string, unknown>) {
  return {
    path: `content/quotes/${slug}.json`,
    data: { slug, text: "God is never in a hurry.", ...data },
  };
}

describe("Quotes", () => {
  it("credits a Quote from a video to its source and Recording", () => {
    const catalogue = createCatalogue(
      source({
        quotes: [
          quoteFile("never-in-a-hurry", {
            source: { kind: "devotional", slug: "abandoned" },
            videoId: "reRJRDygYQE",
            startSeconds: 42,
          }),
        ],
      }),
    );

    const [quote] = catalogue.quotes();
    expect(quote).toMatchObject({
      slug: "never-in-a-hurry",
      text: "God is never in a hurry.",
      source: { kind: "devotional", devotional: { title: "Abandoned" } },
      recording: { videoId: "reRJRDygYQE", startSeconds: 42 },
    });
  });

  it("lists Quotes in slug order", () => {
    const catalogue = createCatalogue(
      source({
        quotes: [
          quoteFile("second", {
            source: { kind: "coverage", slug: "nad-news" },
          }),
          quoteFile("first", {
            source: { kind: "work", slug: "dissertation" },
          }),
        ],
      }),
    );

    expect(catalogue.quotes().map(({ slug }) => slug)).toEqual([
      "first",
      "second",
    ]);
  });

  it("names the Quote About features", () => {
    const catalogue = createCatalogue(
      source({
        quotes: [
          quoteFile("stay", { source: { kind: "coverage", slug: "nad-news" } }),
        ],
        aboutQuote: {
          path: "content/about-quote.json",
          data: { quote: "stay" },
        },
      }),
    );

    expect(catalogue.aboutQuote()).toMatchObject({
      slug: "stay",
      source: { kind: "coverage", coverage: { outlet: "NAD News" } },
    });
  });

  it.each([
    [
      "a source that does not exist",
      { source: { kind: "work", slug: "missing" } },
      /source\.slug: no work has the slug "missing"/,
    ],
    [
      "a video source without a videoId",
      { source: { kind: "sermon", slug: "keeping-hope-alive" } },
      /videoId: is required for a Quote from a sermon/,
    ],
    [
      "a videoId that is not one of the source's Recordings",
      {
        source: { kind: "sermon", slug: "keeping-hope-alive" },
        videoId: "other",
      },
      /videoId: "other" is not a Recording of sermon "keeping-hope-alive"/,
    ],
    [
      "a videoId on a Work",
      { source: { kind: "work", slug: "dissertation" }, videoId: "x" },
      /videoId: is not allowed for a Quote from a work/,
    ],
    [
      "more than 45 words",
      {
        source: { kind: "coverage", slug: "nad-news" },
        text: Array.from({ length: 46 }, () => "word").join(" "),
      },
      /text: must be at most 45 words/,
    ],
    [
      "its own quotation marks",
      {
        source: { kind: "coverage", slug: "nad-news" },
        text: "“God is never in a hurry.”",
      },
      /text: must not include the surrounding quotation marks/,
    ],
  ])("rejects %s", (_, data, message) => {
    expect(() =>
      createCatalogue(source({ quotes: [quoteFile("bad", data)] })),
    ).toThrow(message);
  });

  it("rejects an About Quote that does not exist", () => {
    expect(() =>
      createCatalogue(
        source({
          aboutQuote: {
            path: "content/about-quote.json",
            data: { quote: "missing" },
          },
        }),
      ),
    ).toThrow(/content\/about-quote\.json: quote: no Quote has the slug/);
  });
});
