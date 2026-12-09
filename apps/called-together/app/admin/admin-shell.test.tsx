// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "../theme-provider";
import { AdminShell, AdminPageHeader } from "./admin-shell";
import { DashboardView } from "./dashboard-view";
import { AccountsView } from "./accounts/accounts-view";
import { AccountManagement, AdminLanding } from "./admin-views";
import type { AdminSession } from "../../domain/admin-auth";
import { noAttention } from "../../domain/admin-attention";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("uses semantic slash breadcrumbs for page context without a corrupted separator", () => {
  render(
    <ThemeProvider>
      <AdminShell
        section="dashboard"
        roles={["Writer"]}
        accountName="Wren Writer"
        attention={noAttention}
      >
        {null}
      </AdminShell>
    </ThemeProvider>,
  );
  const context = screen.getByRole("navigation", { name: "Page context" });
  expect(
    within(context)
      .getByRole("link", { name: "Called Together" })
      .getAttribute("href"),
  ).toBe("/");
  expect(
    within(context).getByText("Dashboard").getAttribute("aria-current"),
  ).toBe("page");
  expect(context.textContent).toContain("/");
  expect(context.textContent).not.toContain("?");
});
it("opens mobile navigation, marks the current page and restores focus on Escape", async () => {
  const user = userEvent.setup();
  render(
    <ThemeProvider>
      <AdminShell
        section="accounts"
        roles={["Administrator"]}
        accountName="Ada Admin"
        actions={<button type="button">Sign out</button>}
        attention={noAttention}
      >
        <AdminPageHeader title="Accounts" />
      </AdminShell>
    </ThemeProvider>,
  );
  const button = screen.getByRole("button", { name: "Menu" });
  await user.click(button);
  const nav = await screen.findByRole("navigation", {
    name: "Mobile administration",
  });
  expect(
    within(nav)
      .getByRole("link", { name: "Accounts" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(within(nav).queryByRole("link", { name: "Articles" })).toBeNull();
  // The drawer keeps the homepage link the narrow breadcrumb hides (#68).
  expect(
    within(nav)
      .getByRole("link", { name: "Called Together home" })
      .getAttribute("href"),
  ).toBe("/");
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(
      screen.queryByRole("navigation", { name: "Mobile administration" }),
    ).toBeNull(),
  );
  await waitFor(() => expect(document.activeElement).toBe(button));
});
it("gives a Writer a dashboard without administrative links or account metrics", () => {
  render(
    <ThemeProvider>
      <AdminShell
        section="dashboard"
        roles={["Writer"]}
        accountName="Wren Writer"
        attention={noAttention}
      >
        <DashboardView administrator={false} />
      </AdminShell>
    </ThemeProvider>,
  );
  expect(screen.queryByRole("link", { name: "Accounts" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Activity" })).toBeNull();
  expect(screen.queryByText("Accounts now")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Articles" }).getAttribute("href"),
  ).toBe("/admin/articles");
});
it("submits filters as GET URL state, retains selection and exposes only working page links", () => {
  render(
    <ThemeProvider>
      <AccountsView
        filter={{ q: "Example", status: "pending", role: "Writer", page: 2 }}
        count={0}
        previous="/admin/accounts?q=Example&status=pending&role=Writer&page=1"
        next={null}
      >
        {null}
      </AccountsView>
    </ThemeProvider>,
  );
  const field = screen.getByRole("textbox", {
    name: "Name or email",
  }) as HTMLInputElement;
  expect(field.value).toBe("Example");
  expect(field.form?.method).toBe("get");
  expect(new URL(field.form!.action).pathname).toBe("/admin/accounts");
  expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe(
    "pending",
  );
  expect(
    screen.getByRole("link", { name: "Previous page" }).getAttribute("href"),
  ).toContain("role=Writer&page=1");
  expect(screen.queryByRole("link", { name: "Next page" })).toBeNull();
  expect(screen.getByText(/No matching accounts/)).toBeTruthy();
});

it("keeps result status consistent and binds native security forms to their own account", () => {
  const accounts = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Example ^ Name",
      email: "fixture@example.invalid",
      disabled: true,
      activatedAt: "2026-11-12T12:00:00.000Z",
      roles: ["Writer" as const],
    },
  ];
  render(
    <ThemeProvider>
      <AccountManagement accounts={accounts} csrfToken="" />
    </ThemeProvider>,
  );
  const row = within(
    screen.getByRole("list", { name: "Matching accounts" }),
  ).getByRole("listitem");
  expect(within(row).getByText("Status: Disabled")).toBeTruthy();
  expect(within(row).queryByText("Status: Active")).toBeNull();
  expect(
    within(row).getByRole("button", {
      name: "Disable account",
      description:
        "This person will be signed out on every device and cannot sign in until another Administrator re-enables the account.",
    }),
  ).toBeTruthy();
  expect(
    within(row).getByRole("heading", { name: "Example ^ Name" }),
  ).toBeTruthy();
  const target = row.querySelector(
    'input[name="targetId"]',
  ) as HTMLInputElement;
  expect(target.value).toBe(accounts[0]!.id);
  expect(target.form!.getAttribute("action")).toBe("/api/admin/accounts");
  for (const button of within(row).getAllByRole("button", {
    name: /Revoke sessions|Enable account|Disable account/,
  }))
    expect((button as HTMLButtonElement).disabled).toBe(true);
});
it("edits the signed-in account's roles together and keeps the warning in the dialog", async () => {
  const user = userEvent.setup();
  const save = vi.fn(async (_url: string, _request: RequestInit) =>
    Response.json({ error: "The assigned roles changed." }, { status: 409 }),
  );
  vi.stubGlobal("fetch", save);
  const account = {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Ada Admin",
    email: "ada@example.invalid",
    disabled: false,
    roles: ["Administrator" as const],
  };
  render(
    <ThemeProvider>
      <AccountManagement
        accounts={[account]}
        csrfToken="test-token"
        signedInUserId={account.id}
      />
    </ThemeProvider>,
  );
  expect(
    screen.getByRole("textbox", { name: "Assigned roles" }),
  ).toHaveProperty("value", "Administrator");
  await user.click(screen.getByRole("button", { name: "Edit roles" }));
  const dialog = within(
    screen.getByRole("dialog", {
      name: "Edit roles for Ada Admin",
      description: /Saving changes will sign you out on every device/,
    }),
  );
  const apply = dialog.getByRole("button", {
    name: "Save roles",
  }) as HTMLButtonElement;
  expect(apply.disabled).toBe(true);
  const admin = dialog.getByRole("checkbox", {
    name: "Administrator",
  }) as HTMLInputElement;
  expect(admin.checked).toBe(true);
  await user.click(admin);
  await user.click(dialog.getByRole("checkbox", { name: "Writer" }));
  await user.click(dialog.getByRole("checkbox", { name: "Approver" }));
  await user.click(apply);
  expect(await dialog.findByRole("alert")).toHaveProperty(
    "textContent",
    "The assigned roles changed.",
  );
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]?.[0]).toBe("/api/admin/accounts");
  const form = save.mock.calls[0]?.[1].body as FormData;
  expect(form.get("action")).toBe("set_roles");
  expect(form.get("targetId")).toBe(account.id);
  expect(form.getAll("expectedRoles")).toEqual(["Administrator"]);
  expect(form.getAll("roles")).toEqual(["Writer", "Approver"]);
  await user.click(dialog.getByRole("button", { name: "Cancel" }));
  await user.click(await screen.findByRole("button", { name: "Edit roles" }));
  expect(
    (
      within(screen.getByRole("dialog")).getByRole("checkbox", {
        name: "Administrator",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
});

it.each([
  [["Approver"], true],
  [["Writer"], false],
  [["Administrator"], false],
] as const)("shows Profile reviews only to Approvers: %j", (roles, shown) => {
  render(
    <ThemeProvider>
      <AdminShell
        section="dashboard"
        roles={roles}
        accountName="Ada Admin"
        attention={noAttention}
      >
        {null}
      </AdminShell>
    </ThemeProvider>,
  );
  expect(
    screen.queryAllByRole("link", { name: "Profile reviews" }).length > 0,
  ).toBe(shown);
});

it("puts the account name and actions in an Account menu for narrow screens", async () => {
  const user = userEvent.setup();
  render(
    <ThemeProvider>
      <AdminShell
        section="profiles"
        roles={["Writer"]}
        accountName="Ada Admin"
        actions={<button type="button">Sign out</button>}
        attention={noAttention}
      >
        {null}
      </AdminShell>
    </ThemeProvider>,
  );
  // One breadcrumb at every width: home, dashboard, current page (#68).
  expect(
    screen.getAllByRole("navigation", { name: /context|Breadcrumb/ }),
  ).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "Account" }));
  const menu = await screen.findByRole("dialog", { name: "Account" });
  expect(within(menu).getByText("Signed in as Ada Admin")).toBeTruthy();
  expect(within(menu).getByRole("button", { name: "Sign out" })).toBeTruthy();
});

it("names the signed-in account in the Dashboard's Account menu", async () => {
  const user = userEvent.setup();
  const session = {
    roles: ["Writer"],
    identity: { displayName: "Wren Writer" },
  } as unknown as AdminSession;
  render(
    <ThemeProvider>
      <AdminLanding session={session} attention={noAttention}>
        <button type="button">Sign out</button>
      </AdminLanding>
    </ThemeProvider>,
  );
  await user.click(screen.getByRole("button", { name: "Account" }));
  const menu = await screen.findByRole("dialog", { name: "Account" });
  expect(within(menu).getByText("Signed in as Wren Writer")).toBeTruthy();
});

it("names what needs attention in the navigation links, not by colour alone", () => {
  render(
    <ThemeProvider>
      <AdminShell
        section="dashboard"
        roles={["Writer", "Approver"]}
        accountName="Ada Admin"
        attention={{
          changesRequested: true,
          profileReviews: 3,
          articleReviews: 2,
        }}
      >
        {null}
      </AdminShell>
    </ThemeProvider>,
  );
  const nav = screen.getByRole("navigation", { name: "Administration" });
  expect(
    within(nav).getByRole("link", {
      name: "Author profiles, changes requested",
    }),
  ).toBeTruthy();
  expect(
    within(nav).getByRole("link", { name: "Profile reviews, 3 awaiting" }),
  ).toBeTruthy();
  expect(
    within(nav).getByRole("link", { name: "Article reviews, 2 awaiting" }),
  ).toBeTruthy();
});

it("keeps plain link names when nothing needs attention", () => {
  render(
    <ThemeProvider>
      <AdminShell
        section="dashboard"
        roles={["Writer", "Approver"]}
        accountName="Ada Admin"
        attention={{
          changesRequested: false,
          profileReviews: 0,
          articleReviews: 0,
        }}
      >
        {null}
      </AdminShell>
    </ThemeProvider>,
  );
  const nav = screen.getByRole("navigation", { name: "Administration" });
  expect(
    within(nav).getByRole("link", { name: "Author profiles" }),
  ).toBeTruthy();
  expect(
    within(nav).getByRole("link", { name: "Profile reviews" }),
  ).toBeTruthy();
  expect(
    within(nav).getByRole("link", { name: "Article reviews" }),
  ).toBeTruthy();
});
