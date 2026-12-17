/**
 * A Clip's definition: the local JSON file (under `.clips/definitions/`, never
 * committed) that says which stretch of which Recording to cut, how to frame
 * it, the caption text as corrected by hand, and whether Heather approved it.
 * Times are written as the YouTube player shows them ("1:40", "1:02:03.5")
 * and read into seconds of the Recording.
 */
import { z } from "zod";

/** What a Clip can be cut from. */
export const clipSourceKinds = ["sermon", "presentation", "interview"] as const;
export type ClipSourceKind = (typeof clipSourceKinds)[number];

/** A Clip runs 30 to 60 seconds; up to 90 is allowed, with a warning, so one
 * strong moment is not refused over a few seconds. */
export const shortestClipSeconds = 30;
export const aimedClipSeconds = 60;
export const longestClipSeconds = 90;

/** The most characters one caption shows, so it stays within two lines. */
export const longestCaptionCharacters = 42;

const timestampPattern = /^(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)$/;

/** Seconds into the Recording of a time such as "1:40" or "1:02:03.5". */
export function parseTimestamp(text: string): number {
  const match = timestampPattern.exec(text.trim());
  if (!match) throw new Error(`"${text}" is not a time such as 1:40`);
  const [, hours = "0", minutes, seconds] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/** "1:40.2" for 100.2 seconds; the inverse of parseTimestamp. */
export function formatTimestamp(totalSeconds: number): string {
  const tenths = Math.round(totalSeconds * 10);
  const hours = Math.floor(tenths / 36000);
  const minutes = Math.floor((tenths % 36000) / 600);
  const seconds = (tenths % 600) / 10;
  const secondsText = seconds
    .toFixed(seconds % 1 === 0 ? 0 : 1)
    .padStart(seconds % 1 === 0 ? 2 : 4, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${secondsText}`
    : `${minutes}:${secondsText}`;
}

/** A Clip's name: its source's slug and where it starts, such as
 * "heroes-solid-rock-2021-1m40s". It names the definition and the render. */
export function clipName(sourceSlug: string, start: number): string {
  const whole = Math.floor(start);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = String(whole % 60).padStart(2, "0");
  const time =
    hours > 0
      ? `${hours}h${String(minutes).padStart(2, "0")}m${seconds}s`
      : `${minutes}m${seconds}s`;
  return `${sourceSlug}-${time}`;
}

const timestamp = z.string().transform((text, context) => {
  try {
    return parseTimestamp(text);
  } catch (error) {
    context.addIssue({ code: "custom", message: (error as Error).message });
    return z.NEVER;
  }
});

const clipSchema = z
  .object({
    source: z.object({
      kind: z.enum(clipSourceKinds),
      slug: z.string().min(1),
    }),
    videoId: z.string().min(1),
    start: timestamp,
    end: timestamp,
    framing: z.discriminatedUnion("kind", [
      // centre: where the vertical crop sits across the wide frame, 0 to 1
      z.object({ kind: z.literal("crop"), centre: z.number().min(0).max(1) }),
      // the whole wide frame over a blurred copy of itself
      z.object({ kind: z.literal("blur") }),
    ]),
    // stretches inside the Clip left out of it, joined with a jump cut
    skips: z.array(z.object({ from: timestamp, to: timestamp })).default([]),
    // set when the Recording was 25 frames a second and YouTube stored it at
    // 30 by repeating every fifth frame; the render drops the repeats
    sourceFrameRate: z.literal(25).optional(),
    hook: z.string().min(1).optional(),
    captions: z
      .array(z.object({ at: timestamp, text: z.string().min(1) }))
      .min(1),
    approval: z.enum(["pending", "approved", "declined"]),
  })
  .superRefine((clip, context) => {
    if (clip.end <= clip.start) {
      context.addIssue({
        code: "custom",
        message: "The Clip ends before it starts",
      });
      return;
    }
    const skips = sortedSkips(clip.skips);
    for (const [index, skip] of skips.entries()) {
      if (skip.to <= skip.from) {
        context.addIssue({
          code: "custom",
          message: "A skip ends before it starts",
        });
      }
      if (skip.from <= clip.start || skip.to >= clip.end) {
        context.addIssue({
          code: "custom",
          message: "A skip is outside the Clip",
        });
      }
      const previous = skips[index - 1];
      if (previous && skip.from < previous.to) {
        context.addIssue({ code: "custom", message: "Two skips overlap" });
      }
    }
    const length = playedLength({ ...clip, skips });
    if (length < shortestClipSeconds) {
      context.addIssue({
        code: "custom",
        message: `The Clip is shorter than ${shortestClipSeconds} seconds`,
      });
    }
    if (length > longestClipSeconds) {
      context.addIssue({
        code: "custom",
        message: `The Clip is longer than ${longestClipSeconds} seconds`,
      });
    }
    for (const caption of clip.captions) {
      if (caption.text.length > longestCaptionCharacters) {
        context.addIssue({
          code: "custom",
          message: `The caption "${caption.text}" is too long for two lines; split it`,
        });
      }
      if (caption.at < clip.start || caption.at >= clip.end) {
        context.addIssue({
          code: "custom",
          message: `The caption "${caption.text}" is outside the Clip`,
        });
      }
      if (
        skips.some((skip) => caption.at >= skip.from && caption.at < skip.to)
      ) {
        context.addIssue({
          code: "custom",
          message: `The caption "${caption.text}" is in a skipped stretch`,
        });
      }
    }
  });

export type ClipDefinition = z.infer<typeof clipSchema>;

/** A stretch of the Recording, in seconds. */
export type Stretch = { from: number; to: number };

type PlayedStretch = Pick<ClipDefinition, "start" | "end" | "skips">;

function sortedSkips(skips: Stretch[]): Stretch[] {
  return [...skips].sort((a, b) => a.from - b.from);
}

/** The stretches of the Recording the Clip plays, in order. */
export function playedParts(clip: PlayedStretch): Stretch[] {
  const parts: Stretch[] = [];
  let from = clip.start;
  for (const skip of sortedSkips(clip.skips)) {
    parts.push({ from, to: skip.from });
    from = skip.to;
  }
  parts.push({ from, to: clip.end });
  return parts;
}

/** How long the Clip plays, without its skips, in seconds. */
export function playedLength(clip: PlayedStretch): number {
  return playedParts(clip).reduce((sum, part) => sum + part.to - part.from, 0);
}

/** How far into the played Clip a moment of the Recording comes. */
export function playedTime(clip: PlayedStretch, at: number): number {
  return playedParts(clip).reduce(
    (sum, part) => sum + Math.max(0, Math.min(at, part.to) - part.from),
    0,
  );
}
export type Caption = ClipDefinition["captions"][number];

/** A Clip definition read from its JSON, with times in seconds; throws a
 * message naming every problem when the JSON is not a valid Clip. */
export function parseClipDefinition(data: unknown): ClipDefinition {
  const result = clipSchema.safeParse(data);
  if (!result.success) {
    throw new Error(
      result.error.issues.map((issue) => issue.message).join("; "),
    );
  }
  return {
    ...result.data,
    skips: sortedSkips(result.data.skips),
    captions: [...result.data.captions].sort((a, b) => a.at - b.at),
  };
}

/** Things worth fixing in a valid Clip that do not stop it rendering. */
export function clipWarnings(clip: ClipDefinition): string[] {
  const seconds = Math.round(playedLength(clip));
  return seconds > aimedClipSeconds
    ? [
        `The Clip runs ${seconds} seconds; aim for ${shortestClipSeconds} to ${aimedClipSeconds}`,
      ]
    : [];
}
