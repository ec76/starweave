import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** How long each Quote shows: `quoteInterval` in
 * apps/heather-crews-ministry/components/quote-band.tsx. */
const quoteInterval = 12_000;

/** Every Quote is a figure in the band; only the one on show is not
 * hidden from assistive technology. */
function shownQuote(page: Page) {
  return page
    .getByRole("region", { name: "Quotes from Heather" })
    .locator("figure:not([aria-hidden])");
}

/** Hovering or focusing the band also holds its Quote: take focus off the
 * pressed button and the pointer off the band, so only Pause holds it. */
async function leaveQuoteBand(page: Page, button: string) {
  await page.getByRole("button", { name: button }).blur();
  await page.mouse.move(0, 0);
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
    await page.clock.runFor(quoteInterval);
    await expect(shownQuote(page)).not.toHaveText(first);
  });

  test("holds its Quote while paused", async ({ page }) => {
    const pause = page.getByRole("button", { name: "Pause quotes" });
    await pause.click();
    await leaveQuoteBand(page, "Play quotes");
    const held = (await shownQuote(page).textContent())!;

    await page.clock.runFor(3 * quoteInterval);
    await expect(shownQuote(page)).toHaveText(held);

    await page.getByRole("button", { name: "Play quotes" }).click();
    await leaveQuoteBand(page, "Pause quotes");
    await page.clock.runFor(quoteInterval);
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
