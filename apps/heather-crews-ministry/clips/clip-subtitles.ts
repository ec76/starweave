/**
 * Everything written over a Clip's video, as one ASS subtitle file that
 * ffmpeg burns in: the captions, the optional hook at the top, and the closing
 * card shown over the plain navy frames added after the Clip. Times are
 * seconds into the played Clip, its skips left out; the frame is 1080 by
 * 1920.
 */
import {
  lightRed as siteLightRed,
  mist as siteMist,
  navy as siteNavy,
} from "../components/site-theme.ts";
import { preacherName, siteOrigin } from "../site.ts";
import {
  type ClipDefinition,
  playedLength,
  playedTime,
} from "./clip-definition.ts";

/** How long the hook stays at the top of the Clip. */
export const hookSeconds = 4;

/** How long the closing card is shown after the Clip. */
export const cardSeconds = 4;

/** The font the captions and card are set in, as the site's own. */
export const fontName = "Outfit";

/** ASS colours are &HAABBGGRR. */
function assColour(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => hex.slice(i, i + 2).toUpperCase());
  return `&H00${b}${g}${r}`;
}

const white = assColour("#FFFFFF");
const navy = assColour(siteNavy);
const mist = assColour(siteMist);
const lightRed = assColour(siteLightRed);

function assTime(seconds: number): string {
  const centiseconds = Math.round(seconds * 100);
  const hours = Math.floor(centiseconds / 360000);
  const minutes = Math.floor((centiseconds % 360000) / 6000);
  const secs = Math.floor((centiseconds % 6000) / 100);
  const cs = centiseconds % 100;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${hours}:${two(minutes)}:${two(secs)}.${two(cs)}`;
}

/** Text with braces, which ASS reads as styling, made plain. */
function plain(text: string): string {
  return text.replace(/\{/g, "(").replace(/\}/g, ")").replace(/\s+/g, " ");
}

function dialogue(start: number, end: number, style: string, text: string) {
  return `Dialogue: 0,${assTime(start)},${assTime(end)},${style},,0,0,0,,${text}`;
}

const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,${fontName},76,${white},${white},&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,6,2,2,90,90,520,1
Style: Hook,${fontName},68,${white},${white},${navy},${navy},-1,0,0,0,100,100,0,0,3,18,0,8,90,90,240,1
Style: CardQuote,${fontName},84,${white},${white},${navy},${navy},-1,0,0,0,100,100,0,0,1,0,0,2,110,110,0,1
Style: CardName,${fontName},50,${mist},${mist},${navy},${navy},0,0,0,0,100,100,0,0,1,0,0,8,90,90,0,1
Style: CardMore,${fontName},50,${mist},${mist},${navy},${navy},0,0,0,0,100,100,0,0,1,0,0,5,90,90,0,1
Style: CardSite,${fontName},58,${lightRed},${lightRed},${navy},${navy},-1,0,0,0,100,100,0,0,1,0,0,5,90,90,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

/** The ASS subtitle file for a Clip and its closing card. */
export function clipSubtitles(clip: ClipDefinition): string {
  const duration = playedLength(clip);
  const lines: string[] = [];

  clip.captions.forEach((caption, index) => {
    const next = clip.captions[index + 1];
    lines.push(
      dialogue(
        playedTime(clip, caption.at),
        playedTime(clip, next?.at ?? clip.end),
        "Caption",
        plain(caption.text),
      ),
    );
  });

  if (clip.hook) {
    lines.push(
      dialogue(0, Math.min(hookSeconds, duration), "Hook", plain(clip.hook)),
    );
  }

  const cardEnd = duration + cardSeconds;
  // the quote grows upwards from its baseline, so a long one that wraps
  // never runs into the name below it
  const card: Array<[style: string, position: string, text: string]> = [
    ["CardQuote", "540,880", `\u201c${plain(clip.closingQuote)}\u201d`],
    ["CardName", "540,920", `\u2014 ${preacherName}`],
    ["CardMore", "540,1150", "Hear the whole message"],
    ["CardSite", "540,1230", new URL(siteOrigin).host],
  ];
  for (const [style, position, text] of card) {
    lines.push(
      dialogue(duration, cardEnd, style, `{\\pos(${position})}${text}`),
    );
  }

  return `${header}${lines.join("\n")}\n`;
}
