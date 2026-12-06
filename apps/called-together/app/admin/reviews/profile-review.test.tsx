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
const approved = (id: string, number: number, displayName: string) => ({
  ...revision(id, number, displayName),
  approvedBy: "Approver One",
  approvedAt: "2026-11-30T10:00:00.000Z",
});
const profile: ProfileHistory = {
  id: "profile",
  approvedRevisionId: "rev-1",
  openSubmissionId: "sub-2",
  ownerActorId: "writer-actor",
  draft: null,
  approvedVersions: [approved("rev-1", 1, "Public name")],
  submissions: [
    {
      id: "sub-2",
      revisionId: "rev-2",
      submittedByActorId: "writer-actor",
      submittedBy: "Writer",
      submittedAt: "2026-12-01T11:00:00.000Z",
      decision: null,
      withdrawnAt: null,
    },
  ],
  contributorActorIds: [],
  submittedRevisions: [revision("rev-2", 2, "Submitted name")],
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
  expect(screen.getByText("Currently public")).toBeTruthy();
  expect(screen.getByText("Public display name: Public name")).toBeTruthy();
  const approve = screen.getByRole("button", { name: "Approve and publish" });
  await vi.waitFor(() => expect(approve.hasAttribute("disabled")).toBe(false));
  await user.click(approve);
  expect((await screen.findByRole("status")).textContent).toContain(
    "Approved and published.",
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

it("lists pending and reviewed profiles with links to their history", () => {
  renderWithProviders(
    <PendingProfiles
      queue={{
        pending: [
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
        ],
        page: 1,
        hasMore: false,
        reviewed: [
          {
            decisionId: "decision-1",
            id: "reviewed",
            displayName: "Reviewed name",
            revisionNumber: 1,
            outcome: "changes_requested",
            reviewedBy: "Approver One",
            decidedAt: "2026-12-01T12:00:00.000Z",
            selfReview: false,
          },
        ],
      }}
    />,
  );
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Profile reviews",
  );
  expect(
    screen.getByRole("link", { name: "Submitted name" }).getAttribute("href"),
  ).toBe("/admin/reviews?profile=profile");
  expect(
    screen.getByRole("link", { name: "Reviewed name" }).getAttribute("href"),
  ).toBe("/admin/reviews?profile=reviewed");
  expect(
    screen.getByText(/Latest decision: changes requested by Approver One/),
  ).toBeTruthy();
  expect(
    screen.queryByRole("navigation", { name: "Reviewed profile pages" }),
  ).toBeNull();
  expect(screen.getByText("First public profile.")).toBeTruthy();
});

it("keeps a completed review inspectable without a decision form", () => {
  stubFetch(() => Response.json({}));
  renderWithProviders(
    <ProfileReview
      profile={{
        ...profile,
        openSubmissionId: null,
        approvedRevisionId: "rev-2",
        approvedVersions: [approved("rev-2", 2, "Submitted name")],
        submissions: [
          {
            ...profile.submissions[0]!,
            decision: {
              outcome: "approved",
              feedback: "Looks right.",
              reviewedBy: "Approver One",
              decidedAt: "2026-12-01T12:00:00.000Z",
              selfReview: false,
            },
          },
        ],
      }}
      selfReview={false}
      canDecide
    />,
  );
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Review history: Submitted name",
  );
  expect(screen.getByText("Looks right.")).toBeTruthy();
  expect(screen.getByText("Biography: Biography 2")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Approve and publish" }),
  ).toBeNull();
});

it("pages through every reviewed profile", () => {
  renderWithProviders(
    <PendingProfiles
      queue={{ pending: [], reviewed: [], page: 2, hasMore: true }}
    />,
  );
  const pages = screen.getByRole("navigation", {
    name: "Reviewed profile pages",
  });
  expect(
    screen.getByRole("link", { name: "Newer reviews" }).getAttribute("href"),
  ).toBe("/admin/reviews?page=1");
  expect(
    screen.getByRole("link", { name: "Older reviews" }).getAttribute("href"),
  ).toBe("/admin/reviews?page=3");
  expect(pages).toBeTruthy();
  expect(screen.getByText("No reviewed profiles on this page.")).toBeTruthy();
});
