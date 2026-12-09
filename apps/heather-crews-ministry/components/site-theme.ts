import { alpha, createTheme } from "@mui/material/styles";

/** Pastoral Pointers' colours, from Heather's headshots: deep navy and a
 * bright red. Separate from Called Together's design system. */
export const navy = "#0F1B33";
export const red = "#D2283C";
/** The footer's darker navy. */
export const deepNavy = "#0A1326";

/** Set on <html> by the root layout from next/font (Outfit). */
const fontFamily = "var(--font-outfit), system-ui, sans-serif";

const headings = {
  fontWeight: 800,
  letterSpacing: "-0.02em",
  lineHeight: 1.1,
} as const;

/** The site's MUI theme ("Bold modern"): white pages, navy text and
 * sections, red pill buttons and Outfit type. */
export const siteTheme = createTheme({
  palette: {
    mode: "light",
    primary: { main: navy },
    secondary: { main: red },
    text: { primary: navy, secondary: "#4B5670" },
    background: { default: "#FFFFFF", paper: "#FFFFFF" },
    divider: "#E7E9EF",
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily,
    h1: headings,
    h2: headings,
    h3: { ...headings, fontSize: "clamp(2rem, 1.5rem + 2.5vw, 3rem)" },
    h4: headings,
    h5: { ...headings, fontSize: "1.5rem" },
    h6: { ...headings, fontSize: "1.2rem" },
    subtitle1: { fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 700 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: { scrollPaddingTop: "6rem" },
        // One visible focus ring for every link, button and control.
        ":focus-visible": {
          outline: `3px solid ${red}`,
          outlineOffset: 2,
        },
      },
    },
    MuiTypography: {
      styleOverrides: {
        // A short red rule under each page's title.
        root: {
          "h1&::after": {
            content: '""',
            display: "block",
            width: 56,
            height: 6,
            borderRadius: 3,
            backgroundColor: red,
            marginTop: "0.75rem",
          },
        },
      },
    },
    MuiLink: {
      styleOverrides: {
        root: {
          color: navy,
          textDecorationColor: alpha(red, 0.5),
          textUnderlineOffset: "0.2em",
          "&:hover": { color: red, textDecorationColor: red },
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 999, paddingInline: "1.5rem" },
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: {
          gap: "0.5rem",
          "& .MuiToggleButtonGroup-grouped": {
            borderRadius: 999,
            border: "1px solid #D5D9E2",
            marginLeft: 0,
          },
        },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 600,
          color: navy,
          paddingInline: "1rem",
          "&.Mui-selected, &.Mui-selected:hover": {
            backgroundColor: navy,
            color: "#FFFFFF",
          },
        },
      },
    },
  },
});
