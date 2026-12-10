import { describe, expect, it } from "vitest";
import type { Recording } from "../catalogue/catalogue";
import { videoObject } from "./structured-data";

const page = {
  name: "Keeping Hope Alive",
  description: "Keeping Hope Alive, preached at Lawai Valley SDA Church.",
  uploadDate: "2023-09-10",
  fallbackThumbnailUrl:
    "https://pastoralpointers.com/photos/pulpit-2022-1200.webp",
};

describe("videoObject", () => {
  it("names a YouTube Recording's video, player and still", () => {
    const recording: Recording = {
      platform: "youtube",
      videoId: "YQGoSahNHH0",
      language: "en",
      startSeconds: 95,
    };

    expect(
      videoObject({
        ...page,
        recording,
        thumbnail: "/thumbnails/youtube-YQGoSahNHH0.webp",
      }),
    ).toEqual({
      "@context": "https://schema.org",
      "@type": "VideoObject",
      name: "Keeping Hope Alive",
      description: "Keeping Hope Alive, preached at Lawai Valley SDA Church.",
      uploadDate: "2023-09-10",
      inLanguage: "en",
      thumbnailUrl:
        "https://pastoralpointers.com/thumbnails/youtube-YQGoSahNHH0.webp",
      contentUrl: "https://www.youtube.com/watch?v=YQGoSahNHH0&t=95s",
      embedUrl: "https://www.youtube-nocookie.com/embed/YQGoSahNHH0?start=95",
    });
  });

  it("falls back to the site's photo when the build has no still", () => {
    const recording: Recording = {
      platform: "youtube",
      videoId: "YQGoSahNHH0",
      language: "en",
    };

    expect(videoObject({ ...page, recording })).toMatchObject({
      thumbnailUrl: page.fallbackThumbnailUrl,
    });
  });

  it("falls back to the site's photo when the platform has no still", () => {
    const recording: Recording = {
      platform: "vimeo",
      videoId: "207082127",
      language: "en",
    };

    expect(videoObject({ ...page, recording })).toMatchObject({
      thumbnailUrl: page.fallbackThumbnailUrl,
      contentUrl: "https://vimeo.com/207082127",
      embedUrl: "https://player.vimeo.com/video/207082127?dnt=1",
    });
  });
});
