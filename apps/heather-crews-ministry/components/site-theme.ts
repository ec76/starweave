import { alpha, createTheme } from "@mui/material/styles";

/** Pastoral Pointers' colours, from Heather's headshots: deep navy and a
 * bright red. Separate from Called Together's design system. */
export const navy = "#0F1B33";
export const red = "#D2283C";
/** The footer's darker navy. */
export const deepNavy = "#0A1326";

/** Set on <html> by the root layout from next/font (Outfit). */
const fontFamily = "var(--font-outfit), system-ui, sans-serif";

/** The serif that a republished Work's text is set in (Source Serif 4, set
 * by its page from next/font). */
export const serifFamily = "var(--font-serif), Georgia, serif";

const headings = {
  fontWeight: 800,
  letterSpacing: "-0.02em",
  lineHeight: 1.1,
} as const;

/** A lighter navy for panels and cards that sit on the navy page. */
export const panelNavy = "#18284A";
/** Light text and the light red used for hovered links on navy. */
export const mist = "#C9D0DE";
export const lightRed = "#FF9AA6";

type Tone = "navy" | "white";

/** The colours that differ between the navy page and white surfaces. */
const tones = {
  navy: {
    mode: "dark",
    text: { primary: "#FFFFFF", secondary: mist },
    background: { default: navy, paper: panelNavy },
    divider: "rgba(255, 255, 255, 0.16)",
    link: "#FFFFFF",
    linkHover: lightRed,
    pillBorder: "rgba(255, 255, 255, 0.35)",
    pillText: "#FFFFFF",
    pillSelected: { backgroundColor: "#FFFFFF", color: navy },
  },
  white: {
    mode: "light",
    text: { primary: navy, secondary: "#4B5670" },
    background: { default: "#FFFFFF", paper: "#FFFFFF" },
    divider: "#E7E9EF",
    link: navy,
    linkHover: red,
    pillBorder: "#D5D9E2",
    pillText: navy,
    pillSelected: { backgroundColor: navy, color: "#FFFFFF" },
  },
} as const;

/** The "Bold modern" theme in one tone: Outfit type, red pill buttons and
 * the red rule under page titles. */
function createSiteTheme(tone: Tone) {
  const colours = tones[tone];
  return createTheme({
    palette: {
      mode: colours.mode,
      primary: { main: tone === "navy" ? "#FFFFFF" : navy },
      secondary: { main: red },
      text: colours.text,
      background: colours.background,
      divider: colours.divider,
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
            outline: `3px solid ${tone === "navy" ? lightRed : red}`,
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
            color: colours.link,
            textDecorationColor: alpha(red, 0.6),
            textUnderlineOffset: "0.2em",
            "&:hover": {
              color: colours.linkHover,
              textDecorationColor: colours.linkHover,
            },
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
              border: `1px solid ${colours.pillBorder}`,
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
            color: colours.pillText,
            paddingInline: "1rem",
            "&.Mui-selected, &.Mui-selected:hover": colours.pillSelected,
          },
        },
      },
    },
  });
}

/** The site's theme: navy pages with white text, like prototype C. */
export const siteTheme = createSiteTheme("navy");

/** The white header's theme: navy text on white. */
export const headerTheme = createSiteTheme("white");
