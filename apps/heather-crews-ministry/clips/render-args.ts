/**
 * The ffmpeg command that renders a Clip: its stretch of the Recording,
 * framed vertically at 1080 by 1920, its volume evened out, then the plain
 * navy seconds of the closing card, with the subtitle file burned in over
 * all of it. Paths are relative to the folder ffmpeg runs in, because
 * ffmpeg's filter syntax cannot take a Windows drive letter's colon unescaped.
 */
import { navy } from "../components/site-theme.ts";
import {
  type ClipDefinition,
  cropPoints,
  playedLength,
  playedParts,
} from "./clip-definition.ts";
import { cardSeconds } from "./clip-subtitles.ts";

/** Integrated loudness social platforms normalise to, in LUFS. */
export const targetLoudness = -14;

export type RenderFiles = {
  source: string;
  subtitles: string;
  fonts: string;
  output: string;
};

/** The crop's centre, 0 to 1 across the frame, as an ffmpeg expression of
 * the played time t, holding before the first point and after the last,
 * and easing in and out between them like a camera pan. */
function centreExpression(clip: ClipDefinition): string {
  const points = cropPoints(clip);
  let expression = String(points.at(-1)!.centre);
  for (let index = points.length - 1; index > 0; index--) {
    const from = points[index - 1]!;
    const to = points[index]!;
    const span = seconds(to.at - from.at);
    const glide =
      `${from.centre}+${seconds(to.centre - from.centre)}` +
      `*(1-cos(PI*(t-${seconds(from.at)})/${span}))/2`;
    expression = `if(lt(t,${seconds(to.at)}),${glide},${expression})`;
  }
  return points.length > 1
    ? `if(lt(t,${seconds(points[0]!.at)}),${points[0]!.centre},${expression})`
    : expression;
}

function framingFilter(clip: ClipDefinition): string {
  const { framing } = clip;
  if (framing.kind !== "blur") {
    return (
      "[joined]scale=-2:1920," +
      `crop=1080:1920:x='max(0,min(iw-1080,iw*(${centreExpression(clip)})-540))'` +
      "[framed]"
    );
  }
  return (
    "[joined]split[back][front];" +
    "[back]scale=1080:1920:force_original_aspect_ratio=increase," +
    "crop=1080:1920,boxblur=30:3[blurred];" +
    "[front]scale=1080:-2[wide];" +
    "[blurred][wide]overlay=(W-w)/2:(H-h)/2[framed]"
  );
}

/** How long the picture fades in from black and out to the card. */
const fadeSeconds = 0.4;

/** How long the sound eases in, short so the first word is kept whole. */
const soundInSeconds = 0.15;

/** How long the sound fades out and in at each join, in seconds. */
const joinFadeSeconds = 0.03;

/** Seconds as ffmpeg reads them, without floating-point noise. */
function seconds(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/** The Clip's played stretches, trimmed from the input (which starts at the
 * Clip's start) and joined into [joined] video and [spoken] sound. */
function joinFilter(clip: ClipDefinition): string {
  const parts = playedParts(clip);
  const n = parts.length;
  const videoInputs = parts.map((_, i) => `[v${i}in]`).join("");
  const audioInputs = parts.map((_, i) => `[a${i}in]`).join("");
  const trims = parts.flatMap((part, i) => {
    const from = seconds(part.from - clip.start);
    const to = seconds(part.to - clip.start);
    // a stretch shorter than both fades splits itself between them
    const length = part.to - part.from;
    const fade = Math.min(joinFadeSeconds, length / 2);
    return [
      `[v${i}in]trim=start=${from}:end=${to},setpts=PTS-STARTPTS[v${i}]`,
      `[a${i}in]atrim=start=${from}:end=${to},asetpts=PTS-STARTPTS,` +
        `afade=t=in:d=${seconds(fade)},` +
        `afade=t=out:st=${seconds(length - fade)}:d=${seconds(fade)}[a${i}]`,
    ];
  });
  const joined = parts.map((_, i) => `[v${i}][a${i}]`).join("");
  return [
    `[0:v]${clip.sourceFrameRate === 25 ? "decimate=cycle=6," : ""}split=${n}${videoInputs}`,
    `[0:a]asplit=${n}${audioInputs}`,
    ...trims,
    `${joined}concat=n=${n}:v=1:a=1[joined][spoken]`,
  ].join(";");
}

/** ffmpeg's arguments to render a Clip. */
export function renderArgs(clip: ClipDefinition, files: RenderFiles): string[] {
  const fadeOutAt = seconds(playedLength(clip) - fadeSeconds);
  const cardColour = `0x${navy.slice(1)}`;
  const graph = [
    joinFilter(clip),
    framingFilter(clip),
    "[framed]setsar=1," +
      `fade=t=in:d=${fadeSeconds},` +
      `fade=t=out:st=${fadeOutAt}:d=${fadeSeconds}:color=${cardColour},` +
      `tpad=stop_mode=add:stop_duration=${cardSeconds}:color=${cardColour},` +
      `subtitles=filename=${files.subtitles}:fontsdir=${files.fonts}[video]`,
    `[spoken]loudnorm=I=${targetLoudness}:TP=-1.5:LRA=11,aresample=48000,` +
      `afade=t=in:d=${soundInSeconds},` +
      `afade=t=out:st=${fadeOutAt}:d=${fadeSeconds},` +
      `apad=pad_dur=${cardSeconds}[audio]`,
  ].join(";");

  return [
    "-y",
    "-ss",
    String(clip.start),
    "-t",
    String(clip.end - clip.start),
    "-i",
    files.source,
    "-filter_complex",
    graph,
    "-map",
    "[video]",
    "-map",
    "[audio]",
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "160k",
    "-movflags",
    "+faststart",
    files.output,
  ];
}
