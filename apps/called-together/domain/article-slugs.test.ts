import { describe, expect, it } from "vitest";
import { slugCandidates, slugify } from "./article-slugs.js";

describe("slugCandidates", () => {
  it("tries the title, then the author's name, then the year, then a number", () => {
    expect(slugCandidates("Spring appeal", "María López", 2027)).toEqual([
      "spring-appeal",
      "spring-appeal-maria-lopez",
      "spring-appeal-maria-lopez-2027",
      "spring-appeal-maria-lopez-2027-2",
      "spring-appeal-maria-lopez-2027-3",
      "spring-appeal-maria-lopez-2027-4",
      "spring-appeal-maria-lopez-2027-5",
      "spring-appeal-maria-lopez-2027-6",
      "spring-appeal-maria-lopez-2027-7",
      "spring-appeal-maria-lopez-2027-8",
      "spring-appeal-maria-lopez-2027-9",
    ]);
  });
  it("offers nothing for a title with no letters or digits", () => {
    expect(slugCandidates("—", "María López", 2027)).toEqual([]);
  });
  it("shortens the title part so every candidate fits the limit", () => {
    const title = "longword ".repeat(30);
    for (const slug of slugCandidates(title, "María López", 2027)) {
      expect(slug.length).toBeLessThanOrEqual(160);
      expect(slug).toMatch(/^longword-/);
    }
    expect(slugCandidates(title, "María López", 2027)[2]).toMatch(
      /-maria-lopez-2027$/,
    );
  });
});

describe("slugify", () => {
  it("turns a title into a lowercase hyphenated slug", () => {
    expect(slugify("Spring Appeal")).toBe("spring-appeal");
  });
  it("folds Spanish accents and letters into plain ones", () => {
    expect(slugify("Niños y pingüinos: ¡Mañana!")).toBe(
      "ninos-y-pinguinos-manana",
    );
  });
  it("never produces repeated, leading or trailing hyphens", () => {
    expect(slugify("  Spring – a fresh-start --- appeal! ")).toBe(
      "spring-a-fresh-start-appeal",
    );
  });
  it("is empty when the title has no letters or digits", () => {
    expect(slugify("¿?! —")).toBe("");
  });
  it("cuts a long title at a word boundary within the limit", () => {
    const title = "word ".repeat(40); // "word-word-…" is 199 characters
    const slug = slugify(title, 22);
    expect(slug).toBe("word-word-word-word");
  });
});
