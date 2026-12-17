import { describe, expect, it } from "vitest";
import { parseTimestamp } from "./clip-definition";
import { draftCaptions } from "./draft-captions";

/** YouTube's json3 caption format: events of timed word segments. */
function youtubeCaptions(words: Array<[number, string]>) {
  return {
    events: [
      { tStartMs: 0, dDurationMs: 999999 },
      ...words.map(([ms, word]) => ({
        tStartMs: ms,
        segs: [{ utf8: word }],
      })),
    ],
  };
}

describe("draftCaptions", () => {
  it("groups the words in the Clip into lines of at most six words", () => {
    const words: Array<[number, string]> = [
      "I'm going to start with a confession you ready".split(" "),
    ]
      .flat()
      .map((word, index) => [100_000 + index * 300, ` ${word}`]);

    expect(draftCaptions(youtubeCaptions(words), 100, 110)).toEqual([
      { at: "1:40", text: "I'm going to start with a" },
      { at: "1:41.8", text: "confession you ready" },
    ]);
  });

  it("starts a new line after a pause", () => {
    const words: Array<[number, string]> = [
      [100_000, "Amen"],
      [100_400, " amen"],
      [102_000, " he"],
      [102_300, " can"],
      [102_600, " use"],
      [102_900, " you"],
    ];

    expect(draftCaptions(youtubeCaptions(words), 100, 110)).toEqual([
      { at: "1:40", text: "Amen amen" },
      { at: "1:42", text: "he can use you" },
    ]);
  });

  it("keeps a word's time to the millisecond, so one just before the end stays inside the Clip", () => {
    const words: Array<[number, string]> = [
      [100_000, "Amen"],
      [139_987, " amen"],
    ];

    expect(draftCaptions(youtubeCaptions(words), 100, 140)).toEqual([
      { at: "1:40", text: "Amen" },
      { at: "2:19.987", text: "amen" },
    ]);
  });

  it("keeps a word at the very start and leaves out one at the very end, past a minute", () => {
    const words: Array<[number, string]> = [
      [61_096, "first"],
      [80_000, " middle"],
      [91_096, " after"],
    ];

    // 1:01.096 reads as 61.096000000000004 seconds
    expect(
      draftCaptions(
        youtubeCaptions(words),
        parseTimestamp("1:01.096"),
        parseTimestamp("1:31.096"),
      ),
    ).toEqual([
      { at: "1:01.096", text: "first" },
      { at: "1:20", text: "middle" },
    ]);
  });

  it("leaves out words before and after the Clip, and music cues", () => {
    const words: Array<[number, string]> = [
      [99_000, "before"],
      [100_000, " inside"],
      [100_300, " [Music]"],
      [100_600, " too"],
      [110_000, " after"],
    ];

    expect(draftCaptions(youtubeCaptions(words), 100, 110)).toEqual([
      { at: "1:40", text: "inside too" },
    ]);
  });

  it("starts a new line before one grows too long for two lines", () => {
    const words: Array<[number, string]> = [
      "unquestionably extraordinary encouragements throughout Deuteronomy".split(
        " ",
      ),
    ]
      .flat()
      .map((word, index) => [100_000 + index * 300, ` ${word}`]);

    expect(draftCaptions(youtubeCaptions(words), 100, 110)).toEqual([
      { at: "1:40", text: "unquestionably extraordinary" },
      { at: "1:40.6", text: "encouragements throughout Deuteronomy" },
    ]);
  });
});
