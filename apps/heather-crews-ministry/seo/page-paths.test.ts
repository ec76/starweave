import { describe, expect, it } from "vitest";
import { createCatalogue, type ContentSource } from "../catalogue/catalogue";
import { pagePaths } from "./page-paths";

const recordings = [
  { platform: "youtube", videoId: "YQGoSahNHH0", language: "en" },
];

function source(): ContentSource {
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
          recordings,
        },
      },
    ],
    presentations: [1, 2].map((part) => ({
      path: `content/presentations/early-adventists-${part}.json`,
      data: {
        slug: `early-adventists-${part}`,
        title: `Devotional Life of Early Adventists, part ${part}`,
        date: `2019-07-0${part}`,
        recordings,
      },
    })),
    series: [
      {
        path: "content/series/early-adventists.json",
        data: {
          slug: "early-adventists",
          title: "Devotional Life of Early Adventists",
          parts: ["early-adventists-1", "early-adventists-2"],
        },
      },
    ],
    works: [
      {
        path: "content/works/pray-the-scriptures.json",
        data: {
          slug: "pray-the-scriptures",
          title: "Pray the Scriptures",
          group: "writing",
          summary: "A short summary.",
          date: "2017-02-01",
          text: "pray-the-scriptures.md",
        },
      },
      {
        path: "content/works/cultivate-interview.json",
        data: {
          slug: "cultivate-interview",
          title: "Cultivate interview",
          group: "interviews",
          summary: "A short summary.",
          date: "2017-03-06",
          outlet: "WeCultivate.org",
          url: "https://vimeo.com/207082127",
        },
      },
    ],
    workTexts: [
      {
        path: "content/works/pray-the-scriptures.md",
        text: "Choose a passage and let it live in your life.\n",
      },
    ],
    devotionals: [
      {
        path: "content/devotionals/stand-firm.json",
        data: {
          slug: "stand-firm",
          title: "Stand firm",
          date: "2021-03-02",
          recording: recordings[0],
        },
      },
    ],
    interviews: [],
    photos: [],
    positions: [],
    coverage: [],
    copyTexts: [],
    quotes: [],
  };
}

describe("pagePaths", () => {
  it("lists every page of the site, and only pages, from the catalogue", () => {
    expect(pagePaths(createCatalogue(source())).sort()).toEqual(
      [
        "/",
        "/watch",
        "/read",
        "/about",
        "/invite",
        "/sermons/keeping-hope-alive",
        "/presentations/early-adventists-1",
        "/presentations/early-adventists-2",
        "/series/early-adventists",
        // An external Work opens its source and a Devotional plays on
        // Watch, so neither has a page.
        "/read/pray-the-scriptures",
      ].sort(),
    );
  });
});
