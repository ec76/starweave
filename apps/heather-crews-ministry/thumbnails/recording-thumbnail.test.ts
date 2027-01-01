import { describe, expect, it } from "vitest";
import type { Recording } from "../catalogue/catalogue";
import { recordingThumbnail } from "./recording-thumbnail";

const youtube: Recording = {
  platform: "youtube",
  videoId: "YQGoSahNHH0",
  language: "en",
};

describe("recordingThumbnail", () => {
  it("uses the curated portrait cover for a YouTube Short", () => {
    const short = {
      ...youtube,
      platform: "youtube" as const,
      portraitPoster: "day-one",
    };
    expect(recordingThumbnail(short, () => true)).toBe(
      "/videos/day-one-poster.jpg",
    );
    expect(recordingThumbnail(short, () => false)).toBeUndefined();
  });

  it("is the self-hosted still of a YouTube Recording", () => {
    expect(recordingThumbnail(youtube, () => true)).toBe(
      "/thumbnails/youtube-YQGoSahNHH0.webp",
    );
  });

  it("is none when the build could not download the still", () => {
    expect(recordingThumbnail(youtube, () => false)).toBeUndefined();
  });

  it("is none for platforms without a still", () => {
    const vimeo: Recording = {
      platform: "vimeo",
      videoId: "847597024",
      language: "en",
    };

    expect(recordingThumbnail(vimeo, () => true)).toBeUndefined();
  });
});
