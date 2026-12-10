// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SiteHeader } from "./site-header";

const navigation = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

function currentMenuItems() {
  return within(screen.getByRole("navigation", { name: "Main" }))
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);
}

describe("SiteHeader", () => {
  beforeEach(() => {
    navigation.pathname = "/";
  });

  it.each([
    ["/", "Home"],
    ["/watch", "Watch"],
    ["/sermons/keeping-hope-alive", "Watch"],
    ["/read", "Read"],
    ["/read/pray-the-scriptures", "Read"],
    ["/about", "About"],
  ])("marks the menu item for %s as the current page", (pathname, item) => {
    navigation.pathname = pathname;
    renderWithProviders(<SiteHeader />);

    expect(currentMenuItems()).toEqual([item]);
  });

  it("reaches the site name, every menu item and the invitation by keyboard", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SiteHeader />);

    const reached: string[] = [];
    for (let step = 0; step < 6; step += 1) {
      await user.tab();
      reached.push(
        document.activeElement?.getAttribute("href") ?? "(not a link)",
      );
    }

    expect(reached).toEqual(["/", "/", "/watch", "/read", "/about", "/invite"]);
  });
});
