"use client";

import { CssBaseline, ThemeProvider } from "@mui/material";
import type { ReactNode } from "react";
import { siteTheme } from "./site-theme";

/** Applies the Pastoral Pointers theme to every page. */
export function SiteThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={siteTheme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
