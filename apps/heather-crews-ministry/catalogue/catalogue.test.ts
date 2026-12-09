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

    it("prefers YouTube, then Vimeo, then Facebook", () => {
      const facebook = {
        platform: "facebook",
        url: "https://www.facebook.com/PattersonAveSDA/videos/123456789/",
        language: "en",
      };
      const vimeo = { platform: "vimeo", videoId: "847597024", language: "en" };
      const youtube = {
        platform: "youtube",
        videoId: "ISbhCX7sLTc",
        language: "en",
      };

      expect(primaryOf([facebook, vimeo, youtube])).toMatchObject({
        platform: "youtube",
      });
      expect(primaryOf([facebook, vimeo])).toMatchObject({
        platform: "vimeo",
      });
      expect(primaryOf([facebook])).toMatchObject({ platform: "facebook" });
    });

    it("prefers English over the platform order", () => {
      expect(
        primaryOf([
          { platform: "youtube", videoId: "spanish-id", language: "es" },
          { platform: "vimeo", videoId: "847597024", language: "en" },
        ]),
      ).toMatchObject({ platform: "vimeo", language: "en" });
    });
  });

  it("lists a Sermon's other Recordings after the Primary Recording, in the same order", () => {
    const catalogue = createCatalogue(
      source({
        sermons: [
          sermonFile("pray-and-do-not-lose-heart", {
            recordings: [
              { platform: "youtube", videoId: "spanish-id", language: "es" },
              { platform: "vimeo", videoId: "847597024", language: "en" },
              { platform: "youtube", videoId: "ISbhCX7sLTc", language: "en" },
            ],
          }),
        ],
      }),
    );
    const sermon = catalogue.sermon("pray-and-do-not-lose-heart");
    if (!sermon) throw new Error("Sermon missing");

    expect(catalogue.primaryRecording(sermon)).toMatchObject({
      videoId: "ISbhCX7sLTc",
    });
    expect(catalogue.otherRecordings(sermon)).toEqual([
      { platform: "vimeo", videoId: "847597024", language: "en" },
      { platform: "youtube", videoId: "spanish-id", language: "es" },
    ]);
  });

  it("keeps a Recording's start time", () => {
    const catalogue = createCatalogue(
      source({
        sermons: [
          sermonFile("pray-and-do-not-lose-heart", {
            recordings: [
              {
                platform: "youtube",
                videoId: "ISbhCX7sLTc",
                language: "en",
                startSeconds: 2700,
              },
            ],
          }),
        ],
      }),
    );
    const sermon = catalogue.sermon("pray-and-do-not-lose-heart");
    if (!sermon) throw new Error("Sermon missing");

    expect(catalogue.primaryRecording(sermon).startSeconds).toBe(2700);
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

    it("a Facebook Recording whose address is not on facebook.com", () => {
      expect(() =>
        createCatalogue(
          source({
            sermons: [
              sermonFile("keeping-hope-alive-lawai", {
                recordings: [
                  {
                    platform: "facebook",
                    url: "https://example.com/videos/1/",
                    language: "en",
                  },
                ],
              }),
            ],
          }),
        ),
      ).toThrow(
        /content\/sermons\/keeping-hope-alive-lawai\.json: recordings\.0\.url: .+/,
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
