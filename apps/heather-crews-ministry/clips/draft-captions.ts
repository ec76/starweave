/**
 * A first draft of a Clip's captions from YouTube's automatic captions (the
 * json3 file yt-dlp downloads). The text is often wrong on names and
 * Scripture, so the draft is always corrected by hand before rendering.
 */
import {
  formatTimestamp,
  longestCaptionCharacters,
} from "./clip-definition.ts";

/** The most words one caption line shows. */
export const wordsPerLine = 6;

/** A silence at least this long starts a new caption line. */
const pauseSeconds = 0.7;

type YoutubeCaptions = {
  events?: Array<{
    tStartMs?: number;
    segs?: Array<{ utf8?: string; tOffsetMs?: number }>;
  }>;
};

/** A spoken word: when it starts, in whole milliseconds as YouTube gives
 * it and in seconds, and its text. */
type Word = { milliseconds: number; at: number; text: string };

function timedWords(captions: YoutubeCaptions): Word[] {
  return (captions.events ?? []).flatMap((event) =>
    (event.segs ?? []).flatMap((segment) => {
      const text = (segment.utf8 ?? "").trim();
      if (!text || /^\[.*\]$/.test(text)) return [];
      const milliseconds = (event.tStartMs ?? 0) + (segment.tOffsetMs ?? 0);
      return text
        .split(/\s+/)
        .map((word) => ({ milliseconds, at: milliseconds / 1000, text: word }));
    }),
  );
}

function lineLength(words: Word[]): number {
  return words.map((word) => word.text).join(" ").length;
}

/** Caption lines for the words spoken from `start` up to `end` seconds. */
export function draftCaptions(
  captions: unknown,
  start: number,
  end: number,
): Array<{ at: string; text: string }> {
  // compared in whole milliseconds: 1:01.096 reads as 61.096000000000004
  const [from, to] = [start, end].map((time) => Math.round(time * 1000));
  const words = timedWords(captions as YoutubeCaptions).filter(
    (word) => word.milliseconds >= from! && word.milliseconds < to!,
  );
  const lines: Word[][] = [];
  let previous: Word | undefined;
  for (const word of words) {
    const current = lines.at(-1);
    if (
      !current ||
      current.length >= wordsPerLine ||
      lineLength([...current, word]) > longestCaptionCharacters ||
      (previous && word.at - previous.at >= pauseSeconds)
    ) {
      lines.push([word]);
    } else {
      current.push(word);
    }
    previous = word;
  }
  return lines.map(([first, ...others]) => ({
    at: formatTimestamp(first?.at ?? start),
    text: [first, ...others].map((word) => word?.text).join(" "),
  }));
}
