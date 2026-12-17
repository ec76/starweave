import NextLink from "next/link";
import { Box, Typography, type SxProps, type Theme } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import type { QuoteCredit } from "./quote-credit";

/** A Quote set in large type on a dark panel, credited to its source:
 * "— Heather Crews, in the Devotional [Abandoned], April 20, 2021". */
export function QuoteFigure({
  text,
  credit,
  hidden = false,
  sx,
}: {
  text: string;
  credit: QuoteCredit;
  /** Kept in place (so the panel keeps its height) but hidden from view,
   * assistive technology and the tab order. */
  hidden?: boolean;
  sx?: SxProps<Theme>;
}) {
  return (
    <Box
      component="figure"
      aria-hidden={hidden || undefined}
      sx={[
        { m: 0, visibility: hidden ? "hidden" : "visible" },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box component="blockquote" sx={{ m: 0 }}>
        <Typography
          sx={{
            fontSize: { xs: "1.3rem", md: "1.6rem" },
            fontWeight: 600,
            lineHeight: 1.35,
          }}
        >
          “{text}”
        </Typography>
      </Box>
      <Typography component="figcaption" sx={{ mt: 2 }}>
        — Heather Crews, in {credit.kind ? `${credit.kind} ` : ""}
        <SiteAnchor
          href={credit.href}
          LinkComponent={credit.external ? "a" : NextLink}
          sx={{ color: "common.white", fontWeight: 700 }}
        >
          {credit.title}
        </SiteAnchor>
        , {credit.date}
      </Typography>
    </Box>
  );
}

/** The dark panel a Quote sits on. */
export const quotePanelSx = {
  bgcolor: "background.paper",
  color: "common.white",
  borderRadius: 4,
  px: { xs: 3, md: 6 },
  py: { xs: 4, md: 5 },
  "& :focus-visible": { outlineColor: "common.white" },
} satisfies SxProps<Theme>;
