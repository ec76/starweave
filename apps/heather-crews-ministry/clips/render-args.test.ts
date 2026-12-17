import { describe, expect, it } from "vitest";
import { parseClipDefinition } from "./clip-definition";
import { renderArgs } from "./render-args";

const clipData = {
  source: { kind: "sermon", slug: "heroes-solid-rock-2021" },
  videoId: "Ep6UMExc-fI",
  start: "1:40",
  end: "2:10",
  framing: { kind: "crop", centre: 0.3 },
  captions: [{ at: "1:40", text: "I'm going to start with a confession" }],
  closingQuote: "The victory belongs to God.",
  approval: "pending",
};

const clip = parseClipDefinition(clipData);

const files = {
  source: "sources/Ep6UMExc-fI.mp4",
  subtitles: "renders/heroes.ass",
  fonts: "fonts",
  output: "renders/heroes.mp4",
};

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

describe("renderArgs", () => {
  it("reads only the Clip's stretch of the Recording", () => {
    const args = renderArgs(clip, files);

    expect(option(args, "-ss")).toBe("100");
    expect(option(args, "-t")).toBe("30");
    expect(args.indexOf("-ss")).toBeLessThan(args.indexOf("-i"));
    expect(option(args, "-i")).toBe(files.source);
    expect(args.at(-1)).toBe(files.output);
  });

  it("crops a vertical window centred where the definition says", () => {
    const graph = option(renderArgs(clip, files), "-filter_complex");

    expect(graph).toContain("scale=-2:1920");
    expect(graph).toContain(
      "crop=1080:1920:x='max(0,min(iw-1080,iw*(0.3)-540))'",
    );
  });

  describe("a crop that follows her", () => {
    const following = parseClipDefinition({
      ...clipData,
      framing: {
        kind: "follow",
        points: [
          { at: "1:45", centre: 0.4 },
          { at: "1:55", centre: 0.6 },
        ],
      },
    });

    /** The crop's centre at played time t, by evaluating the expression
     * ffmpeg is given (if, lt, cos and PI as ffmpeg defines them). */
    function centreAt(t: number): number {
      const graph = option(renderArgs(following, files), "-filter_complex");
      const expression = /iw\*\((.*)\)-540\)\)'/.exec(graph ?? "")?.[1];
      if (!expression) throw new Error("No crop expression in the graph");
      const evaluate = new Function(
        "t",
        "iff",
        "lt",
        "cos",
        "PI",
        `return ${expression.replace(/\bif\(/g, "iff(")};`,
      );
      return evaluate(
        t,
        (condition: number, then: number, otherwise: number) =>
          condition ? then : otherwise,
        (a: number, b: number) => (a < b ? 1 : 0),
        Math.cos,
        Math.PI,
      ) as number;
    }

    it("holds the first centre until the first point", () => {
      expect(centreAt(0)).toBe(0.4);
      expect(centreAt(5)).toBeCloseTo(0.4);
    });

    it("glides between points, easing in and out", () => {
      expect(centreAt(7)).toBeCloseTo(0.4191, 3);
      expect(centreAt(10)).toBeCloseTo(0.5);
    });

    it("holds the last centre after the last point", () => {
      expect(centreAt(15)).toBe(0.6);
      expect(centreAt(30)).toBe(0.6);
    });
  });

  it("keeps a stretch shorter than its join fades from fading before it starts", () => {
    const graph = option(
      renderArgs(
        parseClipDefinition({
          ...clipData,
          end: "2:20",
          skips: [
            { from: "1:50", to: "1:52" },
            { from: "1:52.02", to: "1:54" },
          ],
        }),
        files,
      ),
      "-filter_complex",
    );

    expect(graph).toContain(
      "atrim=start=12:end=12.02,asetpts=PTS-STARTPTS," +
        "afade=t=in:d=0.01,afade=t=out:st=0.01:d=0.01",
    );
    expect(graph).not.toContain("st=-");
  });

  it("can instead show the whole frame over a blurred copy", () => {
    const graph = option(
      renderArgs({ ...clip, framing: { kind: "blur" } }, files),
      "-filter_complex",
    );

    expect(graph).toContain("boxblur");
    expect(graph).not.toContain("x='max");
  });

  it("evens out the volume to -14 LUFS and adds the card's seconds", () => {
    const graph = option(renderArgs(clip, files), "-filter_complex");

    expect(graph).toContain("loudnorm=I=-14");
    expect(graph).toContain(
      "tpad=stop_mode=add:stop_duration=4:color=0x0F1B33",
    );
    expect(graph).toContain("apad=pad_dur=4");
  });

  it("burns in the subtitles with the downloaded fonts", () => {
    const graph = option(renderArgs(clip, files), "-filter_complex");

    expect(graph).toContain(
      "subtitles=filename=renders/heroes.ass:fontsdir=fonts",
    );
  });

  it("joins the stretches either side of a skip, fading the sound at the join", () => {
    const skipping = parseClipDefinition({
      source: { kind: "sermon", slug: "heroes-solid-rock-2021" },
      videoId: "Ep6UMExc-fI",
      start: "1:40",
      end: "2:20",
      skips: [{ from: "1:50", to: "1:55" }],
      framing: { kind: "crop", centre: 0.5 },
      captions: [{ at: "1:40", text: "before the skip" }],
      closingQuote: "The victory belongs to God.",
      approval: "pending",
    });

    const args = renderArgs(skipping, files);
    const graph = option(args, "-filter_complex");

    expect(option(args, "-t")).toBe("40");
    expect(graph).toContain("trim=start=0:end=10,");
    expect(graph).toContain("trim=start=15:end=40,");
    expect(graph).toContain("afade=t=out:st=9.97:d=0.03");
    expect(graph).toContain("concat=n=2:v=1:a=1");
  });

  it("fades in from black and out to the closing card's navy", () => {
    const graph = option(renderArgs(clip, files), "-filter_complex");

    expect(graph).toContain("fade=t=in:d=0.4");
    expect(graph).toContain("fade=t=out:st=29.6:d=0.4:color=0x0F1B33");
    expect(graph).toContain("afade=t=in:d=0.15");
    expect(graph).toContain("afade=t=out:st=29.6:d=0.4");
  });

  it("drops the frames YouTube repeated when the Recording was 25 frames a second", () => {
    const repeated = renderArgs({ ...clip, sourceFrameRate: 25 }, files);

    expect(option(repeated, "-filter_complex")).toContain("decimate=cycle=6");
    expect(option(renderArgs(clip, files), "-filter_complex")).not.toContain(
      "decimate",
    );
  });

  it("moves the crop over time when it follows her", () => {
    const graph = option(
      renderArgs(
        {
          ...clip,
          framing: {
            kind: "follow",
            points: [
              { at: 105, centre: 0.4 },
              { at: 115, centre: 0.6 },
            ],
          },
        },
        files,
      ),
      "-filter_complex",
    );

    expect(graph).toContain("crop=1080:1920:x='max(0,min(iw-1080,iw*(");
    expect(graph).toContain("cos(PI*(t-5)/10)");
  });
});
