/**
 * A Clip's definition: the local JSON file (under `.clips/definitions/`, never
 * committed) that says which stretch of which Recording to cut, how to frame
 * it, the caption text as corrected by hand, and whether Heather approved it.
 * Times are written as the YouTube player shows them ("1:40", "1:02:03.5")
 * and read into seconds of the Recording.
 */
import { z } from "zod";
import { siteOrigin } from "../site.ts";

/** What a Clip can be cut from. */
export const clipSourceKinds = ["sermon", "presentation", "interview"] as const;
export type ClipSourceKind = (typeof clipSourceKinds)[number];

/** Where the whole message a Clip is cut from can be heard on the site:
 * its Sermon's or Presentation's page, or Watch for an Interview. */
export function wholeMessageUrl(source: {
  kind: ClipSourceKind;
  slug: string;
}): string {
  const path =
    source.kind === "sermon"
      ? `/sermons/${source.slug}`
      : source.kind === "presentation"
        ? `/presentations/${source.slug}`
        : "/watch";
  return `${siteOrigin}${path}`;
}

/** A Clip runs 30 to 60 seconds; up to 90 is allowed, with a warning, so one
 * strong moment is not refused over a few seconds. */
export const shortestClipSeconds = 30;
export const aimedClipSeconds = 60;
export const longestClipSeconds = 90;

/** The most characters one caption shows, so it stays within two lines. */
export const longestCaptionCharacters = 42;

/** The most characters of the closing quote, so it fits on the card. */
export const longestClosingQuoteCharacters = 70;

const timestampPattern = /^(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)$/;

/** Seconds into the Recording of a time such as "1:40" or "1:02:03.5". */
export function parseTimestamp(text: string): number {
  const match = timestampPattern.exec(text.trim());
  if (!match) throw new Error(`"${text}" is not a time such as 1:40`);
  const [, hours = "0", minutes, seconds] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/** "1:40.2" for 100.2 seconds, to the millisecond; the inverse of
 * parseTimestamp. */
export function formatTimestamp(totalSeconds: number): string {
  const milliseconds = Math.round(totalSeconds * 1000);
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const seconds = Math.floor((milliseconds % 60_000) / 1000);
  const fraction = String(milliseconds % 1000)
    .padStart(3, "0")
    .replace(/0+$/, "");
  const secondsText =
    String(seconds).padStart(2, "0") + (fraction ? `.${fraction}` : "");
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

const plainNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A slug or Clip name made only of lowercase words joined by hyphens, so
 * it names a file inside its folder and can never reach outside it. */
export function plainName(text: string): string {
  if (!plainNamePattern.test(text)) {
    throw new Error(
      `"${text}" is not a plain name such as heroes-solid-rock-2021-1m40s`,
    );
  }
  return text;
}

const youtubeVideoIdPattern = /^[A-Za-z0-9_-]{11}$/;

/** A YouTube video id: exactly its 11 characters, since it names the
 * Recording's downloaded files and must never reach outside their folder. */
export function youtubeVideoId(text: string): string {
  if (!youtubeVideoIdPattern.test(text)) {
    throw new Error(`"${text}" is not a YouTube video id`);
  }
  return text;
}

const timestamp = z.string().transform((text, context) => {
  try {
    return parseTimestamp(text);
  } catch (error) {
    context.addIssue({ code: "custom", message: (error as Error).message });
    return z.NEVER;
  }
});

/** A draft leaves out the checks its hand edits are for: its length, which
 * skips shorten, and captions that start together, which get split or
 * moved apart. */
const clipSchema = (draft: boolean) =>
  z
    .object({
      source: z.object({
        kind: z.enum(clipSourceKinds),
        slug: z
          .string()
          .regex(plainNamePattern, "The slug is not a plain name"),
      }),
      // names the downloaded files, so only YouTube's own 11 characters
      videoId: z
        .string()
        .regex(youtubeVideoIdPattern, "That is not a YouTube video id"),
      start: timestamp,
      end: timestamp,
      framing: z.discriminatedUnion("kind", [
        // centre: where the vertical crop sits across the wide frame, 0 to 1
        z.object({ kind: z.literal("crop"), centre: z.number().min(0).max(1) }),
        // the whole wide frame over a blurred copy of itself
        z.object({ kind: z.literal("blur") }),
        // a crop that glides to each point's centre by its time, easing in and
        // out like a camera pan, and holds between them
        z.object({
          kind: z.literal("follow"),
          points: z
            .array(
              z.object({ at: timestamp, centre: z.number().min(0).max(1) }),
            )
            .min(2),
        }),
      ]),
      // stretches inside the Clip left out of it, joined with a jump cut
      skips: z.array(z.object({ from: timestamp, to: timestamp })).default([]),
      // set when the Recording was 25 frames a second and YouTube stored it at
      // 30 by repeating every fifth frame; the render drops the repeats
      sourceFrameRate: z.literal(25).optional(),
      hook: z.string().min(1).optional(),
      // her own words from the Clip, shown on the closing card
      closingQuote: z
        .string()
        .min(1, "Choose the closing quote: a line she says in this Clip"),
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
      if (clip.framing.kind === "follow") {
        const times = clip.framing.points.map((point) => point.at);
        if (times.some((at, index) => index > 0 && at <= times[index - 1]!)) {
          context.addIssue({
            code: "custom",
            message: "The follow points must be in order of time",
          });
        }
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
      // in whole milliseconds, so 32.001 - 2.001 counts as the 30 it is
      const length = Math.round(playedLength({ ...clip, skips }) * 1000) / 1000;
      if (length < shortestClipSeconds) {
        context.addIssue({
          code: "custom",
          message: `The Clip is shorter than ${shortestClipSeconds} seconds`,
        });
      }
      if (!draft && length > longestClipSeconds) {
        context.addIssue({
          code: "custom",
          message: `The Clip is longer than ${longestClipSeconds} seconds`,
        });
      }
      if (clip.closingQuote.length > longestClosingQuoteCharacters) {
        context.addIssue({
          code: "custom",
          message: `The closing quote is too long for the card (${longestClosingQuoteCharacters} characters at most)`,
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
      // each caption shows until the next starts, at the subtitle file's
      // hundredths of a second, so two that start together lose the first
      if (draft) return;
      const played = { ...clip, skips };
      const captions = [...clip.captions].sort((a, b) => a.at - b.at);
      for (const [index, caption] of captions.entries()) {
        const until = captions[index + 1]?.at ?? clip.end;
        const hundredths = (at: number) =>
          Math.round(playedTime(played, at) * 100);
        if (hundredths(caption.at) >= hundredths(until)) {
          context.addIssue({
            code: "custom",
            message: `The caption "${caption.text}" shows for no time; move the next one later or join them`,
          });
        }
      }
    });

export type ClipDefinition = z.infer<ReturnType<typeof clipSchema>>;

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
    // a skip that starts where the last one ended leaves nothing between
    if (skip.from > from) parts.push({ from, to: skip.from });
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
export function parseClipDefinition(
  data: unknown,
  { draft = false }: { draft?: boolean } = {},
): ClipDefinition {
  const result = clipSchema(draft).safeParse(data);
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

/** Refuses a Clip that ends after its Recording does: the render would run
 * out of footage early and the closing card, timed from the Clip's end,
 * would never show. */
export function checkWithinRecording(
  clip: ClipDefinition,
  recordingSeconds: number,
): void {
  if (Math.round(clip.end * 1000) > Math.round(recordingSeconds * 1000)) {
    throw new Error(
      `The Clip ends at ${formatTimestamp(clip.end)}, after the Recording ends at ${formatTimestamp(recordingSeconds)}`,
    );
  }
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

/** A follow point in seconds into the played Clip. */
export type CropPoint = { at: number; centre: number };

/** Where the crop is centred over the Clip: fixed, or following her. */
export function cropPoints(clip: ClipDefinition): CropPoint[] {
  const { framing } = clip;
  if (framing.kind === "crop") return [{ at: 0, centre: framing.centre }];
  if (framing.kind === "blur") return [{ at: 0, centre: 0.5 }];
  return framing.points.map((point) => ({
    at: playedTime(clip, point.at),
    centre: point.centre,
  }));
}
