import { describe, expect, it } from "vitest";
import { clipName, clipWarnings, parseClipDefinition } from "./clip-definition";

describe("clipName", () => {
  it("is the source's slug and where the Clip starts", () => {
    expect(clipName("heroes-solid-rock-2021", 100.4)).toBe(
      "heroes-solid-rock-2021-1m40s",
    );
    expect(clipName("heroes-solid-rock-2021", 3723)).toBe(
      "heroes-solid-rock-2021-1h02m03s",
    );
  });
});

const heroes = {
  source: { kind: "sermon", slug: "heroes-solid-rock-2021" },
  videoId: "Ep6UMExc-fI",
  start: "1:40",
  end: "2:13.5",
  framing: { kind: "crop", centre: 0.5 },
  hook: "Confession: I don't like Samson.",
  captions: [
    { at: "1:40", text: "I'm going to start with a confession" },
    { at: "1:46.2", text: "I don't like Samson" },
  ],
  approval: "pending",
};

describe("parseClipDefinition", () => {
  it("reads times written as minutes and seconds into seconds", () => {
    const clip = parseClipDefinition(heroes);

    expect(clip.start).toBe(100);
    expect(clip.end).toBe(133.5);
    expect(clip.captions.map((caption) => caption.at)).toEqual([100, 106.2]);
  });

  it("reads times past the hour", () => {
    const clip = parseClipDefinition({
      ...heroes,
      start: "1:02:03",
      end: "1:02:40",
      captions: [{ at: "1:02:03", text: "Amen" }],
    });

    expect(clip.start).toBe(3723);
  });

  it("refuses a Clip that ends before it starts", () => {
    expect(() =>
      parseClipDefinition({ ...heroes, start: "2:13", end: "1:40" }),
    ).toThrow(/ends before it starts/);
  });

  it("refuses a Clip shorter than 30 seconds", () => {
    expect(() => parseClipDefinition({ ...heroes, end: "2:05" })).toThrow(
      /shorter than 30 seconds/,
    );
  });

  it("refuses a caption too long to fit on two lines", () => {
    expect(() =>
      parseClipDefinition({
        ...heroes,
        captions: [
          {
            at: "1:40",
            text: "he makes mistake after mistake after mistake and yet we look",
          },
        ],
      }),
    ).toThrow(/too long for two lines/);
  });

  it("refuses a Clip longer than 90 seconds", () => {
    expect(() => parseClipDefinition({ ...heroes, end: "3:20" })).toThrow(
      /longer than 90 seconds/,
    );
  });

  it("refuses a caption outside the Clip", () => {
    expect(() =>
      parseClipDefinition({
        ...heroes,
        captions: [{ at: "1:30", text: "too early" }],
      }),
    ).toThrow(/outside the Clip/);
  });

  it("refuses a time that is not minutes and seconds", () => {
    expect(() => parseClipDefinition({ ...heroes, start: "100" })).toThrow();
  });
});

describe("clipWarnings", () => {
  it("warns when a Clip runs past a minute", () => {
    expect(
      clipWarnings(parseClipDefinition({ ...heroes, end: "2:55" })),
    ).toEqual(["The Clip runs 75 seconds; aim for 30 to 60"]);
  });

  it("has nothing to say about a Clip of 30 to 60 seconds", () => {
    expect(clipWarnings(parseClipDefinition(heroes))).toEqual([]);
  });
});
