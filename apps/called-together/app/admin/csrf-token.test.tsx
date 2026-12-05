// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { csrfRefreshMs, csrfToken, resetCsrfForTests } from "./csrf-token";
import { AuthControls } from "./auth-controls";
import { ProfileReview } from "./reviews/profile-review";
import type { ProfileHistory } from "../../domain/profiles";

/**
 * Mirrors the server: every token request issues a new token and replaces the
 * cookie, so only the most recently issued token is accepted.
 */
function fakeServer() {
  let issued = 0;
  let cookie = "";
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
    issued += 1;
    cookie = String.fromCharCode(96 + issued).repeat(43);
    return Response.json({ csrfToken: cookie });
  });
  vi.stubGlobal("fetch", fetcher);
  return { fetcher, posts, issued: () => issued, cookie: () => cookie };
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
    latestRevisionId: "rev-1",
    approvedRevisionId: null,
    openSubmissionId: "sub-1",
    ownerActorId: "writer",
    revisions: [revision],
    submissions: [
      {
        id: "sub-1",
        revisionId: "rev-1",
        submittedBy: "Writer",
        submittedAt: "2026-12-01T11:00:00.000Z",
        decision: null,
      },
    ],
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
  await user.click(approve);
  expect((await screen.findByRole("status")).textContent).toContain(
    "approved and published",
  );
  expect(server.posts).toEqual([server.cookie()]);
});

it("refreshes the shared token before the cookie expires and tells every subscriber", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const server = fakeServer();
  renderWithProviders(<AuthControls action="logout" />);
  await vi.waitFor(() => expect(server.issued()).toBe(1));
  const field = () =>
    document.querySelector<HTMLInputElement>('input[name="csrfToken"]')!.value;
  await vi.waitFor(() => expect(field()).toBe(server.cookie()));
  await vi.advanceTimersByTimeAsync(csrfRefreshMs + 10);
  await vi.waitFor(() => expect(server.issued()).toBe(2));
  await vi.waitFor(() => expect(field()).toBe(server.cookie()));
});
