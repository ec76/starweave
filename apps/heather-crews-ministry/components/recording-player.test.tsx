// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { describe, expect, it } from "vitest";
import type { Recording } from "../catalogue/catalogue";
import { RecordingPlayer } from "./recording-player";

const title = "Pray and Do Not Lose Heart";

async function play(recording: Recording) {
  const user = userEvent.setup();
  renderWithProviders(<RecordingPlayer recording={recording} title={title} />);

  expect(screen.queryByTitle(title)).toBeNull();
  await user.click(screen.getByRole("link", { name: `Play ${title}` }));

  return new URL(screen.getByTitle(title).getAttribute("src") ?? "");
}

function playLink(recording: Recording) {
  renderWithProviders(<RecordingPlayer recording={recording} title={title} />);
  return screen.getByRole("link", { name: `Play ${title}` });
}

describe("RecordingPlayer", () => {
  describe("YouTube", () => {
    const youtube: Recording = {
      platform: "youtube",
      videoId: "ISbhCX7sLTc",
      language: "en",
    };

    it("links to the video on YouTube so it plays without JavaScript", () => {
      expect(playLink(youtube)).toHaveAttribute(
        "href",
        "https://www.youtube.com/watch?v=ISbhCX7sLTc",
      );
    });

    it("loads the privacy-enhanced player only after the visitor presses play", async () => {
      const source = await play(youtube);

      expect(source.origin).toBe("https://www.youtube-nocookie.com");
      expect(source.pathname).toBe("/embed/ISbhCX7sLTc");
    });

    it("links to the sermon's start time", () => {
      expect(playLink({ ...youtube, startSeconds: 2712 })).toHaveAttribute(
        "href",
        "https://www.youtube.com/watch?v=ISbhCX7sLTc&t=2712s",
      );
    });

    it("plays from the sermon's start time", async () => {
      const source = await play({ ...youtube, startSeconds: 2712 });

      expect(source.searchParams.get("start")).toBe("2712");
    });
  });

  describe("Vimeo", () => {
    const vimeo: Recording = {
      platform: "vimeo",
      videoId: "847597024",
      language: "en",
    };

    it("links to the video on Vimeo", () => {
      expect(playLink(vimeo)).toHaveAttribute(
        "href",
        "https://vimeo.com/847597024",
      );
    });

    it("loads Vimeo's player without tracking after the visitor presses play", async () => {
      const source = await play(vimeo);

      expect(source.origin).toBe("https://player.vimeo.com");
      expect(source.pathname).toBe("/video/847597024");
      expect(source.searchParams.get("dnt")).toBe("1");
    });

    it("links to the sermon's start time", () => {
      expect(playLink({ ...vimeo, startSeconds: 2712 })).toHaveAttribute(
        "href",
        "https://vimeo.com/847597024#t=2712s",
      );
    });

    it("plays from the sermon's start time", async () => {
      const source = await play({ ...vimeo, startSeconds: 2712 });

      expect(source.hash).toBe("#t=2712s");
    });
  });

  describe("Facebook", () => {
    const facebook: Recording = {
      platform: "facebook",
      url: "https://www.facebook.com/PattersonAveSDA/videos/123456789/",
      language: "en",
    };

    it("links to the video on Facebook", () => {
      expect(playLink(facebook)).toHaveAttribute("href", facebook.url);
    });

    it("loads Facebook's video player for that video after the visitor presses play", async () => {
      const source = await play(facebook);

      expect(source.origin).toBe("https://www.facebook.com");
      expect(source.pathname).toBe("/plugins/video.php");
      expect(source.searchParams.get("href")).toBe(facebook.url);
    });

    it("plays from the sermon's start time", async () => {
      const source = await play({ ...facebook, startSeconds: 2712 });

      expect(source.searchParams.get("t")).toBe("2712");
    });
  });
});
