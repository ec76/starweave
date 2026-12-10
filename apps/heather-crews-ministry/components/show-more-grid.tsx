"use client";

import { Box, Button } from "@mui/material";
import { useState, type ReactNode } from "react";
import { red } from "./site-theme";
import { useHydrated } from "./use-hydrated";

export type ShowMoreGridItem = { key: string; content: ReactNode };

export type ShowMoreGridProps = {
  /** The list's id, which the button controls. */
  id: string;
  /** The items, already rendered, in display order. */
  items: ShowMoreGridItem[];
  /** How many items show before the visitor asks for the rest. */
  initialCount?: number;
};

/**
 * Items as panels in a grid of three columns on desktop, two on tablet and
 * one on phones. A long list shows its first rows until the visitor asks for
 * the rest; without JavaScript every item is listed and no button renders.
 */
export function ShowMoreGrid({
  id,
  items,
  initialCount = 9,
}: ShowMoreGridProps) {
  const hydrated = useHydrated();
  const [expanded, setExpanded] = useState(false);
  const collapsible = hydrated && items.length > initialCount;
  const shown = collapsible && !expanded ? items.slice(0, initialCount) : items;

  return (
    <Box>
      <Box
        component="ul"
        id={id}
        sx={{
          listStyle: "none",
          p: 0,
          m: 0,
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "repeat(2, minmax(0, 1fr))",
            md: "repeat(3, minmax(0, 1fr))",
          },
          gap: 1.5,
        }}
      >
        {shown.map(({ key, content }) => (
          <Box
            component="li"
            key={key}
            sx={{
              px: 2,
              py: 1.5,
              bgcolor: "background.paper",
              borderRadius: 1,
              borderLeft: `3px solid ${red}`,
            }}
          >
            {content}
          </Box>
        ))}
      </Box>
      {collapsible && (
        <Button
          variant="outlined"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((current) => !current)}
          sx={{ mt: 2 }}
        >
          {expanded ? "Show fewer" : `Show all ${items.length}`}
        </Button>
      )}
    </Box>
  );
}
