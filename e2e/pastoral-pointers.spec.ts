import { expect, test, type Page } from "@playwright/test";

/** Every Quote is a figure in the band; only the one on show is not
 * hidden from assistive technology. */
function shownQuote(page: Page) {
  return page
    .getByRole("region", { name: "Quotes from Heather" })
    .locator("figure:not([aria-hidden])");
}

test.describe("Quote band", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await page.goto("/");
    // The button appears once the band runs and has enough Quotes to rotate.
    await expect(
      page.getByRole("button", { name: "Pause quotes" }),
    ).toBeVisible();
  });

  test("shows the next Quote after its interval", async ({ page }) => {
    const first = (await shownQuote(page).textContent())!;
    await page.clock.runFor(12_000);
    await expect(shownQuote(page)).not.toHaveText(first);
  });

  test("holds its Quote while paused", async ({ page }) => {
    const pause = page.getByRole("button", { name: "Pause quotes" });
    await pause.click();
    // Hovering or focusing the band also holds it: leave both, so only the
    // button keeps it still.
    await page.getByRole("button", { name: "Play quotes" }).blur();
    await page.mouse.move(0, 0);
    const held = (await shownQuote(page).textContent())!;

    await page.clock.runFor(36_000);
    await expect(shownQuote(page)).toHaveText(held);

    await page.getByRole("button", { name: "Play quotes" }).click();
    await page.getByRole("button", { name: "Pause quotes" }).blur();
    await page.mouse.move(0, 0);
    await page.clock.runFor(12_000);
    await expect(shownQuote(page)).not.toHaveText(held);
  });
});

test('Watch "Show all" lists every item in its section', async ({ page }) => {
  await page.goto("/watch");
  const firstShowAll = page
    .getByRole("button", { name: /^Show all \d+$/ })
    .first();
  const total = Number((await firstShowAll.innerText()).match(/\d+/)![0]);
  const listId = await firstShowAll.getAttribute("aria-controls");
  const list = page.locator(`#${listId}`);
  // Its label changes once pressed, so find it by the list it controls.
  const showAll = page.locator(`button[aria-controls="${listId}"]`);
  await expect(list.locator(":scope > li")).not.toHaveCount(total);

  await showAll.click();
  await expect(list.locator(":scope > li")).toHaveCount(total);
  await expect(showAll).toHaveAttribute("aria-expanded", "true");
});
