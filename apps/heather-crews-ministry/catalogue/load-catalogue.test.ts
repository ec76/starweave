import { describe, expect, it } from "vitest";
import { loadCatalogue } from "./load-catalogue";

describe("loadCatalogue", () => {
  it("loads the site's content files without problems", () => {
    expect(loadCatalogue().sermons().length).toBeGreaterThan(0);
  });

  it("links His Label Said Thankful at Fredericksburg and Manassas both ways", () => {
    const catalogue = loadCatalogue();
    const alsoPreachedAt = (slug: string) => {
      const sermon = catalogue.sermon(slug);
      if (!sermon) throw new Error(`Sermon ${slug} missing`);
      return catalogue.alsoPreachedAt(sermon).map((other) => other.slug);
    };

    expect(
      alsoPreachedAt("his-label-said-thankful-fredericksburg-2022"),
    ).toEqual(["his-label-said-thankful-manassas-2021"]);
    expect(alsoPreachedAt("his-label-said-thankful-manassas-2021")).toEqual([
      "his-label-said-thankful-fredericksburg-2022",
    ]);
  });

  it("follows the 2019 camp meeting Series through its five Presentations in order", () => {
    const series = loadCatalogue().series(
      "devotional-life-of-early-adventists",
    );

    expect(series?.parts.map(({ kind, date }) => `${kind} ${date}`)).toEqual([
      "presentation 2019-07-08",
      "presentation 2019-07-09",
      "presentation 2019-07-10",
      "presentation 2019-07-11",
      "presentation 2019-07-12",
    ]);
  });
});
