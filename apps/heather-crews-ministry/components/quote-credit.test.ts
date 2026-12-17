import { describe, expect, it } from "vitest";
import type { Quote, QuoteSource } from "../catalogue/catalogue";
import { quoteCredit } from "./quote-credit";

const recording = {
  platform: "youtube",
  videoId: "reRJRDygYQE",
  language: "en",
  startSeconds: 42,
} as const;

function quote(source: QuoteSource, withRecording = false): Quote {
  return {
    slug: "a-quote",
    text: "God is never in a hurry.",
    source,
    ...(withRecording ? { recording } : {}),
  };
}

const recorded = {
  slug: "keeping-hope-alive",
  title: "Keeping Hope Alive",
  date: "2023-09-10",
  topics: [],
  scripturePassages: [],
  recordings: [recording],
};

describe("quoteCredit", () => {
  it("links a Sermon to its page", () => {
    expect(
      quoteCredit(quote({ kind: "sermon", sermon: recorded }, true)),
    ).toEqual({
      kind: "the Sermon",
      title: "Keeping Hope Alive",
      date: "September 10, 2023",
      href: "/sermons/keeping-hope-alive",
      external: false,
    });
  });

  it("links a Presentation to its page", () => {
    expect(
      quoteCredit(quote({ kind: "presentation", presentation: recorded }, true))
        .href,
    ).toBe("/presentations/keeping-hope-alive");
  });

  it("links a Devotional to its video where the words begin", () => {
    const devotional = {
      slug: "abandoned",
      title: "Abandoned",
      date: "2021-04-20",
      recording,
    };
    expect(
      quoteCredit(quote({ kind: "devotional", devotional }, true)),
    ).toEqual({
      kind: "the Devotional",
      title: "Abandoned",
      date: "April 20, 2021",
      href: "https://www.youtube.com/watch?v=reRJRDygYQE&t=42s",
      external: true,
    });
  });

  it("links a republished Work to its page and an external one to its source", () => {
    const work = {
      slug: "pray-the-scriptures",
      title: "Pray the Scriptures",
      group: "writing",
      summary: "A short summary.",
      date: "2017-02-01",
    } as const;
    expect(
      quoteCredit(
        quote({
          kind: "work",
          work: {
            ...work,
            source: {
              kind: "republished",
              markdown: "",
              photos: [],
              readingMinutes: 1,
            },
          },
        }),
      ).href,
    ).toBe("/read/pray-the-scriptures");
    expect(
      quoteCredit(
        quote({
          kind: "work",
          work: {
            ...work,
            source: {
              kind: "external",
              url: "https://example.org/pray",
              outlet: "Blog",
            },
          },
        }),
      ),
    ).toMatchObject({ href: "https://example.org/pray", external: true });
  });

  it("credits Coverage to its outlet and links to it", () => {
    const coverage = {
      slug: "nad-news",
      title: "Historic training",
      outlet: "NAD News",
      date: "2021-11-17",
      url: "https://www.nadadventist.org/news/historic-training",
    };
    expect(quoteCredit(quote({ kind: "coverage", coverage }))).toEqual({
      kind: "",
      title: "NAD News",
      date: "November 17, 2021",
      href: "https://www.nadadventist.org/news/historic-training",
      external: true,
    });
  });
});
