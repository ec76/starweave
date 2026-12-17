/**
 * The ffmpeg command that renders a Clip: its stretch of the Recording,
 * framed vertically at 1080 by 1920, its volume evened out, then the plain
 * navy seconds of the closing card, with the subtitle file burned in over
 * all of it. Paths are relative to the folder ffmpeg runs in, because
 * ffmpeg's filter syntax cannot take a Windows drive letter's colon unescaped.
 */
import { navy } from "../components/site-theme.ts";
import type { ClipDefinition } from "./clip-definition.ts";
import { cardSeconds } from "./clip-subtitles.ts";

/** Integrated loudness social platforms normalise to, in LUFS. */
export const targetLoudness = -14;

export type RenderFiles = {
  source: string;
  subtitles: string;
  fonts: string;
  output: string;
};

function framingFilter(framing: ClipDefinition["framing"]): string {
  if (framing.kind === "crop") {
    return (
      "[0:v]scale=-2:1920," +
      `crop=1080:1920:x='max(0,min(iw-1080,iw*${framing.centre}-540))'` +
      "[framed]"
    );
  }
  return (
    "[0:v]split[back][front];" +
    "[back]scale=1080:1920:force_original_aspect_ratio=increase," +
    "crop=1080:1920,boxblur=30:3[blurred];" +
    "[front]scale=1080:-2[wide];" +
    "[blurred][wide]overlay=(W-w)/2:(H-h)/2[framed]"
  );
}

/** ffmpeg's arguments to render a Clip. */
export function renderArgs(clip: ClipDefinition, files: RenderFiles): string[] {
  const graph = [
    framingFilter(clip.framing),
    "[framed]setsar=1,fps=30," +
      `tpad=stop_mode=add:stop_duration=${cardSeconds}:color=0x${navy.slice(1)},` +
      `subtitles=filename=${files.subtitles}:fontsdir=${files.fonts}[video]`,
    `[0:a]loudnorm=I=${targetLoudness}:TP=-1.5:LRA=11,aresample=48000,` +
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
