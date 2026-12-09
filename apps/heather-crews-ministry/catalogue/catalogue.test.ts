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
    works: [],
    workTexts: [],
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

  describe("Works", () => {
    const dissertation = {
      path: "content/works/spiritual-disciplines-of-early-adventists.json",
      data: {
        slug: "spiritual-disciplines-of-early-adventists",
        title: "Spiritual Disciplines of Early Adventists",
        group: "dissertation",
        date: "2016-02",
        outlet: "Digital Commons @ George Fox University",
        url: "https://digitalcommons.georgefox.edu/dmin/139/",
      },
    };

    it("links an external Work to its source with its outlet and date", () => {
      const catalogue = createCatalogue(source({ works: [dissertation] }));

      expect(
        catalogue.work("spiritual-disciplines-of-early-adventists"),
      ).toMatchObject({
        title: "Spiritual Disciplines of Early Adventists",
        date: "2016-02",
        source: {
          kind: "external",
          outlet: "Digital Commons @ George Fox University",
          url: "https://digitalcommons.georgefox.edu/dmin/139/",
        },
      });
    });

    const prayTheScriptures = {
      path: "content/works/pray-the-scriptures.json",
      data: {
        slug: "pray-the-scriptures",
        title: "Pray the Scriptures",
        group: "writing",
        date: "2017-02-01",
        text: "pray-the-scriptures.md",
      },
    };
    const prayTheScripturesText = {
      path: "content/works/pray-the-scriptures.md",
      text: "Choose a passage and let it live in your life.\n",
    };

    it("carries a republished Work's own text from the file it names", () => {
      const catalogue = createCatalogue(
        source({
          works: [prayTheScriptures],
          workTexts: [prayTheScripturesText],
        }),
      );

      expect(catalogue.work("pray-the-scriptures")?.source).toEqual({
        kind: "republished",
        markdown: "Choose a passage and let it live in your life.\n",
      });
    });

    it("groups Works for the Read page, newest first within a group", () => {
      const interview = {
        path: "content/works/called-2022.json",
        data: {
          slug: "called-2022",
          title: "Called 2022",
          group: "interviews",
          date: "2022-05-01",
          outlet: "Vimeo",
          url: "https://vimeo.com/705204889",
        },
      };
      const olderPost = {
        path: "content/works/where-to-begin.json",
        data: {
          ...prayTheScriptures.data,
          slug: "where-to-begin",
          title: "Where to Begin?",
          date: "2017-01-25",
        },
      };
      const catalogue = createCatalogue(
        source({
          works: [interview, olderPost, dissertation, prayTheScriptures],
          workTexts: [prayTheScripturesText],
        }),
      );

      expect(
        catalogue.worksByGroup().map(({ group, works }) => ({
          group,
          slugs: works.map((work) => work.slug),
        })),
      ).toEqual([
        { group: "writing", slugs: ["pray-the-scriptures", "where-to-begin"] },
        {
          group: "dissertation",
          slugs: ["spiritual-disciplines-of-early-adventists"],
        },
        { group: "interviews", slugs: ["called-2022"] },
      ]);
    });

    it("leaves out groups with no Works", () => {
      const catalogue = createCatalogue(source({ works: [dissertation] }));

      expect(catalogue.worksByGroup().map(({ group }) => group)).toEqual([
        "dissertation",
      ]);
    });

    describe("rejects invalid Works, naming the file", () => {
      function withData(
        file: { path: string; data: object },
        overrides: Record<string, unknown>,
      ) {
        return { path: file.path, data: { ...file.data, ...overrides } };
      }

      it("a Work with both an external link and its own text", () => {
        expect(() =>
          createCatalogue(
            source({
              works: [withData(dissertation, { text: "dissertation.md" })],
              workTexts: [
                {
                  path: "content/works/dissertation.md",
                  text: "The dissertation.",
                },
              ],
            }),
          ),
        ).toThrow(
          /content\/works\/spiritual-disciplines-of-early-adventists\.json: .*exactly one of url .* or text/,
        );
      });

      it("a Work with neither an external link nor its own text", () => {
        expect(() =>
          createCatalogue(
            source({
              works: [withData(dissertation, { url: undefined })],
            }),
          ),
        ).toThrow(
          /content\/works\/spiritual-disciplines-of-early-adventists\.json: .*exactly one of url .* or text/,
        );
      });

      it("an external Work without its outlet", () => {
        expect(() =>
          createCatalogue(
            source({
              works: [withData(dissertation, { outlet: undefined })],
            }),
          ),
        ).toThrow(
          /content\/works\/spiritual-disciplines-of-early-adventists\.json: outlet: /,
        );
      });

      it("a republished Work whose text file is missing", () => {
        expect(() =>
          createCatalogue(source({ works: [prayTheScriptures] })),
        ).toThrow(
          /content\/works\/pray-the-scriptures\.json: text: .*content\/works\/pray-the-scriptures\.md/,
        );
      });

      it("a Work in an unknown group", () => {
        expect(() =>
          createCatalogue(
            source({ works: [withData(dissertation, { group: "podcasts" })] }),
          ),
        ).toThrow(
          /content\/works\/spiritual-disciplines-of-early-adventists\.json: group: /,
        );
      });
    });
  });
});
