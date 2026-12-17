// @vitest-environment jsdom
import { act, fireEvent, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuoteBand, quoteInterval, type BandQuote } from "./quote-band";

function quotes(count: number): BandQuote[] {
  return Array.from({ length: count }, (_, index) => ({
    slug: `quote-${index + 1}`,
    text: `Quote ${index + 1}`,
    credit: {
      kind: "the Devotional",
      title: `Devotional ${index + 1}`,
      date: "April 20, 2021",
      href: "https://www.youtube.com/watch?v=x",
      external: true,
    },
  }));
}

/** The Quote on show: the others are hidden from assistive technology. */
function shownQuote() {
  return screen.getByRole("figure").querySelector("blockquote")?.textContent;
}

function preferReducedMotion(matches: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
}

describe("QuoteBand", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    preferReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders the first Quote, credited, with no controls in the static page", () => {
    const html = renderToString(<QuoteBand quotes={quotes(4)} />);

    expect(html).toContain("Quote 1");
    expect(html).toContain("Devotional 1");
    expect(html).not.toContain("Pause quotes");
  });

  it("moves to another Quote every interval", () => {
    renderWithProviders(<QuoteBand quotes={quotes(4)} />);
    const first = shownQuote();

    act(() => vi.advanceTimersByTime(quoteInterval));

    expect(shownQuote()).not.toBe(first);
  });

  it("stops rotating when paused and starts again when played", () => {
    renderWithProviders(<QuoteBand quotes={quotes(4)} />);
    const first = shownQuote();

    fireEvent.click(screen.getByRole("button", { name: "Pause quotes" }));
    fireEvent.blur(screen.getByRole("button", { name: "Play quotes" }));
    act(() => vi.advanceTimersByTime(quoteInterval * 3));
    expect(shownQuote()).toBe(first);

    fireEvent.click(screen.getByRole("button", { name: "Play quotes" }));
    fireEvent.blur(screen.getByRole("button", { name: "Pause quotes" }));
    act(() => vi.advanceTimersByTime(quoteInterval));
    expect(shownQuote()).not.toBe(first);
  });

  it("holds the Quote while the pointer is over the band", () => {
    renderWithProviders(<QuoteBand quotes={quotes(4)} />);
    const band = screen.getByRole("region", { name: "Quotes from Heather" });
    const first = shownQuote();

    fireEvent.pointerEnter(band);
    act(() => vi.advanceTimersByTime(quoteInterval * 2));
    expect(shownQuote()).toBe(first);

    fireEvent.pointerLeave(band);
    act(() => vi.advanceTimersByTime(quoteInterval));
    expect(shownQuote()).not.toBe(first);
  });

  it("does not rotate for a visitor who prefers reduced motion", () => {
    preferReducedMotion(true);
    renderWithProviders(<QuoteBand quotes={quotes(4)} />);
    const first = shownQuote();

    act(() => vi.advanceTimersByTime(quoteInterval * 2));

    expect(shownQuote()).toBe(first);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows one Quote without controls when there are too few to rotate", () => {
    renderWithProviders(<QuoteBand quotes={quotes(2)} />);
    const first = shownQuote();

    act(() => vi.advanceTimersByTime(quoteInterval * 2));

    expect(shownQuote()).toBe(first);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
