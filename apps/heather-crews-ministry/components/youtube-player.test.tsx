// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { describe, expect, it } from "vitest";
import { YouTubePlayer } from "./youtube-player";

describe("YouTubePlayer", () => {
  it("loads the privacy-enhanced YouTube player only after the visitor presses play", async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(
      <YouTubePlayer videoId="YQGoSahNHH0" title="Keeping Hope Alive" />,
    );

    expect(container.querySelector("iframe")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: /play keeping hope alive/i }),
    );

    const player = screen.getByTitle("Keeping Hope Alive");
    const source = new URL(player.getAttribute("src") ?? "");
    expect(source.origin).toBe("https://www.youtube-nocookie.com");
    expect(source.pathname).toBe("/embed/YQGoSahNHH0");
  });
});
