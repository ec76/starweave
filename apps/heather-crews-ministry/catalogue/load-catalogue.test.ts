import { describe, expect, it } from "vitest";
import { loadCatalogue } from "./load-catalogue";

describe("loadCatalogue", () => {
  it("loads the site's content files without problems", () => {
    expect(loadCatalogue().sermons().length).toBeGreaterThan(0);
  });
});
