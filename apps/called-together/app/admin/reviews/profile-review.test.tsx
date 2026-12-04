// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import type { ProfileHistory } from "../../../domain/profiles";
import { PendingProfiles, ProfileReview } from "./profile-review";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const revision = (id: string, number: number, displayName: string) => ({
  id,
  number,
  displayName,
  biography: `Biography ${number}`,
  photoUrl: "",
  photoAlt: "",
  affiliation: "",
  savedBy: "Writer",
  actorId: "writer-actor",
  savedAt: "2026-12-01T10:00:00.000Z",
});
const profile: ProfileHistory = {
  id: "profile",
  latestRevisionId: "rev-2",
  approvedRevisionId: "rev-1",
  openSubmissionId: "sub-2",
  ownerActorId: "writer-actor",
  revisions: [
    revision("rev-2", 2, "Submitted name"),
    revision("rev-1", 1, "Public name"),
  ],
  submissions: [
    {
      id: "sub-2",
      revisionId: "rev-2",
      submittedBy: "Writer",
      submittedAt: "2026-12-01T11:00:00.000Z",
      decision: null,
    },
  ],
};
const stubFetch = (post: () => Response) => {
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.method === "POST"
      ? post()
      : Response.json({ csrfToken: "a".repeat(43) }),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};
const posted = (fetcher: ReturnType<typeof stubFetch>) =>
  Object.fromEntries(
    fetcher.mock.calls.find(([, options]) => options?.method === "POST")?.[1]
      ?.body as FormData,
  );

it("shows the submitted snapshot beside the public profile and approves that exact revision", async () => {
  const fetcher = stubFetch(() => Response.json({ reviewed: "approve" }));
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileReview profile={profile} selfReview={false} canDecide />,
  );
  expect(
    screen.getAllByText("Public display name: Submitted name").length,
  ).toBeGreaterThan(0);
  expect(screen.getByText("Currently public: revision 1")).toBeTruthy();
  const approve = screen.getByRole("button", { name: "Approve and publish" });
  await vi.waitFor(() => expect(approve.hasAttribute("disabled")).toBe(false));
  await user.click(approve);
  expect((await screen.findByRole("status")).textContent).toContain(
    "Revision 2 approved and published.",
  );
  expect(posted(fetcher)).toMatchObject({
    action: "approve",
    profileId: "profile",
    submissionId: "sub-2",
    expectedRevisionId: "rev-2",
  });
});

it("requires feedback to request changes and keeps it when the server refuses", async () => {
  const fetcher = stubFetch(() =>
    Response.json(
      { error: "This submission is no longer awaiting review. Reload." },
      { status: 409 },
    ),
  );
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileReview profile={profile} selfReview={false} canDecide />,
  );
  const request = screen.getByRole("button", { name: "Request changes" });
  await vi.waitFor(() => expect(request.hasAttribute("disabled")).toBe(false));
  await user.click(request);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Describe the changes",
  );
  expect(
    fetcher.mock.calls.some(([, options]) => options?.method === "POST"),
  ).toBe(false);
  await user.type(
    screen.getByRole("textbox", { name: "Feedback for the writer" }),
    "Shorten it.",
  );
  await user.click(request);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "no longer awaiting review",
  );
  expect(posted(fetcher)).toMatchObject({
    action: "request_changes",
    feedback: "Shorten it.",
  });
});

it("explains self-review and hides the decision form when it is not allowed", () => {
  stubFetch(() => Response.json({}));
  renderWithProviders(
    <ProfileReview profile={profile} selfReview canDecide={false} />,
  );
  expect(screen.getByText(/Another Approver must review it/)).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Approve and publish" }),
  ).toBeNull();
});

it("lists pending profiles with links to review them", () => {
  renderWithProviders(
    <PendingProfiles
      pending={[
        {
          id: "profile",
          displayName: "Submitted name",
          submissionId: "sub-2",
          revisionId: "rev-2",
          revisionNumber: 2,
          submittedBy: "Writer",
          submittedAt: "2026-12-01T11:00:00.000Z",
          hasApprovedRevision: false,
        },
      ]}
    />,
  );
  expect(
    screen.getByRole("link", { name: "Submitted name" }).getAttribute("href"),
  ).toBe("/admin/reviews?profile=profile");
  expect(screen.getByText("First public profile.")).toBeTruthy();
});
