import { existsSync } from "node:fs";
import path from "node:path";
import type { Recording } from "../catalogue/catalogue";
import { thumbnailPath } from "./thumbnail-paths";

/** Whether the build wrote this public path. Pages render in the app
 * folder, the working directory for `next build` and `next dev`. */
function isPublished(publicPath: string): boolean {
  return existsSync(path.join(process.cwd(), "public", publicPath));
}

/** Use a curated portrait cover when supplied, otherwise a downloaded still.
 * Without one, the player shows its plain play panel and previews use the
 * site's own image. Server-only: it checks the files on disk. */
export function recordingThumbnail(
  recording: Recording,
  published: (publicPath: string) => boolean = isPublished,
): string | undefined {
  if (
    recording.platform === "site" ||
    (recording.platform === "youtube" && recording.portraitPoster)
  ) {
    const id =
      recording.platform === "site"
        ? recording.videoId
        : recording.portraitPoster;
    const poster = `/videos/${id}-poster.jpg`;
    return published(poster) ? poster : undefined;
  }
  if (recording.platform !== "youtube") return undefined;
  const still = thumbnailPath(recording.videoId);
  return published(still) ? still : undefined;
}
