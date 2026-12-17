/**
 * Maintainer tool: cuts a Clip (see GLOSSARY.md) from one of Heather's
 * Recordings for social media. Everything it reads and writes stays on this
 * machine, in the git-ignored `.clips/` folder:
 *
 *   .clips/sources/      downloaded Recordings and their YouTube captions
 *   .clips/definitions/  one JSON file per Clip, corrected by hand
 *   .clips/renders/      the finished vertical videos
 *   .clips/fonts/        the site's font, Outfit, for the captions
 *
 * Draft a Clip's definition from YouTube's automatic captions, then correct
 * its caption text and framing by hand, add a hook, and list any `skips`
 * (stretches to leave out, such as a church named by name):
 *
 *   npm run clip:heather-crews-ministry -- draft sermon heroes-solid-rock-2021 1:40 2:13
 *
 * Render it to `.clips/renders/<name>.mp4`:
 *
 *   npm run clip:heather-crews-ministry -- render heroes-solid-rock-2021-1m40s
 *
 * Needs ffmpeg (with its ffprobe) and yt-dlp on the PATH (winget install
 * Gyan.FFmpeg yt-dlp.yt-dlp).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  clipName,
  clipSourceKinds,
  type ClipSourceKind,
  checkWithinRecording,
  clipWarnings,
  parseClipDefinition,
  parseTimestamp,
  plainName,
  wholeMessageUrl,
  youtubeVideoId,
} from "../clips/clip-definition.ts";
import { clipSubtitles } from "../clips/clip-subtitles.ts";
import { draftCaptions } from "../clips/draft-captions.ts";
import { renderArgs } from "../clips/render-args.ts";
import { watchUrl } from "../components/recording-urls.ts";

const appFolder = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const contentFolder = path.join(appFolder, "content");
const clipsFolder = path.join(appFolder, ".clips");
const folders = {
  sources: path.join(clipsFolder, "sources"),
  definitions: path.join(clipsFolder, "definitions"),
  renders: path.join(clipsFolder, "renders"),
  fonts: path.join(clipsFolder, "fonts"),
};

const sourceFolders: Record<ClipSourceKind, string> = {
  sermon: "sermons",
  presentation: "presentations",
  interview: "interviews",
};

function isClipSourceKind(kind: string): kind is ClipSourceKind {
  return (clipSourceKinds as readonly string[]).includes(kind);
}

const fontFiles = ["Outfit-Regular.ttf", "Outfit-Bold.ttf"];
const fontUrl = (file: string) =>
  `https://github.com/Outfitio/Outfit-Fonts/raw/main/fonts/ttf/${file}`;

type SourceContent = {
  recordings?: Array<{ platform: string; videoId: string }>;
};

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, "utf8")) as T;
}

function readSource(kind: ClipSourceKind, slug: string): SourceContent {
  const file = path.join(
    contentFolder,
    sourceFolders[kind],
    `${plainName(slug)}.json`,
  );
  if (!existsSync(file)) throw new Error(`No ${kind} named ${slug}`);
  return readJson<SourceContent>(file);
}

function requireTool(name: string) {
  const found = spawnSync(name, ["--version"], { stdio: "ignore" });
  if (found.error) {
    throw new Error(
      `${name} is not on the PATH; install it with winget (see this file's header)`,
    );
  }
}

/** Runs a tool, showing its output, and fails when it fails. */
function run(tool: string, args: string[], cwd = clipsFolder) {
  execFileSync(tool, args, { cwd, stdio: "inherit" });
}

function youtubeUrl(videoId: string) {
  return watchUrl({ platform: "youtube", videoId, language: "en" });
}

/** YouTube's automatic English captions for a Recording, downloaded once. */
function youtubeCaptions(videoId: string): unknown {
  const file = path.join(
    folders.sources,
    `${youtubeVideoId(videoId)}.en.json3`,
  );
  if (!existsSync(file)) {
    requireTool("yt-dlp");
    run("yt-dlp", [
      "--skip-download",
      "--write-auto-subs",
      "--sub-langs",
      "en",
      "--sub-format",
      "json3",
      "-o",
      `sources/${videoId}.%(ext)s`,
      youtubeUrl(videoId),
    ]);
  }
  if (!existsSync(file))
    throw new Error(`YouTube has no English captions for ${videoId}`);
  return readJson<unknown>(file);
}

/** The Recording's video, downloaded once at up to 1080p. */
function sourceVideo(videoId: string): string {
  const relative = `sources/${youtubeVideoId(videoId)}.mp4`;
  if (!existsSync(path.join(clipsFolder, relative))) {
    requireTool("yt-dlp");
    run("yt-dlp", [
      "-f",
      "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[height<=1080]",
      "--merge-output-format",
      "mp4",
      "-o",
      relative,
      youtubeUrl(videoId),
    ]);
  }
  return relative;
}

/** The site's font, downloaded once, for libass to find in `.clips/fonts`. */
async function ensureFonts() {
  for (const file of fontFiles) {
    const target = path.join(folders.fonts, file);
    if (existsSync(target)) continue;
    const response = await fetch(fontUrl(file));
    if (!response.ok) throw new Error(`Could not download the font ${file}`);
    writeFileSync(target, Buffer.from(await response.arrayBuffer()));
  }
}

function draft(kind: string, slug: string, startText: string, endText: string) {
  if (!isClipSourceKind(kind)) {
    throw new Error(
      `The source kind must be one of ${clipSourceKinds.join(", ")}`,
    );
  }
  const recording = readSource(kind, slug).recordings?.find(
    (item) => item.platform === "youtube",
  );
  if (!recording) throw new Error(`${slug} has no YouTube Recording`);

  const start = parseTimestamp(startText);
  const end = parseTimestamp(endText);
  const name = clipName(slug, start);
  const file = path.join(folders.definitions, `${name}.json`);
  if (existsSync(file))
    throw new Error(`${name} already has a definition; edit it instead`);

  const definition = {
    source: { kind, slug },
    videoId: recording.videoId,
    start: startText,
    end: endText,
    framing: { kind: "crop", centre: 0.5 },
    captions: draftCaptions(youtubeCaptions(recording.videoId), start, end),
    closingQuote: "",
    approval: "pending",
  };
  // the closing quote is chosen by hand; check everything else a draft can
  // already get right now, and list what the hand edits still need to fix
  const chosen = { ...definition, closingQuote: "to be chosen" };
  parseClipDefinition(chosen, { draft: true });
  writeFileSync(file, `${JSON.stringify(definition, null, 2)}\n`);
  console.log(
    `Drafted ${path.relative(appFolder, file)}: correct its captions, framing, hook and skips, choose its closing quote, then render ${name}`,
  );
  try {
    parseClipDefinition(chosen);
  } catch (error) {
    console.warn(`Before rendering: ${(error as Error).message}`);
  }
}

/** How long a downloaded Recording runs, in seconds, read by ffprobe,
 * which comes with ffmpeg. */
function recordingSeconds(source: string): number {
  const output = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      source,
    ],
    { cwd: clipsFolder, encoding: "utf8" },
  );
  const seconds = Number(output.trim());
  if (!Number.isFinite(seconds)) {
    throw new Error(`Could not read how long ${source} runs`);
  }
  return seconds;
}

async function render(name: string) {
  const file = path.join(folders.definitions, `${plainName(name)}.json`);
  if (!existsSync(file)) throw new Error(`No Clip definition named ${name}`);
  const clip = parseClipDefinition(readJson<unknown>(file));
  for (const warning of clipWarnings(clip)) console.warn(`Warning: ${warning}`);
  requireTool("ffmpeg");
  const source = sourceVideo(clip.videoId);
  checkWithinRecording(clip, recordingSeconds(source));
  await ensureFonts();

  const subtitles = `renders/${name}.ass`;
  writeFileSync(path.join(clipsFolder, subtitles), clipSubtitles(clip));
  const output = `renders/${name}.mp4`;
  run(
    "ffmpeg",
    renderArgs(clip, {
      source,
      subtitles,
      fonts: "fonts",
      output,
    }),
  );
  console.log(
    `Rendered ${path.relative(appFolder, path.join(clipsFolder, output))} (approval: ${clip.approval})`,
  );
  console.log(
    `The whole message, for the post: ${wholeMessageUrl(clip.source)}`,
  );
}

async function main(args: string[]) {
  for (const folder of Object.values(folders))
    mkdirSync(folder, { recursive: true });
  const [command, ...rest] = args;
  const [kind, slug, start, end] = rest;
  const [name] = rest;
  if (
    command === "draft" &&
    kind &&
    slug &&
    start &&
    end &&
    rest.length === 4
  ) {
    draft(kind, slug, start, end);
  } else if (command === "render" && name && rest.length === 1) {
    await render(name);
  } else {
    throw new Error(
      "Usage: npm run clip:heather-crews-ministry -- draft <sermon|presentation|interview> <slug> <start> <end>\n" +
        "       npm run clip:heather-crews-ministry -- render <clip name>",
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error((error as Error).message);
    process.exitCode = 1;
  });
}
