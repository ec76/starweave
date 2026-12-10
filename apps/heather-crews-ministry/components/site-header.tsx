"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import {
  Box,
  Container,
  Link,
  Stack,
  ThemeProvider,
  Typography,
} from "@mui/material";
import { invitation, preacherName, siteName } from "../site";
import { ButtonLink } from "./button-link";
import { headerTheme, navy, red } from "./site-theme";

/** The main menu. Each item is current on its own page and on the pages
 * listed under it, such as a Sermon's page under Watch. The invitation is
 * the header's button, not a menu item. */
const menu = [
  { label: "Home", href: "/", under: [] },
  {
    label: "Watch",
    href: "/watch",
    under: ["/sermons", "/presentations", "/series"],
  },
  { label: "Read", href: "/read", under: ["/read"] },
  { label: "About", href: "/about", under: [] },
];

function isWithin(pathname: string, path: string) {
  return pathname === path || pathname.startsWith(`${path}/`);
}

/** The site header on every page: the site and preacher names, the menu
 * and the invitation. Sticky from tablet width up. */
export function SiteHeader() {
  const pathname = usePathname();

  return (
    <ThemeProvider theme={headerTheme}>
      <Box
        component="header"
        sx={{
          position: { xs: "static", md: "sticky" },
          top: 0,
          zIndex: "appBar",
          bgcolor: "rgba(255,255,255,.94)",
          backdropFilter: "blur(8px)",
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Container
          maxWidth="md"
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            columnGap: 3,
            rowGap: 1.5,
            py: 1.5,
          }}
        >
          <Link
            component={NextLink}
            href="/"
            underline="none"
            sx={{ mr: "auto", "&:hover": { color: navy } }}
          >
            <Typography
              component="span"
              sx={{
                display: "block",
                fontWeight: 800,
                fontSize: "1.35rem",
                letterSpacing: "-0.02em",
                lineHeight: 1.2,
              }}
            >
              {siteName}
              <Box component="span" aria-hidden sx={{ color: red }}>
                .
              </Box>
            </Typography>
            <Typography
              component="span"
              sx={{
                display: "block",
                fontSize: "0.8rem",
                color: "text.secondary",
              }}
            >
              {preacherName}
            </Typography>
          </Link>
          <Stack
            direction="row"
            sx={{
              flexWrap: "wrap",
              alignItems: "center",
              columnGap: 3,
              rowGap: 1.5,
            }}
          >
            <Stack
              component="nav"
              aria-label="Main"
              direction="row"
              sx={{ gap: { xs: 2.5, sm: 3 } }}
            >
              {menu.map((item) => {
                const current =
                  isWithin(pathname, item.href) ||
                  item.under.some((path) => isWithin(pathname, path));
                return (
                  <Link
                    key={item.href}
                    component={NextLink}
                    href={item.href}
                    aria-current={current ? "page" : undefined}
                    underline="none"
                    sx={{
                      fontWeight: 500,
                      py: 0.5,
                      borderBottom: "2px solid",
                      borderColor: current ? red : "transparent",
                    }}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </Stack>
            <ButtonLink
              href={invitation.href}
              variant="contained"
              color="secondary"
            >
              {invitation.label}
            </ButtonLink>
          </Stack>
        </Container>
      </Box>
    </ThemeProvider>
  );
}
