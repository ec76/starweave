"use client";

import type { ReactNode } from "react";
import { Box, ThemeProvider } from "@mui/material";
import { headerTheme, navy, red, serifFamily } from "./site-theme";

/** The off-white of the sheet and the warmer tints of the pages behind. */
const paper = "#FFFDF8";
const pageBehind = "#F3EFE6";
const pageBetween = "#F8F5EE";
const ink = "#1D2740";
const muted = "#5A6378";

/** The pages behind the sheet, turned a little; less on small screens. */
function pageBehindStyle(turn: string, shift: string, colour: string) {
  return {
    content: '""',
    position: "absolute",
    inset: 0,
    backgroundColor: colour,
    borderRadius: "2px",
    boxShadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
    transform: {
      xs: `rotate(calc(${turn} / 2)) translate(calc(${shift} / 2), 4px)`,
      md: `rotate(${turn}) translate(${shift}, 6px)`,
    },
  } as const;
}

/** A republished Work's text set like a letter on a stack of pages: an
 * off-white sheet on the navy page, serif type, numbered points, a red drop
 * cap, pull quotes between rules and photos as turned snapshots. Styles the
 * elements `MarkdownText` writes, inside `.work-text`. */
export function PaperSheet({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={headerTheme}>
      <Box
        sx={{
          position: "relative",
          mx: { xs: 0.5, sm: 0 },
          // A turned page reaches further sideways the taller the article,
          // so clip the pages behind a little outside the sheet rather than
          // let a long article scroll sideways on a phone.
          overflow: "clip",
          overflowClipMargin: "16px",
          "&::before": pageBehindStyle("-1.6deg", "-6px", pageBehind),
          "&::after": pageBehindStyle("1deg", "8px", pageBetween),
        }}
      >
        <Box
          sx={{
            position: "relative",
            zIndex: 1,
            backgroundColor: paper,
            color: ink,
            borderRadius: "2px",
            boxShadow: "0 2px 6px rgba(0, 0, 0, 0.25)",
            px: { xs: 2.5, sm: 6, md: 9 },
            py: { xs: 4, md: 7 },
            "& .work-text": {
              "& p": {
                fontFamily: serifFamily,
                fontSize: { xs: "1.1rem", md: "1.2rem" },
                lineHeight: 1.75,
                color: ink,
              },
              "& > p:first-of-type::first-letter": {
                float: "left",
                fontFamily: serifFamily,
                fontWeight: 600,
                fontSize: "4.2rem",
                lineHeight: 0.85,
                color: red,
                pt: "6px",
                pr: "10px",
              },
              "& h2, & h3, & h4": {
                fontSize: "1.25rem",
                lineHeight: 1.25,
                color: navy,
                mt: 3,
                mb: -1,
              },
              "& .point-number": { color: red },
              "& .pull-quote": {
                my: 3,
                py: 3,
                px: "4%",
                borderTop: `2px solid ${navy}`,
                borderBottom: `2px solid ${navy}`,
                textAlign: "center",
                "& p": {
                  fontStyle: "italic",
                  fontWeight: 600,
                  fontSize: { xs: "1.35rem", md: "1.6rem" },
                  lineHeight: 1.35,
                  color: navy,
                },
              },
              "& figure": {
                backgroundColor: "#FFFFFF",
                p: "10px 10px 14px",
                boxShadow: "0 3px 10px rgba(0, 0, 0, 0.18)",
                "&:nth-of-type(odd)": { transform: "rotate(-2deg)" },
                "&:nth-of-type(even)": { transform: "rotate(1.5deg)" },
                "& img": { borderRadius: 0 },
                "& figcaption": {
                  fontFamily: serifFamily,
                  fontStyle: "italic",
                  fontSize: "0.95rem",
                  textAlign: "center",
                  color: ink,
                },
              },
            },
            "& .work-muted": { color: muted },
          }}
        >
          {children}
        </Box>
      </Box>
    </ThemeProvider>
  );
}
