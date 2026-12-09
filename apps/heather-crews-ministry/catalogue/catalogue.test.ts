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

const campMeeting = {
  path: "content/events/manitoba-saskatchewan-camp-meeting-2019.json",
  data: {
    slug: "manitoba-saskatchewan-camp-meeting-2019",
    name: "Manitoba-Saskatchewan Camp Meeting 2019",
  },
};

const topics = {
  path: "content/topics.json",
  data: [
    { slug: "hope", name: "Hope" },
    { slug: "prayer", name: "Prayer" },
    { slug: "gratitude", name: "Gratitude" },
  ],
};

function source(overrides: Partial<ContentSource> = {}): ContentSource {
  return {
    topics,
    locations: [lawai, petersburg],
    events: [campMeeting],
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

  it("gives a Sermon its Event, defined once and referred to by slug", () => {
    const catalogue = createCatalogue(
      source({
        sermons: [
          sermonFile("early-adventists-1", {
            event: "manitoba-saskatchewan-camp-meeting-2019",
          }),
          sermonFile("keeping-hope-alive-lawai"),
        ],
      }),
    );

    expect(catalogue.sermon("early-adventists-1")?.event).toEqual({
      slug: "manitoba-saskatchewan-camp-meeting-2019",
      name: "Manitoba-Saskatchewan Camp Meeting 2019",
    });
    expect(catalogue.sermon("keeping-hope-alive-lawai")?.event).toBeUndefined();
  });

  describe("filters Watch items by Topic", () => {
    const catalogue = () =>
      createCatalogue(
        source({
          sermons: [
            sermonFile("keeping-hope-alive", { topics: ["hope"] }),
            sermonFile("pray-and-do-not-lose-heart", {
              title: "Pray and Do Not Lose Heart",
              date: "2023-07-29",
              topics: ["prayer", "hope"],
            }),
            sermonFile("his-label-said-thankful", {
              title: "His Label Said Thankful",
              date: "2022-05-28",
              topics: ["gratitude"],
            }),
          ],
        }),
      );

    it("lists every Watch item, newest first, without a Topic", () => {
      expect(
        catalogue()
          .watchItems()
          .map((item) => item.slug),
      ).toEqual([
        "keeping-hope-alive",
        "pray-and-do-not-lose-heart",
        "his-label-said-thankful",
      ]);
    });

    it("keeps only the items with the chosen Topic", () => {
      expect(
        catalogue()
          .watchItems("hope")
          .map((item) => item.slug),
      ).toEqual(["keeping-hope-alive", "pray-and-do-not-lose-heart"]);
    });

    it("resolves a Sermon's Topics to their names", () => {
      expect(catalogue().sermon("pray-and-do-not-lose-heart")?.topics).toEqual([
        { slug: "prayer", name: "Prayer" },
        { slug: "hope", name: "Hope" },
      ]);
    });
  });

  it("links a Sermon to other occasions with the same title, ignoring case and punctuation", () => {
    const catalogue = createCatalogue(
      source({
        sermons: [
          sermonFile("his-label-said-thankful-fredericksburg", {
            title: "His Label Said Thankful",
            date: "2022-05-28",
          }),
          sermonFile("his-label-said-thankful-manassas", {
            title: "His label said: thankful!",
            date: "2021-05-29",
            location: "petersburg-sda",
          }),
          sermonFile("his-label-said-thankful-again", {
            title: "His Label Said  Thankful",
            date: "2023-01-07",
          }),
          sermonFile("his-label-said-grateful", {
            title: "His Label Said Grateful",
          }),
        ],
      }),
    );

    const fredericksburg = catalogue.sermon(
      "his-label-said-thankful-fredericksburg",
    );
    if (!fredericksburg) throw new Error("Sermon missing");

    expect(
      catalogue.alsoPreachedAt(fredericksburg).map((sermon) => sermon.slug),
    ).toEqual([
      "his-label-said-thankful-again",
      "his-label-said-thankful-manassas",
    ]);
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

    it("a Sermon with a Topic missing from the Topic list", () => {
      expect(() =>
        createCatalogue(
          source({
            sermons: [
              sermonFile("keeping-hope-alive-lawai", {
                topics: ["hope", "tithing"],
              }),
            ],
          }),
        ),
      ).toThrow(
        /content\/sermons\/keeping-hope-alive-lawai\.json: topics\.1: .*"tithing"/,
      );
    });

    it("a Sermon referring to an unknown Event", () => {
      expect(() =>
        createCatalogue(
          source({
            sermons: [
              sermonFile("early-adventists-1", {
                event: "camp-meeting-2019",
              }),
            ],
          }),
        ),
      ).toThrow(
        /content\/sermons\/early-adventists-1\.json: event: .*"camp-meeting-2019"/,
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
