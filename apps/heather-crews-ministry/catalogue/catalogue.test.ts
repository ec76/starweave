import { describe, expect, it } from "vitest";
import { createCatalogue, type ContentSource } from "./catalogue";

const lawai = {
  path: "content/locations/lawai-valley-sda.json",
  data: {
    slug: "lawai-valley-sda",
    name: "Lawai Valley SDA Church",
    city: "Lawai",
    state: "HI",
  },
};

const petersburg = {
  path: "content/locations/petersburg-sda.json",
  data: {
    slug: "petersburg-sda",
    name: "Petersburg SDA Church",
    city: "Petersburg",
    state: "VA",
  },
};

function sermonFile(
  slug: string,
  overrides: Record<string, unknown> = {},
): { path: string; data: unknown } {
  return {
    path: `content/sermons/${slug}.json`,
    data: {
      slug,
      title: "Keeping Hope Alive",
      date: "2023-09-10",
      location: "lawai-valley-sda",
      recordings: [
        { platform: "youtube", videoId: "YQGoSahNHH0", language: "en" },
      ],
      ...overrides,
    },
  };
}

function source(overrides: Partial<ContentSource> = {}): ContentSource {
  return {
    locations: [lawai, petersburg],
    sermons: [],
    ...overrides,
  };
}

describe("content catalogue", () => {
  it("lists Sermons newest first with their Location", () => {
    const catalogue = createCatalogue(
      source({
        sermons: [
          sermonFile("journey-with-jesus-petersburg", {
            title: "The Journey with Jesus",
            date: "2022-09-17",
            location: "petersburg-sda",
          }),
          sermonFile("keeping-hope-alive-lawai"),
        ],
      }),
    );

    const sermons = catalogue.sermons();

    expect(sermons.map((sermon) => sermon.slug)).toEqual([
      "keeping-hope-alive-lawai",
      "journey-with-jesus-petersburg",
    ]);
    expect(sermons[0]?.location).toEqual({
      slug: "lawai-valley-sda",
      name: "Lawai Valley SDA Church",
      city: "Lawai",
      state: "HI",
    });
  });

  describe("chooses a Sermon's Primary Recording", () => {
    function primaryOf(recordings: unknown[]) {
      const catalogue = createCatalogue(
        source({ sermons: [sermonFile("keeping-hope-alive", { recordings })] }),
      );
      const sermon = catalogue.sermon("keeping-hope-alive");
      if (!sermon) throw new Error("Sermon missing");
      return catalogue.primaryRecording(sermon);
    }

    it("prefers the English recording", () => {
      expect(
        primaryOf([
          { platform: "youtube", videoId: "spanish-id", language: "es" },
          { platform: "youtube", videoId: "english-id", language: "en" },
        ]),
      ).toMatchObject({ videoId: "english-id", language: "en" });
    });

    it("falls back to another language when there is no English recording", () => {
      expect(
        primaryOf([
          { platform: "youtube", videoId: "spanish-id", language: "es" },
        ]),
      ).toMatchObject({ videoId: "spanish-id", language: "es" });
    });
  });

  describe("rejects invalid content, naming the file", () => {
    it("a Sermon without a Location", () => {
      const withoutLocation = sermonFile("keeping-hope-alive-lawai");
      delete (withoutLocation.data as Record<string, unknown>).location;

      expect(() =>
        createCatalogue(source({ sermons: [withoutLocation] })),
      ).toThrow(
        /content\/sermons\/keeping-hope-alive-lawai\.json: location: .+/,
      );
    });

    it("a Sermon referring to an unknown Location", () => {
      expect(() =>
        createCatalogue(
          source({
            sermons: [
              sermonFile("keeping-hope-alive-lawai", {
                location: "lawai-sda",
              }),
            ],
          }),
        ),
      ).toThrow(
        /content\/sermons\/keeping-hope-alive-lawai\.json: location: .*"lawai-sda"/,
      );
    });

    it("two Sermons with the same slug", () => {
      const first = sermonFile("keeping-hope-alive");
      const second = {
        ...sermonFile("keeping-hope-alive", { date: "2024-01-06" }),
        path: "content/sermons/keeping-hope-alive-again.json",
      };

      expect(() =>
        createCatalogue(source({ sermons: [first, second] })),
      ).toThrow(
        /content\/sermons\/keeping-hope-alive-again\.json: slug: .*"keeping-hope-alive".*content\/sermons\/keeping-hope-alive\.json/,
      );
    });
  });
});
