import { describe, expect, it } from "vitest";
import {
  clipName,
  clipWarnings,
  checkWithinRecording,
  plainName,
  youtubeVideoId,
  parseClipDefinition,
  playedLength,
  playedParts,
  playedTime,
  wholeMessageUrl,
} from "./clip-definition";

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

describe("plainName", () => {
  it("accepts a Clip's name or a slug", () => {
    expect(plainName("heroes-solid-rock-2021-1m40s")).toBe(
      "heroes-solid-rock-2021-1m40s",
    );
  });

  it("refuses anything that could reach outside its folder", () => {
    for (const name of ["../../example", "a/b", "a\\b", "..", "", "C:x"]) {
      expect(() => plainName(name)).toThrow(/not a plain name/);
    }
  });
});

describe("youtubeVideoId", () => {
  it("accepts YouTube's 11-character id", () => {
    expect(youtubeVideoId("Ep6UMExc-fI")).toBe("Ep6UMExc-fI");
  });

  it("refuses anything else, such as a path", () => {
    for (const id of ["../../outside", "Ep6UMExc-f", "Ep6UMExc/fI", ""]) {
      expect(() => youtubeVideoId(id)).toThrow(/not a YouTube video id/);
    }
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
  closingQuote: "The victory belongs to God.",
  approval: "pending",
};

describe("parseClipDefinition", () => {
  it("reads times written as minutes and seconds into seconds", () => {
    const clip = parseClipDefinition(heroes);

    expect(clip.start).toBe(100);
    expect(clip.end).toBe(133.5);
    expect(clip.captions.map((caption) => caption.at)).toEqual([100, 106.2]);
  });

  it("refuses a video id or slug that is not a plain name", () => {
    expect(() =>
      parseClipDefinition({ ...heroes, videoId: "../Ep6UMExc-fI" }),
    ).toThrow(/YouTube video id/);
    expect(() =>
      parseClipDefinition({
        ...heroes,
        source: { kind: "sermon", slug: "../heroes" },
      }),
    ).toThrow(/not a plain name/);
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

  it("accepts exactly 30 or 90 seconds, whatever fraction the start has", () => {
    const from = (start: string, end: string) =>
      parseClipDefinition({
        ...heroes,
        start,
        end,
        captions: [{ at: start, text: "Amen" }],
      });

    // 32.001 - 2.001 and 90.067 - 0.067 miss by a rounding error
    expect(() => from("0:02.001", "0:32.001")).not.toThrow();
    expect(() => from("0:00.067", "1:30.067")).not.toThrow();
    expect(() => from("0:02.001", "0:32")).toThrow(/shorter than 30/);
    expect(() => from("0:00.067", "1:30.068")).toThrow(/longer than 90/);
  });

  it("lets a draft run long or have captions that start together, since skips and hand edits fix them before rendering", () => {
    const draft = {
      ...heroes,
      end: "3:20",
      captions: [
        { at: "1:41", text: "one two three four five six" },
        { at: "1:41", text: "seven" },
      ],
    };

    expect(parseClipDefinition(draft, { draft: true }).end).toBe(200);
    expect(() => parseClipDefinition(draft)).toThrow(/longer than 90/);
  });

  it("still refuses a draft that ends before it starts", () => {
    expect(() =>
      parseClipDefinition(
        { ...heroes, start: "2:13", end: "1:40" },
        { draft: true },
      ),
    ).toThrow(/ends before it starts/);
  });

  it("refuses a closing quote too long for the card", () => {
    expect(() =>
      parseClipDefinition({
        ...heroes,
        closingQuote:
          "Because the victory does not belong to you, the victory belongs to God, amen and amen",
      }),
    ).toThrow(/closing quote is too long/);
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

describe("skips", () => {
  const longer = {
    ...heroes,
    start: "1:40",
    end: "2:30",
    skips: [{ from: "1:50", to: "1:55.5" }],
  };

  it("plays the Clip without its skipped stretches", () => {
    expect(playedParts(parseClipDefinition(longer))).toEqual([
      { from: 100, to: 110 },
      { from: 115.5, to: 150 },
    ]);
  });

  it("plays the whole Clip when nothing is skipped", () => {
    expect(playedParts(parseClipDefinition(heroes))).toEqual([
      { from: 100, to: 133.5 },
    ]);
  });

  it("counts the Clip's length and times without its skips", () => {
    const clip = parseClipDefinition(longer);

    expect(playedLength(clip)).toBe(44.5);
    expect(playedTime(clip, 105)).toBe(5);
    expect(playedTime(clip, 120)).toBe(14.5);
  });

  it("refuses a Clip too short once its skips are left out", () => {
    expect(() =>
      parseClipDefinition({ ...heroes, skips: [{ from: "1:50", to: "1:55" }] }),
    ).toThrow(/shorter than 30 seconds/);
  });

  it("refuses a skip outside the Clip or overlapping another", () => {
    expect(() =>
      parseClipDefinition({ ...longer, skips: [{ from: "2:25", to: "2:40" }] }),
    ).toThrow(/outside the Clip/);
    expect(() =>
      parseClipDefinition({
        ...longer,
        skips: [
          { from: "1:50", to: "1:55" },
          { from: "1:54", to: "1:58" },
        ],
      }),
    ).toThrow(/overlap/);
  });

  it("refuses a caption inside a skipped stretch", () => {
    expect(() =>
      parseClipDefinition({
        ...longer,
        captions: [
          { at: "1:40", text: "kept" },
          { at: "1:52", text: "skipped" },
        ],
      }),
    ).toThrow(/"skipped" is in a skipped stretch/);
  });

  it("plays straight on where one skip ends as the next begins", () => {
    const clip = parseClipDefinition({
      ...heroes,
      end: "2:20",
      skips: [
        { from: "1:50", to: "1:52" },
        { from: "1:52", to: "1:54" },
      ],
    });

    expect(playedParts(clip)).toEqual([
      { from: 100, to: 110 },
      { from: 114, to: 140 },
    ]);
  });

  it("refuses a caption that would show for no time", () => {
    expect(() =>
      parseClipDefinition({
        ...heroes,
        captions: [
          { at: "1:41", text: "one two three four five six" },
          { at: "1:41.004", text: "seven" },
        ],
      }),
    ).toThrow(/"one two three four five six" shows for no time/);
  });

  it("reads the Recording's real frame rate when YouTube repeated frames", () => {
    expect(
      parseClipDefinition({ ...heroes, sourceFrameRate: 25 }).sourceFrameRate,
    ).toBe(25);
    expect(() =>
      parseClipDefinition({ ...heroes, sourceFrameRate: 24 }),
    ).toThrow();
  });
});

describe("checkWithinRecording", () => {
  it("accepts a Clip that ends by the end of the Recording", () => {
    const clip = parseClipDefinition(heroes);

    expect(() => checkWithinRecording(clip, 133.5)).not.toThrow();
    expect(() => checkWithinRecording(clip, 2400)).not.toThrow();
  });

  it("refuses a Clip that ends after the Recording does, which would lose its closing card", () => {
    expect(() =>
      checkWithinRecording(parseClipDefinition(heroes), 120),
    ).toThrow(/ends at 2:13.5, after the Recording ends at 2:00/);
  });
});

describe("wholeMessageUrl", () => {
  it("is the page of the Sermon or Presentation the Clip is cut from", () => {
    expect(
      wholeMessageUrl({ kind: "sermon", slug: "heroes-solid-rock-2021" }),
    ).toBe("https://pastoralpointers.com/sermons/heroes-solid-rock-2021");
    expect(
      wholeMessageUrl({ kind: "presentation", slug: "connecting-links" }),
    ).toBe("https://pastoralpointers.com/presentations/connecting-links");
  });

  it("is the Watch page for an Interview, which has no page of its own", () => {
    expect(
      wholeMessageUrl({
        kind: "interview",
        slug: "called-2022-team-interview",
      }),
    ).toBe("https://pastoralpointers.com/watch");
  });
});

describe("closingQuote", () => {
  it("asks for a closing quote when none is chosen yet", () => {
    expect(() => parseClipDefinition({ ...heroes, closingQuote: "" })).toThrow(
      /Choose the closing quote/,
    );
  });
});

describe("follow framing", () => {
  it("refuses follow points out of order", () => {
    expect(() =>
      parseClipDefinition({
        ...heroes,
        framing: {
          kind: "follow",
          points: [
            { at: "1:55", centre: 0.4 },
            { at: "1:45", centre: 0.6 },
          ],
        },
      }),
    ).toThrow(/in order/);
  });
});
