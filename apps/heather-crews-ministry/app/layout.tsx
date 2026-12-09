import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import { Box, Container } from "@mui/material";
import { SiteFooter } from "../components/site-footer";
import { SiteHeader } from "../components/site-header";
import { SiteThemeProvider } from "../components/site-theme-provider";
import { siteDescription, siteName } from "../site";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-outfit",
  display: "swap",
});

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
    <html lang="en" className={outfit.variable}>
      <body>
        <AppRouterCacheProvider>
          <SiteThemeProvider>
            <Box
              sx={{
                minHeight: "100vh",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <SiteHeader />
              <Container
                component="main"
                maxWidth="md"
                sx={{ py: { xs: 4, md: 6 } }}
              >
                {children}
              </Container>
              <SiteFooter />
            </Box>
          </SiteThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
