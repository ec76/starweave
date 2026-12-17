"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Box, Button } from "@mui/material";
import type { QuoteCredit } from "./quote-credit";
import { QuoteFigure, quotePanelSx } from "./quote-figure";
import { shuffledOrder } from "./quote-order";
import { useHydrated } from "./use-hydrated";

export type BandQuote = { slug: string; text: string; credit: QuoteCredit };

/** How long each Quote shows before the next, in milliseconds. */
export const quoteInterval = 12_000;

/** Fewer Quotes than this show one, without rotating. */
export const minimumToRotate = 3;

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

/** True when the visitor asks for reduced motion; false while rendering the
 * static page. */
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const query = window.matchMedia(reducedMotionQuery);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia(reducedMotionQuery).matches,
    () => false,
  );
}

/** Heather's Quotes, one at a time. The static page shows the first; the
 * browser starts at a random one and, with enough Quotes and unless the
 * visitor prefers reduced motion, moves through them in shuffled order.
 * Hovering or focusing the band holds the current Quote, and a button
 * pauses the rotation. */
export function QuoteBand({ quotes }: { quotes: BandQuote[] }) {
  const hydrated = useHydrated();
  const reducedMotion = usePrefersReducedMotion();
  const rotates =
    hydrated && quotes.length >= minimumToRotate && !reducedMotion;

  // Shuffled on the server too, but only read once hydrated, so the static
  // page and the browser's first render agree on the first Quote.
  const [rotation, setRotation] = useState(() => ({
    order: shuffledOrder(quotes.length),
    position: 0,
  }));
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!rotates || paused || held) return;
    const timer = window.setInterval(() => {
      setRotation(({ order, position }) => {
        if (position + 1 < order.length) {
          return { order, position: position + 1 };
        }
        const last = order[position];
        return {
          order: shuffledOrder(order.length, Math.random, last),
          position: 0,
        };
      });
    }, quoteInterval);
    return () => window.clearInterval(timer);
  }, [rotates, paused, held]);

  const shown = hydrated ? (rotation.order[rotation.position] ?? 0) : 0;

  return (
    <Box
      component="section"
      aria-label="Quotes from Heather"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false);
      }}
      sx={quotePanelSx}
    >
      <Box sx={{ display: "grid" }}>
        {quotes.map((quote, index) => (
          <QuoteFigure
            key={quote.slug}
            text={quote.text}
            credit={quote.credit}
            hidden={index !== shown}
            sx={{
              // Every Quote shares one cell, so the band is as tall as the
              // longest and does not jump as they change.
              gridArea: "1 / 1",
              opacity: index === shown ? 1 : 0,
              transition: "opacity 600ms ease, visibility 600ms",
              "@media (prefers-reduced-motion: reduce)": { transition: "none" },
            }}
          />
        ))}
      </Box>
      {rotates ? (
        <Button
          size="small"
          onClick={() => setPaused((wasPaused) => !wasPaused)}
          sx={{
            mt: 2,
            color: "common.white",
            borderColor: "rgba(255,255,255,.7)",
          }}
          variant="outlined"
        >
          {paused ? "Play quotes" : "Pause quotes"}
        </Button>
      ) : null}
    </Box>
  );
}
