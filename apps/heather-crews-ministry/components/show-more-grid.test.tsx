// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { describe, expect, it } from "vitest";
import { ShowMoreGrid } from "./show-more-grid";

function places(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    key: `place-${index + 1}`,
    content: `Place ${index + 1}`,
  }));
}

function listed() {
  return screen.getAllByRole("listitem").map((item) => item.textContent);
}

describe("ShowMoreGrid", () => {
  it("shows the first nine of a longer list and offers the rest", () => {
    renderWithProviders(<ShowMoreGrid id="places" items={places(12)} />);

    expect(listed()).toEqual(places(9).map(({ content }) => content));
    const showAll = screen.getByRole("button", { name: "Show all 12" });
    expect(showAll).toHaveAttribute("aria-expanded", "false");
    expect(showAll).toHaveAttribute("aria-controls", "places");
    expect(screen.getByRole("list")).toHaveAttribute("id", "places");
  });

  it("reveals every item, then collapses again", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShowMoreGrid id="places" items={places(12)} />);

    await user.click(screen.getByRole("button", { name: "Show all 12" }));
    expect(listed()).toHaveLength(12);
    const showFewer = screen.getByRole("button", { name: "Show fewer" });
    expect(showFewer).toHaveAttribute("aria-expanded", "true");

    await user.click(showFewer);
    expect(listed()).toHaveLength(9);
    expect(
      screen.getByRole("button", { name: "Show all 12" }),
    ).toBeInTheDocument();
  });

  it("offers no button when nine or fewer items fit", () => {
    renderWithProviders(<ShowMoreGrid id="places" items={places(9)} />);

    expect(listed()).toHaveLength(9);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("lists everything without a button in the static page", () => {
    const html = renderToString(
      <ShowMoreGrid id="places" items={places(12)} />,
    );

    expect(html).toContain("Place 12");
    expect(html).not.toContain("<button");
  });
});
