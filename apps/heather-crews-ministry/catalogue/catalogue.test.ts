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

function devotionalFile(
  slug: string,
  overrides: Record<string, unknown> = {},
): { path: string; data: unknown } {
  return {
    path: `content/devotionals/${slug}.json`,
    data: {
      slug,
      title: "Stand firm",
      date: "2021-03-02",
      recording: {
        platform: "youtube",
        videoId: "BCtmMFwooEg",
        language: "en",
      },
      ...overrides,
    },
  };
}

function presentationFile(
  slug: string,
  overrides: Record<string, unknown> = {},
): { path: string; data: unknown } {
  return {
    path: `content/presentations/${slug}.json`,
    data: {
      slug,
      title: "Creative Community Connections",
      date: "2023-06-29",
      recordings: [
        { platform: "youtube", videoId: "vNbgdLnc9nc", language: "en" },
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

function interviewFile(
  slug: string,
  overrides: Record<string, unknown> = {},
): { path: string; data: unknown } {
  return {
    path: `content/interviews/${slug}.json`,
    data: {
      slug,
      title: "Called 2022: Heather Crews",
      date: "2022-05-01",
      outlet: "TEAM",
      recordings: [{ platform: "vimeo", videoId: "705204889", language: "en" }],
      ...overrides,
    },
  };
}

function source(overrides: Partial<ContentSource> = {}): ContentSource {
  return {
    topics,
    locations: [lawai, petersburg],
    events: [campMeeting],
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

  it("takes an online Sermon with an Event and no Location", () => {
    const online = sermonFile("lessons-from-an-unliked-hero", {
      event: "manitoba-saskatchewan-camp-meeting-2019",
    });
    delete (online.data as Record<string, unknown>).location;

    const [sermon] = createCatalogue(source({ sermons: [online] })).sermons();

    expect(sermon?.location).toBeUndefined();
    expect(sermon?.event?.name).toBe("Manitoba-Saskatchewan Camp Meeting 2019");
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
          devotionals: [devotionalFile("stand-firm", { date: "2022-12-01" })],
          interviews: [interviewFile("called-2022", { date: "2023-08" })],
        }),
      );

    it("lists every Watch item, newest first, without a Topic", () => {
      expect(
        catalogue()
          .watchItems()
          .map((item) => item.slug),
      ).toEqual([
        "keeping-hope-alive",
        "called-2022",
        "pray-and-do-not-lose-heart",
        "stand-firm",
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

  it("links a Sermon to the other times it was preached under the same title, ignoring case and punctuation", () => {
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

  it("lists Devotionals newest first", () => {
    const catalogue = createCatalogue(
      source({
        devotionals: [
          devotionalFile("stand-firm-2021-03-02"),
          devotionalFile("they-cried-out-to-the-lord-2021-04-29", {
            title: "They cried out to the Lord",
            date: "2021-04-29",
            recording: {
              platform: "youtube",
              videoId: "eKefJRUwpKM",
              language: "en",
            },
          }),
        ],
      }),
    );

    expect(catalogue.devotionals()).toEqual([
      {
        slug: "they-cried-out-to-the-lord-2021-04-29",
        title: "They cried out to the Lord",
        date: "2021-04-29",
        recording: {
          platform: "youtube",
          videoId: "eKefJRUwpKM",
          language: "en",
        },
      },
      {
        slug: "stand-firm-2021-03-02",
        title: "Stand firm",
        date: "2021-03-02",
        recording: {
          platform: "youtube",
          videoId: "BCtmMFwooEg",
          language: "en",
        },
      },
    ]);
  });

  describe("Presentations", () => {
    it("lists a Presentation with neither a Location nor an Event", () => {
      const catalogue = createCatalogue(
        source({ presentations: [presentationFile("creative-community")] }),
      );

      const presentation = catalogue.presentation("creative-community");

      expect(presentation?.title).toBe("Creative Community Connections");
      expect(presentation?.location).toBeUndefined();
      expect(presentation?.event).toBeUndefined();
      expect(catalogue.presentations().map(({ slug }) => slug)).toEqual([
        "creative-community",
      ]);
    });

    it("gives a Presentation its Location and Event when it names them", () => {
      const catalogue = createCatalogue(
        source({
          presentations: [
            presentationFile("early-adventists-1", {
              location: "lawai-valley-sda",
              event: "manitoba-saskatchewan-camp-meeting-2019",
            }),
          ],
        }),
      );

      const presentation = catalogue.presentation("early-adventists-1");

      expect(presentation?.location?.name).toBe("Lawai Valley SDA Church");
      expect(presentation?.event?.name).toBe(
        "Manitoba-Saskatchewan Camp Meeting 2019",
      );
    });

    it("shares Watch and its Topic filter with Sermons, newest first", () => {
      const catalogue = createCatalogue(
        source({
          sermons: [sermonFile("keeping-hope-alive", { topics: ["hope"] })],
          presentations: [
            presentationFile("creative-community", { topics: ["hope"] }),
            presentationFile("how-to-manage-time", {
              title: "How to Manage Time",
              date: "2022-06-19",
              topics: ["prayer"],
            }),
          ],
        }),
      );

      expect(
        catalogue.watchItems().map(({ kind, slug }) => `${kind} ${slug}`),
      ).toEqual([
        "sermon keeping-hope-alive",
        "presentation creative-community",
        "presentation how-to-manage-time",
      ]);
      expect(catalogue.watchItems("hope").map(({ slug }) => slug)).toEqual([
        "keeping-hope-alive",
        "creative-community",
      ]);
    });
  });

  describe("Series", () => {
    const earlyAdventists = (part: number, date: string) =>
      presentationFile(`early-adventists-${part}`, {
        title: `Devotional Life of Early Adventists, Part ${part}`,
        date,
      });

    const seriesFile = (parts: string[]) => ({
      path: "content/series/early-adventists.json",
      data: {
        slug: "early-adventists",
        title: "Devotional Life of Early Adventists",
        parts,
      },
    });

    const catalogue = () =>
      createCatalogue(
        source({
          sermons: [sermonFile("compassion-sabbath", { date: "2019-07-13" })],
          presentations: [
            earlyAdventists(1, "2019-07-08"),
            earlyAdventists(2, "2019-07-09"),
            earlyAdventists(3, "2019-07-10"),
          ],
          series: [
            seriesFile([
              "early-adventists-1",
              "early-adventists-2",
              "early-adventists-3",
              "compassion-sabbath",
            ]),
          ],
        }),
      );

    it("keeps its parts, Sermons and Presentations, in the order listed", () => {
      const series = catalogue().series("early-adventists");

      expect(series?.title).toBe("Devotional Life of Early Adventists");
      expect(series?.parts.map(({ kind, slug }) => `${kind} ${slug}`)).toEqual([
        "presentation early-adventists-1",
        "presentation early-adventists-2",
        "presentation early-adventists-3",
        "sermon compassion-sabbath",
      ]);
      expect(
        catalogue()
          .allSeries()
          .map(({ slug }) => slug),
      ).toEqual(["early-adventists"]);
    });

    it("gives each part its number and the previous and next parts", () => {
      const place = (kind: "sermon" | "presentation", slug: string) => {
        const found = catalogue().seriesPlace({ kind, slug });
        return (
          found && {
            series: found.series.slug,
            number: found.number,
            previous: found.previous?.slug,
            next: found.next?.slug,
          }
        );
      };

      expect(place("presentation", "early-adventists-1")).toEqual({
        series: "early-adventists",
        number: 1,
        previous: undefined,
        next: "early-adventists-2",
      });
      expect(place("presentation", "early-adventists-2")).toEqual({
        series: "early-adventists",
        number: 2,
        previous: "early-adventists-1",
        next: "early-adventists-3",
      });
      expect(place("sermon", "compassion-sabbath")).toEqual({
        series: "early-adventists",
        number: 4,
        previous: "early-adventists-3",
        next: undefined,
      });
    });

    it("has no place for an item outside every Series", () => {
      const withOther = createCatalogue(
        source({ presentations: [presentationFile("creative-community")] }),
      );

      expect(
        withOther.seriesPlace({
          kind: "presentation",
          slug: "creative-community",
        }),
      ).toBeUndefined();
    });

    describe("rejects an invalid Series, naming the file", () => {
      it("a part that is neither a Sermon nor a Presentation", () => {
        expect(() =>
          createCatalogue(
            source({
              presentations: [earlyAdventists(1, "2019-07-08")],
              series: [
                seriesFile(["early-adventists-1", "early-adventists-9"]),
              ],
            }),
          ),
        ).toThrow(
          /content\/series\/early-adventists\.json: parts\.1: .*"early-adventists-9"/,
        );
      });

      it("a part whose slug names both a Sermon and a Presentation", () => {
        expect(() =>
          createCatalogue(
            source({
              sermons: [sermonFile("early-adventists-1")],
              presentations: [earlyAdventists(1, "2019-07-08")],
              series: [seriesFile(["early-adventists-1"])],
            }),
          ),
        ).toThrow(
          /content\/series\/early-adventists\.json: parts\.0: .*"early-adventists-1"/,
        );
      });

      it("a part already in another Series", () => {
        expect(() =>
          createCatalogue(
            source({
              presentations: [earlyAdventists(1, "2019-07-08")],
              series: [
                seriesFile(["early-adventists-1"]),
                {
                  path: "content/series/camp-meeting.json",
                  data: {
                    slug: "camp-meeting",
                    title: "Camp meeting",
                    parts: ["early-adventists-1"],
                  },
                },
              ],
            }),
          ),
        ).toThrow(
          /content\/series\/camp-meeting\.json: parts\.0: .*"early-adventists-1".*content\/series\/early-adventists\.json/,
        );
      });
    });
  });

  describe("a Sermon's photo", () => {
    const pulpit = {
      path: "content/photos/lawai-pulpit.json",
      data: {
        slug: "lawai-pulpit",
        alt: "Heather preaching at Lawai Valley",
        width: 1600,
        height: 1200,
      },
    };

    it("is the photo it names", () => {
      const catalogue = createCatalogue(
        source({
          photos: [pulpit],
          sermons: [
            sermonFile("keeping-hope-alive", { photo: "lawai-pulpit" }),
          ],
        }),
      );

      expect(catalogue.sermon("keeping-hope-alive")?.photo?.alt).toBe(
        "Heather preaching at Lawai Valley",
      );
    });

    it("is optional", () => {
      const catalogue = createCatalogue(
        source({ sermons: [sermonFile("keeping-hope-alive")] }),
      );

      expect(catalogue.sermon("keeping-hope-alive")?.photo).toBeUndefined();
    });

    it("must exist, or the build fails naming the Sermon's file", () => {
      expect(() =>
        createCatalogue(
          source({
            photos: [pulpit],
            sermons: [sermonFile("keeping-hope-alive", { photo: "missing" })],
          }),
        ),
      ).toThrow(
        /content\/sermons\/keeping-hope-alive\.json: photo: .*"missing"/,
      );
    });
  });

  describe("rejects invalid content, naming the file", () => {
    it("a Sermon with neither a Location nor an Event", () => {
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

    it("a YouTube Recording whose video ID is not one", () => {
      expect(() =>
        createCatalogue(
          source({
            sermons: [
              sermonFile("keeping-hope-alive-lawai", {
                recordings: [
                  {
                    platform: "youtube",
                    videoId: "https://youtu.be/YQGoSahNHH0",
                    language: "en",
                  },
                ],
              }),
            ],
          }),
        ),
      ).toThrow(
        /content\/sermons\/keeping-hope-alive-lawai\.json: recordings\.0\.videoId: /,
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

    it("a Devotional with a Location", () => {
      expect(() =>
        createCatalogue(
          source({
            devotionals: [
              devotionalFile("stand-firm", { location: "lawai-valley-sda" }),
            ],
          }),
        ),
      ).toThrow(/content\/devotionals\/stand-firm\.json: .*location/);
    });

    it("a Devotional without its Recording", () => {
      const withoutRecording = devotionalFile("stand-firm");
      delete (withoutRecording.data as Record<string, unknown>).recording;

      expect(() =>
        createCatalogue(source({ devotionals: [withoutRecording] })),
      ).toThrow(/content\/devotionals\/stand-firm\.json: recording: .+/);
    });

    it("an Interview without its outlet", () => {
      const interview = interviewFile("called-2022");
      delete (interview.data as Record<string, unknown>).outlet;

      expect(() =>
        createCatalogue(source({ interviews: [interview] })),
      ).toThrow(/content\/interviews\/called-2022\.json: outlet: .+/);
    });

    it("an Interview without a Recording", () => {
      expect(() =>
        createCatalogue(
          source({
            interviews: [interviewFile("called-2022", { recordings: [] })],
          }),
        ),
      ).toThrow(/content\/interviews\/called-2022\.json: recordings: .+/);
    });

    it("two Devotionals with the same slug", () => {
      const first = devotionalFile("stand-firm");
      const second = {
        ...devotionalFile("stand-firm", { date: "2021-03-09" }),
        path: "content/devotionals/stand-firm-again.json",
      };

      expect(() =>
        createCatalogue(source({ devotionals: [first, second] })),
      ).toThrow(
        /content\/devotionals\/stand-firm-again\.json: slug: .*"stand-firm"/,
      );
    });
  });

  it("lists Interviews newest first, allowing a partial date", () => {
    const catalogue = createCatalogue(
      source({
        interviews: [
          interviewFile("cultivate-interview-2", {
            title: "Cultivate interview, part 2",
            date: "2017-03",
            outlet: "WeCultivate.org",
            recordings: [
              { platform: "vimeo", videoId: "207082127", language: "en" },
            ],
          }),
          interviewFile("called-2022"),
        ],
      }),
    );

    expect(catalogue.interviews()).toEqual([
      {
        slug: "called-2022",
        title: "Called 2022: Heather Crews",
        date: "2022-05-01",
        outlet: "TEAM",
        recordings: [
          { platform: "vimeo", videoId: "705204889", language: "en" },
        ],
      },
      {
        slug: "cultivate-interview-2",
        title: "Cultivate interview, part 2",
        date: "2017-03",
        outlet: "WeCultivate.org",
        recordings: [
          { platform: "vimeo", videoId: "207082127", language: "en" },
        ],
      },
    ]);
  });

  describe("Works", () => {
    const dissertation = {
      path: "content/works/spiritual-disciplines-of-early-adventists.json",
      data: {
        slug: "spiritual-disciplines-of-early-adventists",
        title: "Spiritual Disciplines of Early Adventists",
        group: "dissertation",
        summary: "A short summary.",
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
        summary: "A short summary.",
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
        photos: [],
        readingMinutes: 1,
      });
    });

    it("gives a republished Work's reading time at 200 words a minute, rounded up", () => {
      const catalogue = createCatalogue(
        source({
          works: [prayTheScriptures],
          workTexts: [
            {
              ...prayTheScripturesText,
              text: `## 1. Pray\n\n${"word ".repeat(399)}\n\n![1999](photo:start-of-ministry)\n`,
            },
          ],
          photos: [startOfMinistry],
        }),
      );

      // 401 words of text ("1." and "Pray" included, the photo line not).
      const workSource = catalogue.work("pray-the-scriptures")?.source;
      expect(
        workSource?.kind === "republished" ? workSource.readingMinutes : 0,
      ).toBe(3);
    });

    const startOfMinistry = {
      path: "content/photos/start-of-ministry.json",
      data: {
        slug: "start-of-ministry",
        alt: "Heather preaching with an open Bible in 1999",
        width: 576,
        height: 853,
      },
    };

    it("carries the photos a republished Work's text shows, in order", () => {
      const twentyYearsIn = {
        ...startOfMinistry,
        path: "content/photos/twenty-years-in.json",
        data: { ...startOfMinistry.data, slug: "twenty-years-in" },
      };
      const catalogue = createCatalogue(
        source({
          photos: [twentyYearsIn, startOfMinistry],
          works: [prayTheScriptures],
          workTexts: [
            {
              ...prayTheScripturesText,
              text: "Then and now.\n\n![1999](photo:start-of-ministry)\n![2019](photo:twenty-years-in)\n",
            },
          ],
        }),
      );

      const workSource = catalogue.work("pray-the-scriptures")?.source;
      expect(
        workSource?.kind === "republished"
          ? workSource.photos.map(({ slug }) => slug)
          : [],
      ).toEqual(["start-of-ministry", "twenty-years-in"]);
    });

    describe("the next Work to read", () => {
      function republished(slug: string, date: string) {
        return {
          file: {
            path: `content/works/${slug}.json`,
            data: { ...prayTheScriptures.data, slug, date, text: `${slug}.md` },
          },
          text: { path: `content/works/${slug}.md`, text: "Words.\n" },
        };
      }
      const newest = republished("twenty-years-in", "2019-01");
      const middle = republished("where-to-begin", "2017-01-25");
      const oldest = republished("journey-with-jesus", "2016-11");
      const externalWriting = {
        path: "content/works/elsewhere.json",
        data: {
          slug: "elsewhere",
          title: "Elsewhere",
          group: "writing",
          summary: "A short summary.",
          date: "2018",
          outlet: "Adventist Review",
          url: "https://example.com/elsewhere",
        },
      };

      it("is the next republished Work in its group, newest first, wrapping round", () => {
        const catalogue = createCatalogue(
          source({
            works: [oldest.file, externalWriting, newest.file, middle.file],
            workTexts: [oldest.text, newest.text, middle.text],
          }),
        );

        expect(catalogue.nextWork("twenty-years-in")?.slug).toBe(
          "where-to-begin",
        );
        expect(catalogue.nextWork("where-to-begin")?.slug).toBe(
          "journey-with-jesus",
        );
        expect(catalogue.nextWork("journey-with-jesus")?.slug).toBe(
          "twenty-years-in",
        );
      });

      it("is none for the only republished Work in its group", () => {
        const catalogue = createCatalogue(
          source({
            works: [newest.file, externalWriting],
            workTexts: [newest.text],
          }),
        );

        expect(catalogue.nextWork("twenty-years-in")).toBeUndefined();
      });
    });

    it("groups Works for the Read page, newest first within a group", () => {
      const interview = {
        path: "content/works/called-2022.json",
        data: {
          slug: "called-2022",
          title: "Called 2022",
          group: "interviews",
          summary: "A short summary.",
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

      it("a republished Work whose text shows a photo that does not exist", () => {
        expect(() =>
          createCatalogue(
            source({
              works: [prayTheScriptures],
              workTexts: [
                { ...prayTheScripturesText, text: "![](photo:missing)\n" },
              ],
            }),
          ),
        ).toThrow(
          /content\/works\/pray-the-scriptures\.md: photo: .*"missing"/,
        );
      });

      it("a republished Work whose photo line shares a block with text", () => {
        expect(() =>
          createCatalogue(
            source({
              photos: [startOfMinistry],
              works: [prayTheScriptures],
              workTexts: [
                {
                  ...prayTheScripturesText,
                  text: "Opening paragraph.\n![At the start](photo:start-of-ministry)\n",
                },
              ],
            }),
          ),
        ).toThrow(
          /content\/works\/pray-the-scriptures\.md: photo: .*"start-of-ministry".*blank line/,
        );
      });

      it("a Work without a summary", () => {
        expect(() =>
          createCatalogue(
            source({ works: [withData(dissertation, { summary: " " })] }),
          ),
        ).toThrow(
          /content\/works\/spiritual-disciplines-of-early-adventists\.json: summary: /,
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
