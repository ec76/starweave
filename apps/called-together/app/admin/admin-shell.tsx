"use client";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Box,
  Breadcrumbs,
  Drawer,
  Link,
  Button,
  Container,
  Paper,
  Popover,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import EditNoteIcon from "@mui/icons-material/EditNote";
import type { AccountRole } from "../../domain/admin-auth";
import type { AdminAttention } from "../../domain/admin-attention";
import { tokens } from "../design-tokens";

export type AdminSection =
  | "dashboard"
  | "accounts"
  | "activity"
  | "profiles"
  | "articles"
  | "reviews"
  | "article-reviews";
export function AdminShell({
  section,
  roles,
  children,
  actions,
  accountName,
  attention,
}: {
  section: AdminSection;
  roles: readonly AccountRole[];
  children: ReactNode;
  actions?: ReactNode;
  /** The signed-in account, shown inline or in the Account menu (#68). */
  accountName: string;
  /**
   * What the navigation flags, read on the server per request (#70).
   * Required so a new admin page cannot silently drop the markers.
   */
  attention: AdminAttention;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null);
  // useTheme falls back to the default theme where no provider is mounted.
  const wide = useMediaQuery(useTheme().breakpoints.up("md"), { noSsr: true });
  const inlineAccount = useRef<HTMLDivElement>(null);
  // Crossing md hides the Account trigger: close its dialog and move focus to
  // the inline account controls that replace it.
  useEffect(() => {
    if (!wide || !accountAnchor) return;
    setAccountAnchor(null);
    inlineAccount.current
      ?.querySelector<HTMLElement>("button, a[href], [tabindex]")
      ?.focus();
  }, [wide, accountAnchor]);
  const context =
    section === "dashboard"
      ? "Dashboard"
      : section === "accounts"
        ? "Accounts"
        : section === "profiles"
          ? "Author profiles"
          : section === "articles"
            ? "Articles"
            : section === "reviews"
              ? "Profile reviews"
              : section === "article-reviews"
                ? "Article reviews"
                : "Activity";
  const reviews = attention.profileReviews;
  const articleReviews = attention.articleReviews;
  const links: {
    section: string;
    label: string;
    href: string;
    /** Shown as a badge and spoken after the label (#70). */
    note?: { badge: ReactNode; spoken: string };
  }[] = [
    { section: "dashboard", label: "Dashboard", href: "/admin" },
    ...(roles.includes("Writer")
      ? [
          {
            section: "profiles",
            label: "Author profiles",
            href: "/admin/profiles",
            ...(attention.changesRequested && {
              note: {
                badge: <EditNoteIcon fontSize="small" />,
                spoken: "changes requested",
              },
            }),
          },
          { section: "articles", label: "Articles", href: "/admin/articles" },
        ]
      : []),
    ...(roles.includes("Approver")
      ? [
          {
            section: "reviews",
            label: "Profile reviews",
            href: "/admin/reviews",
            ...(reviews > 0 && {
              note: {
                badge: <CountBadge count={reviews} />,
                spoken: `${reviews} awaiting`,
              },
            }),
          },
          {
            section: "article-reviews",
            label: "Article reviews",
            href: "/admin/article-reviews",
            ...(articleReviews > 0 && {
              note: {
                badge: <CountBadge count={articleReviews} />,
                spoken: `${articleReviews} awaiting`,
              },
            }),
          },
        ]
      : []),
    ...(roles.includes("Administrator")
      ? [
          { section: "accounts", label: "Accounts", href: "/admin/accounts" },
          { section: "activity", label: "Activity", href: "/admin/activity" },
        ]
      : []),
  ];
  const navigation = (
    <Stack spacing={1}>
      {links.map((link) => (
        <Button
          key={link.href}
          href={link.href}
          onClick={() => setMobileOpen(false)}
          aria-current={section === link.section ? "page" : undefined}
          variant={section === link.section ? "contained" : "text"}
          aria-label={
            link.note ? `${link.label}, ${link.note.spoken}` : undefined
          }
          sx={{
            minHeight: 44,
            justifyContent: "flex-start",
            flexWrap: "wrap",
            gap: 1,
            textAlign: "left",
          }}
        >
          {link.label}
          {link.note && (
            // The accessible name carries the meaning; the title explains
            // the badge on hover without being announced twice.
            <Box
              component="span"
              aria-hidden
              title={link.note.spoken.replace(/^./, (c) => c.toUpperCase())}
              sx={{ display: "inline-flex" }}
            >
              {link.note.badge}
            </Box>
          )}
        </Button>
      ))}
    </Stack>
  );
  return (
    <Container sx={{ py: { xs: 2, md: 3 } }}>
      <Stack
        direction="row"
        sx={{
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 2,
          pb: 2,
          mb: 3,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Stack
          direction="row"
          sx={{ alignItems: "center", gap: 1, minWidth: 0 }}
        >
          <Button
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? "admin-mobile-navigation" : undefined}
            variant="outlined"
            sx={{ display: { xs: "inline-flex", md: "none" } }}
          >
            Menu
          </Button>
          {/* The page's only breadcrumb (#68). Hidden below sm, where the
              page heading already names the page and the drawer holds the
              links; showing the title beside Menu read like a third button. */}
          <Breadcrumbs
            aria-label="Page context"
            separator="/"
            sx={{
              minWidth: 0,
              display: { xs: "none", sm: "block" },
              // 44px targets for the breadcrumb links.
              "& a": {
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
              },
            }}
          >
            <Link href="/" underline="hover">
              Called Together
            </Link>
            {section !== "dashboard" && (
              <Link href="/admin" underline="hover">
                Dashboard
              </Link>
            )}
            {/* Plain text, so it does not look like a control. */}
            <Typography aria-current="page" color="text.secondary">
              {context}
            </Typography>
          </Breadcrumbs>
        </Stack>
        {(accountName || actions) && (
          <>
            <Stack
              ref={inlineAccount}
              direction="row"
              sx={{
                display: { xs: "none", md: "flex" },
                alignItems: "center",
                gap: 2,
                minWidth: 0,
                flexWrap: "wrap",
              }}
            >
              {accountName && (
                <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                  {accountName}
                </Typography>
              )}
              {actions}
            </Stack>
            {/* Below md the name and actions share one account menu. */}
            <Button
              onClick={(event) => setAccountAnchor(event.currentTarget)}
              aria-haspopup="dialog"
              aria-expanded={!!accountAnchor}
              aria-controls={accountAnchor ? "admin-account-menu" : undefined}
              variant="outlined"
              sx={{ display: { xs: "inline-flex", md: "none" } }}
            >
              Account
            </Button>
            <Popover
              id="admin-account-menu"
              open={!!accountAnchor && !wide}
              anchorEl={accountAnchor}
              // At md and up the trigger is hidden; focus moves inline instead.
              disableRestoreFocus={wide}
              onClose={() => setAccountAnchor(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
              slotProps={{
                paper: {
                  role: "dialog",
                  "aria-label": "Account",
                  sx: { p: 2, maxWidth: "min(320px, 90vw)" },
                },
              }}
            >
              <Stack spacing={1}>
                {accountName && (
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                    Signed in as {accountName}
                  </Typography>
                )}
                {actions}
              </Stack>
            </Popover>
          </>
        )}
      </Stack>
      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)}>
        <Box
          id="admin-mobile-navigation"
          component="nav"
          aria-label="Mobile administration"
          sx={{ width: "min(280px, 85vw)", p: 2 }}
        >
          <Typography sx={{ mb: 2, fontWeight: 600 }}>
            Administration
          </Typography>
          <Button onClick={() => setMobileOpen(false)} sx={{ mb: 2 }}>
            Close menu
          </Button>
          {navigation}
          <Link
            href="/"
            sx={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44,
              mt: 2,
            }}
          >
            Called Together home
          </Link>
        </Box>
      </Drawer>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0,1fr)",
            md: "200px minmax(0,1fr)",
          },
          gap: { xs: 3, md: 4 },
        }}
      >
        <Box
          component="nav"
          aria-label="Administration"
          sx={{ display: { xs: "none", md: "block" } }}
        >
          {navigation}
        </Box>
        <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>{children}</Box>
      </Box>
    </Container>
  );
}

function CountBadge({ count }: { count: number }) {
  return (
    <Box
      component="span"
      sx={{
        minWidth: "1.75em",
        textAlign: "center",
        border: 1,
        borderColor: "currentColor",
        borderRadius: tokens.radius.control,
        px: 1,
        // The metadata size from the design standards.
        fontSize: "0.875rem",
        lineHeight: 1.5,
        fontWeight: 600,
      }}
    >
      {count}
    </Box>
  );
}

export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <Stack spacing={2} sx={{ mb: 4 }}>
      <Typography component="h1" variant="h1">
        {title}
      </Typography>
      {description && (
        <Typography color="text.secondary">{description}</Typography>
      )}
      {actions}
    </Stack>
  );
}
export function AdminPanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Paper
      variant="outlined"
      component="section"
      sx={{ p: { xs: 2, sm: 3 }, borderRadius: "12px", minWidth: 0 }}
    >
      <Typography component="h2" variant="h3" sx={{ mb: 2 }}>
        {title}
      </Typography>
      {children}
    </Paper>
  );
}
