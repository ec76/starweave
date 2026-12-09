// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { describe, expect, it } from "vitest";
import type { WatchItem } from "../catalogue/catalogue";
import { WatchList } from "./watch-list";

const hope = { slug: "hope", name: "Hope" };
const prayer = { slug: "prayer", name: "Prayer" };
const lawai = {
  slug: "lawai-valley-sda",
  name: "Lawai Valley SDA Church",
  city: "Lawai",
  state: "HI",
};

function sermon(title: string, topics: WatchItem["topics"]): WatchItem {
  return {
    kind: "sermon",
    slug: title.toLowerCase().replaceAll(" ", "-"),
    title,
    date: "2023-09-10",
    location: lawai,
    topics,
    scripturePassages: [],
    recordings: [{ platform: "youtube", videoId: "video", language: "en" }],
  };
}

const items = [
  sermon("Keeping Hope Alive", [hope]),
  sermon("Pray and Do Not Lose Heart", [prayer, hope]),
  sermon("Teach Us to Pray", [prayer]),
];

function listedTitles() {
  return within(screen.getByRole("list"))
    .getAllByRole("link")
    .map((link) => link.textContent);
}

describe("WatchList", () => {
  it("shows only the items with the chosen Topic, and every item again once cleared", async () => {
    const user = userEvent.setup();
    renderWithProviders(<WatchList topics={[hope, prayer]} items={items} />);

    expect(listedTitles()).toEqual([
      "Keeping Hope Alive",
      "Pray and Do Not Lose Heart",
      "Teach Us to Pray",
    ]);

    await user.click(screen.getByRole("button", { name: "Prayer" }));

    expect(listedTitles()).toEqual([
      "Pray and Do Not Lose Heart",
      "Teach Us to Pray",
    ]);

    await user.click(screen.getByRole("button", { name: "All topics" }));

    expect(listedTitles()).toEqual([
      "Keeping Hope Alive",
      "Pray and Do Not Lose Heart",
      "Teach Us to Pray",
    ]);
  });
});
