// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { describe, expect, it } from "vitest";
import { OtherRecordings } from "./other-recordings";

describe("OtherRecordings", () => {
  it("links to the other Recordings in the Primary Recording's language by platform", () => {
    renderWithProviders(
      <OtherRecordings
        primaryLanguage="en"
        recordings={[
          { platform: "vimeo", videoId: "847597024", language: "en" },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "Vimeo" })).toHaveAttribute(
      "href",
      "https://vimeo.com/847597024",
    );
  });

  it("names the language of Recordings in other languages", () => {
    renderWithProviders(
      <OtherRecordings
        primaryLanguage="en"
        recordings={[
          { platform: "youtube", videoId: "BowBF6ERTEA", language: "pt" },
        ]}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Portuguese (YouTube)" }),
    ).toHaveAttribute("href", "https://www.youtube.com/watch?v=BowBF6ERTEA");
  });

  it("shows nothing when there are no other Recordings", () => {
    const { container } = renderWithProviders(
      <OtherRecordings primaryLanguage="en" recordings={[]} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
