// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import {
  csrfRefreshMs,
  csrfIssueAllowanceMs,
  csrfRequestTimeoutMs,
  csrfRetryMs,
  csrfToken,
  resetCsrfForTests,
} from "./csrf-token";
import { csrfTokenSeconds } from "../../domain/admin-auth";
import { AuthControls } from "./auth-controls";
import { ProfileReview } from "./reviews/profile-review";
import type { ProfileHistory } from "../../domain/profiles";

/**
 * Mirrors the server: every token request issues a new token and replaces the
 * cookie, so only the most recently issued token is accepted.
 */
function fakeServer() {
  let issued = 0;
  let attempts = 0;
  let cookie = "";
  let failing = false;
  let hanging = false;
  let delayMs = 0;
  const posts: string[] = [];
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (options?.method === "POST") {
      const token = String((options.body as FormData).get("csrfToken"));
      posts.push(token);
      return token === cookie
        ? Response.json({ reviewed: "approve" })
        : Response.json(
            { error: "Invalid profile request. Reload and try again." },
            { status: 403 },
          );
    }
    expect(url).toBe("/api/auth/csrf");
    if (failing) return Response.json({}, { status: 503 });
    if (hanging) {
      attempts += 1;
      // Never answers; only the client's own timeout ends the request.
      return new Promise<Response>((_, reject) =>
        options?.signal?.addEventListener("abort", () =>
          reject(new DOMException("Aborted", "AbortError")),
        ),
      );
    }
    issued += 1;
    cookie = String.fromCharCode(96 + issued).repeat(43);
    // The server's lifetime starts here, before a slow response arrives.
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    return Response.json({ csrfToken: cookie });
  });
  vi.stubGlobal("fetch", fetcher);
  return {
    fetcher,
    posts,
    issued: () => issued,
    cookie: () => cookie,
    fail: (value: boolean) => {
      failing = value;
    },
    hang: (value: boolean) => {
      hanging = value;
    },
    attempts: () => attempts,
    delay: (value: number) => {
      delayMs = value;
    },
  };
}
beforeEach(() => resetCsrfForTests());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  resetCsrfForTests();
});

it("shares one token request between components mounted together", async () => {
  const server = fakeServer();
  const [a, b] = await Promise.all([csrfToken(), csrfToken()]);
  expect(a).toBe(b);
  expect(server.issued()).toBe(1);
  expect(await csrfToken()).toBe(a);
  expect(server.issued()).toBe(1);
});

it("approves even when the page's sign-out control also needs a token", async () => {
  const server = fakeServer();
  const revision = {
    id: "rev-1",
    number: 1,
    displayName: "Name",
    biography: "",
    photoUrl: "",
    photoAlt: "",
    affiliation: "",
    savedBy: "Writer",
    actorId: "writer",
    savedAt: "2026-12-01T10:00:00.000Z",
  };
  const profile: ProfileHistory = {
    id: "profile",
    approvedRevisionId: null,
    openSubmissionId: "sub-1",
    ownerActorId: "writer",
    draft: null,
    approvedVersions: [],
    submissions: [
      {
        id: "sub-1",
        revisionId: "rev-1",
        submittedByActorId: "writer",
        submittedBy: "Writer",
        submittedAt: "2026-12-01T11:00:00.000Z",
        decision: null,
        withdrawnAt: null,
      },
    ],
    contributorActorIds: [],
    submittedRevisions: [revision],
  };
  const user = userEvent.setup();
  renderWithProviders(
    // The review form requests its token first, then the sign-out control's
    // request replaces the cookie: the order that failed on the demo.
    <>
      <ProfileReview profile={profile} selfReview={false} canDecide />
      <AuthControls action="logout" />
    </>,
  );
  const approve = screen.getByRole("button", { name: "Approve and publish" });
  await vi.waitFor(() => expect(approve.hasAttribute("disabled")).toBe(false));
  const mounted = server.cookie();
  const before = server.issued();
  await user.click(approve);
  expect((await screen.findByRole("status")).textContent).toContain(
    "Approved and published",
  );
  // The click fetched a new token and posted exactly that one.
  expect(server.issued()).toBe(before + 1);
  expect(server.posts).toEqual([server.cookie()]);
  expect(server.posts[0]).not.toBe(mounted);
});

const fields = () =>
  [
    ...document.querySelectorAll<HTMLInputElement>('input[name="csrfToken"]'),
  ].map((input) => input.value);

it("renews before the server lifetime ends and updates every subscriber", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const server = fakeServer();
  renderWithProviders(
    <>
      <AuthControls action="logout" />
      <AuthControls action="logout" />
    </>,
  );
  await vi.waitFor(() =>
    expect(fields()).toEqual([server.cookie(), server.cookie()]),
  );
  expect(server.issued()).toBe(1);
  expect(csrfRefreshMs).toBeLessThan(csrfTokenSeconds * 1000);
  await vi.advanceTimersByTimeAsync(csrfRefreshMs + 10);
  await vi.waitFor(() => expect(server.issued()).toBe(2));
  await vi.waitFor(() =>
    expect(fields()).toEqual([server.cookie(), server.cookie()]),
  );
});

it("times renewal from issuance even when a control mounts later", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const server = fakeServer();
  const first = renderWithProviders(<AuthControls action="logout" />);
  await vi.waitFor(() => expect(server.issued()).toBe(1));
  await vi.advanceTimersByTimeAsync(csrfRefreshMs - 60_000);
  first.rerender(
    <>
      <AuthControls action="logout" />
      <AuthControls action="logout" />
    </>,
  );
  await vi.waitFor(() => expect(fields()).toHaveLength(2));
  expect(server.issued()).toBe(1);
  await vi.advanceTimersByTimeAsync(60_000 + 10);
  await vi.waitFor(() => expect(server.issued()).toBe(2));
});

it("retries a failed renewal and disables forms once the token expires", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const server = fakeServer();
  renderWithProviders(<AuthControls action="logout" />);
  await vi.waitFor(() => expect(fields()).toEqual([server.cookie()]));
  server.fail(true);
  await vi.advanceTimersByTimeAsync(csrfTokenSeconds * 1000 + csrfRetryMs);
  await vi.waitFor(() => expect(fields()).toEqual([""]));
  expect(
    screen.getByRole("button", { name: /sign out/i }).hasAttribute("disabled"),
  ).toBe(true);
  server.fail(false);
  await vi.advanceTimersByTimeAsync(csrfRetryMs + 10);
  await vi.waitFor(() => expect(fields()).toEqual([server.cookie()]));
  expect(server.issued()).toBe(2);
});

it("disables forms at expiry while renewal requests hang, then recovers", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const server = fakeServer();
  const requested = Date.now();
  // The client's deadline: request time, less the issuance allowance, plus the
  // lifetime. Assertions are measured from it, not from earlier waits.
  const deadline = requested - csrfIssueAllowanceMs + csrfTokenSeconds * 1000;
  const view = renderWithProviders(<AuthControls action="logout" />);
  await vi.waitFor(() => expect(fields()).toEqual([server.cookie()]));
  // A control mounting mid-lifetime must not cancel the expiry deadline.
  await vi.advanceTimersByTimeAsync(60_000);
  view.rerender(
    <>
      <AuthControls action="logout" />
      <AuthControls action="logout" />
    </>,
  );
  await vi.waitFor(() =>
    expect(fields()).toEqual([server.cookie(), server.cookie()]),
  );
  server.hang(true);
  // Shortly before the deadline the old token is still offered.
  await vi.advanceTimersByTimeAsync(deadline - 2_000 - Date.now());
  expect(fields()).toEqual([server.cookie(), server.cookie()]);
  // Hung requests time out and retry rather than blocking renewal.
  expect(server.attempts()).toBeGreaterThan(1);
  await vi.advanceTimersByTimeAsync(deadline + 500 - Date.now());
  await vi.waitFor(() => expect(fields()).toEqual(["", ""]));
  for (const button of screen.getAllByRole("button", { name: /sign out/i }))
    expect(button.hasAttribute("disabled")).toBe(true);
  server.hang(false);
  await vi.advanceTimersByTimeAsync(csrfRequestTimeoutMs + csrfRetryMs + 10);
  await vi.waitFor(() =>
    expect(fields()).toEqual([server.cookie(), server.cookie()]),
  );
  expect(server.issued()).toBe(2);
});

it("starts the expiry clock when the token is requested, not when it arrives", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const server = fakeServer();
  server.delay(8_000);
  const requested = Date.now();
  renderWithProviders(<AuthControls action="logout" />);
  await vi.advanceTimersByTimeAsync(8_010);
  await vi.waitFor(() => expect(fields()).toEqual([server.cookie()]));
  server.delay(0);
  server.hang(true);
  // The server's deadline is 300s after it issued the token (≈ request time).
  // Margins are in seconds so real time leaking into fake timers can't flake.
  const serverDeadline = requested + csrfTokenSeconds * 1000;
  await vi.advanceTimersByTimeAsync(serverDeadline - 3_000 - Date.now());
  expect(fields()).toEqual([server.cookie()]);
  await vi.advanceTimersByTimeAsync(serverDeadline - 100 - Date.now());
  // Disabled before the server's deadline, despite the 8s response delay
  // (timing from the response would keep it enabled until ~8s later).
  await vi.waitFor(() => expect(fields()).toEqual([""]));
  expect(Date.now()).toBeLessThan(serverDeadline);
});
