import { describe, expect, it } from "vitest";
import { parseClipDefinition } from "./clip-definition";
import { clipSubtitles } from "./clip-subtitles";

const clip = parseClipDefinition({
  source: { kind: "sermon", slug: "heroes-solid-rock-2021" },
  videoId: "Ep6UMExc-fI",
  start: "1:40",
  end: "2:10",
  framing: { kind: "crop", centre: 0.5 },
  hook: "Confession: I don't like Samson.",
  captions: [
    { at: "1:40", text: "I'm going to start with a confession" },
    { at: "1:46.25", text: "I don't like Samson" },
  ],
  closingQuote: "The victory belongs to God.",
  approval: "pending",
});

/** The Dialogue events of an ASS file, as start, end, style and text. */
function events(subtitles: string) {
  return subtitles
    .split("\n")
    .filter((line) => line.startsWith("Dialogue:"))
    .map((line) => {
      const fields = line.slice("Dialogue:".length).split(",");
      const [, start = "", end = "", style = ""] = fields;
      return {
        start: start.trim(),
        end: end.trim(),
        style: style.trim(),
        // styling overrides such as {\pos(…)} are left out: only the words
        text: fields
          .slice(9)
          .join(",")
          .replace(/\{[^}]*\}/g, ""),
      };
    });
}

describe("clipSubtitles", () => {
  it("shows each caption from its time until the next, counted from the Clip's start", () => {
    const captions = events(clipSubtitles(clip)).filter(
      (event) => event.style === "Caption",
    );

    expect(captions).toEqual([
      {
        start: "0:00:00.00",
        end: "0:00:06.25",
        style: "Caption",
        text: "I'm going to start with a confession",
      },
      {
        start: "0:00:06.25",
        end: "0:00:30.00",
        style: "Caption",
        text: "I don't like Samson",
      },
    ]);
  });

  it("shows the hook for the first four seconds", () => {
    const hooks = events(clipSubtitles(clip)).filter(
      (event) => event.style === "Hook",
    );

    expect(hooks).toEqual([
      {
        start: "0:00:00.00",
        end: "0:00:04.00",
        style: "Hook",
        text: "Confession: I don't like Samson.",
      },
    ]);
  });

  it("shows no hook when the Clip has none", () => {
    const withoutHook = { ...clip, hook: undefined };

    expect(
      events(clipSubtitles(withoutHook)).some(
        (event) => event.style === "Hook",
      ),
    ).toBe(false);
  });

  it("closes on her words, who said them and where to hear more, for four seconds", () => {
    const cardEvents = events(clipSubtitles(clip)).filter((event) =>
      event.style.startsWith("Card"),
    );

    expect(cardEvents.map((event) => [event.start, event.end])).toEqual([
      ["0:00:30.00", "0:00:34.00"],
      ["0:00:30.00", "0:00:34.00"],
      ["0:00:30.00", "0:00:34.00"],
      ["0:00:30.00", "0:00:34.00"],
    ]);
    expect(cardEvents.map((event) => event.text)).toEqual([
      "“The victory belongs to God.”",
      "— Dr. Heather Ripley Crews",
      "Hear the whole message",
      "pastoralpointers.com",
    ]);
  });

  it("keeps braces in caption text from being read as styling", () => {
    const braces = {
      ...clip,
      captions: [{ at: 100, text: "the {Lord} is good" }],
    };

    const [caption] = events(clipSubtitles(braces)).filter(
      (event) => event.style === "Caption",
    );

    expect(caption?.text).toBe("the (Lord) is good");
  });

  it("leaves a skipped stretch out of the captions' and card's times", () => {
    const skipping = parseClipDefinition({
      source: { kind: "sermon", slug: "heroes-solid-rock-2021" },
      videoId: "Ep6UMExc-fI",
      start: "1:40",
      end: "2:20",
      skips: [{ from: "1:50", to: "1:55" }],
      framing: { kind: "crop", centre: 0.5 },
      captions: [
        { at: "1:40", text: "before the skip" },
        { at: "1:55", text: "after the skip" },
      ],
      closingQuote: "The victory belongs to God.",
      approval: "pending",
    });

    const timed = events(clipSubtitles(skipping)).map((event) => [
      event.style,
      event.start,
      event.end,
    ]);

    expect(timed).toContainEqual(["Caption", "0:00:00.00", "0:00:10.00"]);
    expect(timed).toContainEqual(["Caption", "0:00:10.00", "0:00:35.00"]);
    expect(timed).toContainEqual(["CardQuote", "0:00:35.00", "0:00:39.00"]);
  });
});
