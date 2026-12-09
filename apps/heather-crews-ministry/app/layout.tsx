import type { Metadata } from "next";
import NextLink from "next/link";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import { Box, Container, Stack } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { ThemeProvider } from "@repo/ui/theme-provider";
import { siteDescription, siteName } from "../site";

export const metadata: Metadata = {
  title: {
    default: siteName,
    template: `%s | ${siteName}`,
  },
  description: siteDescription,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AppRouterCacheProvider>
          <ThemeProvider>
            <Box
              component="header"
              sx={{ borderBottom: 1, borderColor: "divider" }}
            >
              <Container maxWidth="md">
                <Stack
                  component="nav"
                  aria-label="Main"
                  direction="row"
                  spacing={3}
                  sx={{ py: 2, alignItems: "center" }}
                >
                  <SiteAnchor
                    href="/"
                    LinkComponent={NextLink}
                    underline="none"
                    sx={{ fontWeight: 700, mr: "auto" }}
                  >
                    {siteName}
                  </SiteAnchor>
                  <SiteAnchor href="/watch" LinkComponent={NextLink}>
                    Watch
                  </SiteAnchor>
                  <SiteAnchor href="/read" LinkComponent={NextLink}>
                    Read
                  </SiteAnchor>
                </Stack>
              </Container>
            </Box>
            <Container
              component="main"
              maxWidth="md"
              sx={{ py: { xs: 4, md: 6 } }}
            >
              {children}
            </Container>
          </ThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
