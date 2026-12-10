// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { describe, expect, it } from "vitest";
import type { SeriesPart, WatchItem } from "../catalogue/catalogue";
import { WatchList, type WatchListItem } from "./watch-list";

const hope = { slug: "hope", name: "Hope" };
const prayer = { slug: "prayer", name: "Prayer" };
const lawai = {
  slug: "lawai-valley-sda",
  name: "Lawai Valley SDA Church",
  city: "Lawai",
  state: "HI",
};

function sermon(title: string, topics: WatchItem["topics"]): WatchListItem {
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

  it("plays Devotionals in place, and leaves them out under a Topic since they have none", async () => {
    const user = userEvent.setup();
    const devotional: WatchListItem = {
      kind: "devotional",
      slug: "stand-firm-2021-04-19",
      title: "Stand firm",
      date: "2021-04-19",
      recording: {
        platform: "youtube",
        videoId: "BCtmMFwooEg",
        language: "en",
      },
      topics: [],
    };
    renderWithProviders(
      <WatchList topics={[hope]} items={[items[0]!, devotional]} />,
    );

    const devotionals = screen.getByRole("region", { name: "Devotionals" });
    expect(
      within(devotionals).getByRole("link", { name: "Play Stand firm" }),
    ).toHaveAttribute("href", "https://www.youtube.com/watch?v=BCtmMFwooEg");

    await user.click(screen.getByRole("button", { name: "Hope" }));

    expect(screen.queryByRole("region", { name: "Devotionals" })).toBeNull();
  });

  it("plays Interviews in place with their outlet, and leaves them out under a Topic since they have none", async () => {
    const user = userEvent.setup();
    const recording = {
      platform: "vimeo" as const,
      videoId: "705204889",
      language: "en",
    };
    const interview: WatchListItem = {
      kind: "interview",
      slug: "called-2022-team-interview",
      title: "Called 2022: Heather Crews",
      date: "2022-05",
      outlet: "TEAM",
      recordings: [recording],
      recording,
      topics: [],
    };
    renderWithProviders(
      <WatchList topics={[hope]} items={[items[0]!, interview]} />,
    );

    const interviews = screen.getByRole("region", {
      name: "Interviews & appearances",
    });
    expect(
      within(interviews).getByRole("link", {
        name: "Play Called 2022: Heather Crews",
      }),
    ).toHaveAttribute("href", "https://vimeo.com/705204889");
    expect(within(interviews).getByText(/TEAM/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hope" }));

    expect(
      screen.queryByRole("region", { name: "Interviews & appearances" }),
    ).toBeNull();
  });

  it("groups Presentations in their own section, under the same Topic filter as Sermons", async () => {
    const user = userEvent.setup();
    const presentation: WatchListItem = {
      kind: "presentation",
      slug: "creative-community-connections",
      title: "Creative Community Connections",
      date: "2023-06-29",
      topics: [prayer],
      recordings: [{ platform: "youtube", videoId: "video", language: "en" }],
    };
    renderWithProviders(
      <WatchList topics={[hope, prayer]} items={[...items, presentation]} />,
    );

    const presentations = screen.getByRole("region", { name: "Presentations" });
    expect(
      within(presentations).getByRole("link", {
        name: "Creative Community Connections",
      }),
    ).toHaveAttribute("href", "/presentations/creative-community-connections");

    await user.click(screen.getByRole("button", { name: "Hope" }));

    expect(screen.queryByRole("region", { name: "Presentations" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Prayer" }));

    const sermons = screen.getByRole("region", { name: "Sermons" });
    expect(
      within(sermons)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Pray and Do Not Lose Heart", "Teach Us to Pray"]);
    expect(
      screen.getByRole("region", { name: "Presentations" }),
    ).toBeInTheDocument();
  });

  it("shows the first 3 items of a long category, with a button to show all of them or fewer again", async () => {
    const user = userEvent.setup();
    const many = ["One", "Two", "Three", "Four", "Five"].map((title) =>
      sermon(title, [hope]),
    );
    renderWithProviders(<WatchList topics={[hope]} items={many} />);

    const sermons = screen.getByRole("region", { name: "Sermons" });
    const sermonTitles = () =>
      within(sermons)
        .getAllByRole("link")
        .map((link) => link.textContent);
    expect(sermonTitles()).toEqual(["One", "Two", "Three"]);

    const showAll = within(sermons).getByRole("button", { name: "Show all 5" });
    expect(showAll).toHaveAttribute("aria-expanded", "false");
    await user.click(showAll);

    expect(sermonTitles()).toEqual(["One", "Two", "Three", "Four", "Five"]);
    const showFewer = within(sermons).getByRole("button", {
      name: "Show fewer",
    });
    expect(showFewer).toHaveAttribute("aria-expanded", "true");
    await user.click(showFewer);

    expect(sermonTitles()).toEqual(["One", "Two", "Three"]);
  });

  it("counts and collapses a category under the chosen Topic, and offers no button for 3 or fewer", async () => {
    const user = userEvent.setup();
    const mixed = [
      sermon("One", [hope]),
      sermon("Two", [prayer]),
      sermon("Three", [hope]),
      sermon("Four", [prayer]),
      sermon("Five", [hope]),
      sermon("Six", [hope]),
      sermon("Seven", [hope]),
    ];
    renderWithProviders(<WatchList topics={[hope, prayer]} items={mixed} />);
    const sermons = screen.getByRole("region", { name: "Sermons" });
    const sermonTitles = () =>
      within(sermons)
        .getAllByRole("link")
        .map((link) => link.textContent);

    await user.click(screen.getByRole("button", { name: "Hope" }));
    await user.click(
      within(sermons).getByRole("button", { name: "Show all 5" }),
    );
    expect(sermonTitles()).toEqual(["One", "Three", "Five", "Six", "Seven"]);

    await user.click(screen.getByRole("button", { name: "Prayer" }));
    expect(sermonTitles()).toEqual(["Two", "Four"]);
    expect(within(sermons).queryByRole("button")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Hope" }));
    expect(sermonTitles()).toEqual(["One", "Three", "Five"]);
    expect(
      within(sermons).getByRole("button", { name: "Show all 5" }),
    ).toHaveAttribute("aria-expanded", "false");
  });
  it("lists each Series first as a card linking to it, with its part count, under the Topics its parts carry", async () => {
    const user = userEvent.setup();
    const part = (title: string, topics: WatchItem["topics"]) =>
      sermon(title, topics) as SeriesPart;
    const series: WatchListItem = {
      kind: "series",
      slug: "early-adventists",
      title: "Early Adventists",
      parts: [part("Part One", [hope]), part("Part Two", [])],
    };
    renderWithProviders(
      <WatchList topics={[hope, prayer]} items={[...items, series]} />,
    );

    const regions = screen.getAllByRole("region");
    expect(regions[0]).toHaveAccessibleName("Series");
    const card = within(regions[0]!).getByRole("link", {
      name: "Early Adventists",
    });
    expect(card).toHaveAttribute("href", "/series/early-adventists");
    expect(within(regions[0]!).getByText(/2 parts/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hope" }));
    expect(screen.getByRole("region", { name: "Series" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Prayer" }));
    expect(screen.queryByRole("region", { name: "Series" })).toBeNull();
  });
});
