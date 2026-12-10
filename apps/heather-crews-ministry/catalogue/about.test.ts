import { describe, expect, it } from "vitest";
import { createCatalogue, type ContentSource } from "./catalogue";

function source(overrides: Partial<ContentSource> = {}): ContentSource {
  return {
    topics: { path: "content/topics.json", data: [] },
    locations: [],
    events: [],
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
    ...overrides,
  };
}

function photoFile(slug: string, overrides: Record<string, unknown> = {}) {
  return {
    path: `content/photos/${slug}.json`,
    data: {
      slug,
      alt: "Heather preaching from the pulpit",
      width: 1600,
      height: 1200,
      ...overrides,
    },
  };
}

function positionFile(slug: string, overrides: Record<string, unknown> = {}) {
  return {
    path: `content/positions/${slug}.json`,
    data: {
      slug,
      organization: "Keene Church",
      role: "Pastor",
      kind: "ministry",
      ...overrides,
    },
  };
}

function coverageFile(slug: string, overrides: Record<string, unknown> = {}) {
  return {
    path: `content/coverage/${slug}.json`,
    data: {
      slug,
      title: "Historic training focuses on church revitalization",
      outlet: "NAD News",
      date: "2021-11-17",
      url: "https://www.nadadventist.org/news/historic-training",
      ...overrides,
    },
  };
}

const slugs = (items: { slug: string }[]) => items.map((item) => item.slug);

describe("Positions", () => {
  it("groups Positions into ministry then service roles", () => {
    const catalogue = createCatalogue(
      source({
        positions: [
          positionFile("managing-editor", {
            organization: "Best Practices for Adventist Ministry",
            role: "Managing Editor",
            kind: "service",
            startYear: 2021,
            endYear: 2023,
          }),
          positionFile("keene", { startYear: 2004, endYear: 2014 }),
        ],
      }),
    );

    expect(
      catalogue
        .positionsByKind()
        .map(({ kind, positions }) => [kind, slugs(positions)]),
    ).toEqual([
      ["ministry", ["keene"]],
      ["service", ["managing-editor"]],
    ]);
  });

  it("leaves out a kind with no Positions", () => {
    const catalogue = createCatalogue(
      source({ positions: [positionFile("keene")] }),
    );

    expect(catalogue.positionsByKind().map(({ kind }) => kind)).toEqual([
      "ministry",
    ]);
  });

  it("lists Positions newest first: current ones, then by the year they ended", () => {
    const catalogue = createCatalogue(
      source({
        positions: [
          positionFile("keene", { startYear: 2004, endYear: 2014 }),
          positionFile("nadei", { startYear: 2023, current: true }),
          positionFile("courthouse-road", { startYear: 2016, endYear: 2021 }),
          positionFile("ministerial", { startYear: 2021, endYear: 2023 }),
        ],
      }),
    );

    const [ministry] = catalogue.positionsByKind();
    expect(slugs(ministry?.positions ?? [])).toEqual([
      "nadei",
      "ministerial",
      "courthouse-road",
      "keene",
    ]);
  });

  it("puts the later start first when two Positions end the same year, counting a missing start as the end year", () => {
    const catalogue = createCatalogue(
      source({
        positions: [
          positionFile("courthouse-road", { startYear: 2016, endYear: 2021 }),
          positionFile("potomac", { endYear: 2021 }),
        ],
      }),
    );

    const [ministry] = catalogue.positionsByKind();
    expect(slugs(ministry?.positions ?? [])).toEqual([
      "potomac",
      "courthouse-road",
    ]);
  });

  it("puts Positions with no known years last, in content order", () => {
    const catalogue = createCatalogue(
      source({
        positions: [
          positionFile("brownwood"),
          positionFile("cleburne"),
          positionFile("keene", { startYear: 2004, endYear: 2014 }),
        ],
      }),
    );

    const [ministry] = catalogue.positionsByKind();
    expect(slugs(ministry?.positions ?? [])).toEqual([
      "keene",
      "brownwood",
      "cleburne",
    ]);
  });

  it("gives a Position its District and its photo", () => {
    const catalogue = createCatalogue(
      source({
        photos: [photoFile("williamsburg-pulpit")],
        positions: [
          positionFile("williamsburg", {
            organization: "Potomac Conference",
            district: "Williamsburg District",
            photo: "williamsburg-pulpit",
          }),
        ],
      }),
    );

    const position = catalogue.positionsByKind()[0]?.positions[0];
    expect(position?.district).toBe("Williamsburg District");
    expect(position?.photo?.slug).toBe("williamsburg-pulpit");
  });

  describe("rejects invalid Positions, naming the file", () => {
    it("a Position that is neither a ministry nor a service role", () => {
      expect(() =>
        createCatalogue(
          source({ positions: [positionFile("keene", { kind: "hobby" })] }),
        ),
      ).toThrow(/content\/positions\/keene\.json: kind: /);
    });

    it("a Position that ended before it started", () => {
      expect(() =>
        createCatalogue(
          source({
            positions: [
              positionFile("keene", { startYear: 2014, endYear: 2004 }),
            ],
          }),
        ),
      ).toThrow(/content\/positions\/keene\.json: endYear: /);
    });

    it("a current Position with an end year", () => {
      expect(() =>
        createCatalogue(
          source({
            positions: [
              positionFile("nadei", { current: true, endYear: 2024 }),
            ],
          }),
        ),
      ).toThrow(/content\/positions\/nadei\.json: endYear: /);
    });

    it("a Position naming a photo that does not exist", () => {
      expect(() =>
        createCatalogue(
          source({ positions: [positionFile("keene", { photo: "missing" })] }),
        ),
      ).toThrow(/content\/positions\/keene\.json: photo: .*"missing"/);
    });
  });
});

describe("Photos", () => {
  it("finds a photo by slug, with its credit when known", () => {
    const catalogue = createCatalogue(
      source({
        photos: [
          photoFile("keene-sermon", { credit: "JVL Expressions" }),
          photoFile("campus-regalia"),
        ],
      }),
    );

    expect(catalogue.photo("keene-sermon")?.credit).toBe("JVL Expressions");
    expect(catalogue.photo("campus-regalia")?.credit).toBeUndefined();
    expect(catalogue.photo("missing")).toBeUndefined();
  });

  describe("rejects a photo without alternative text, naming the file", () => {
    it("when alt is missing", () => {
      expect(() =>
        createCatalogue(
          source({ photos: [photoFile("keene", { alt: undefined })] }),
        ),
      ).toThrow(/content\/photos\/keene\.json: alt: /);
    });

    it("when alt is blank", () => {
      expect(() =>
        createCatalogue(
          source({ photos: [photoFile("keene", { alt: "  " })] }),
        ),
      ).toThrow(/content\/photos\/keene\.json: alt: /);
    });
  });
});

describe("Coverage", () => {
  it("lists Coverage newest first", () => {
    const catalogue = createCatalogue(
      source({
        coverage: [
          coverageFile("older", { date: "2019-05" }),
          coverageFile("newer", { date: "2021-11-17" }),
        ],
      }),
    );

    expect(slugs(catalogue.coverage())).toEqual(["newer", "older"]);
  });

  it("links the pull quote to the Coverage it comes from", () => {
    const catalogue = createCatalogue(
      source({
        coverage: [coverageFile("nad-news-revitalization")],
        pullQuote: {
          path: "content/copy/pull-quote.json",
          data: {
            text: "This is the church I choose.",
            coverage: "nad-news-revitalization",
          },
        },
      }),
    );

    expect(catalogue.pullQuote()).toEqual({
      text: "This is the church I choose.",
      source: expect.objectContaining({
        url: "https://www.nadadventist.org/news/historic-training",
      }),
    });
  });

  it("rejects a pull quote naming Coverage that does not exist", () => {
    expect(() =>
      createCatalogue(
        source({
          pullQuote: {
            path: "content/copy/pull-quote.json",
            data: { text: "Quote", coverage: "missing" },
          },
        }),
      ),
    ).toThrow(/content\/copy\/pull-quote\.json: coverage: .*"missing"/);
  });
});

describe("approved copy", () => {
  it("returns a piece of approved copy by name", () => {
    const catalogue = createCatalogue(
      source({
        copyTexts: [{ path: "content/copy/long-bio.md", text: "Dr. Crews…" }],
      }),
    );

    expect(catalogue.copy("long-bio")).toBe("Dr. Crews…");
  });

  it("names the missing file when a piece of copy is missing", () => {
    const catalogue = createCatalogue(source());

    expect(() => catalogue.copy("long-bio")).toThrow(
      /content\/copy\/long-bio\.md/,
    );
  });
});
