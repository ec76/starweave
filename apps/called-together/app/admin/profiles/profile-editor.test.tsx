// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { ProfileEditor } from "./profile-editor";
import type { ProfileHistory } from "../../../domain/profiles";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("retains edits locally until explicit Save and preserves them when a stale save is rejected", async () => {
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.method === "POST"
      ? Response.json(
          { error: "Profile changed. Reload before saving." },
          { status: 409 },
        )
      : Response.json({ csrfToken: "a".repeat(43) }),
  );
  vi.stubGlobal("fetch", fetcher);
  const user = userEvent.setup();
  renderWithProviders(<ProfileEditor profile={null} />);
  await user.type(
    screen.getByRole("textbox", { name: "Public display name" }),
    "Pen name",
  );
  expect(
    fetcher.mock.calls.filter(([, options]) => options?.method === "POST"),
  ).toHaveLength(0);
  await user.click(await screen.findByRole("button", { name: "Save profile" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Profile changed",
  );
  expect(
    (
      screen.getByRole("textbox", {
        name: "Public display name",
      }) as HTMLInputElement
    ).value,
  ).toBe("Pen name");
});

it("saves the selected head explicitly, confirms success, and retains inspectable earlier content", async () => {
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.method === "POST"
      ? Response.json({ saved: true })
      : Response.json({ csrfToken: "a".repeat(43) }),
  );
  vi.stubGlobal("fetch", fetcher);
  const user = userEvent.setup();
  const id = "11111111-1111-4111-8111-111111111111";
  const head = "22222222-2222-4222-8222-222222222222";
  renderWithProviders(
    <ProfileEditor
      profile={{
        id,
        latestRevisionId: head,
        approvedRevisionId: "old",
        openSubmissionId: null,
        ownerActorId: "actor-two",
        submissions: [],
        revisions: [
          {
            id: head,
            number: 2,
            displayName: "Current pen name",
            biography: "Current biography",
            photoUrl: "",
            photoAlt: "",
            affiliation: "Current group",
            savedBy: "Editor Two",
            actorId: "actor-two",
            savedAt: "2026-11-14T14:00:00.000Z",
          },
          {
            id: "old",
            number: 1,
            displayName: "Original pen name",
            biography: "Earlier biography",
            photoUrl: "https://example.invalid/old.jpg",
            photoAlt: "Earlier portrait",
            affiliation: "Earlier group",
            savedBy: "Editor One",
            actorId: "actor-one",
            savedAt: "2026-11-13T14:00:00.000Z",
          },
        ],
      }}
    />,
  );
  await user.type(
    screen.getByRole("textbox", { name: "Biography" }),
    " revised",
  );
  await user.click(screen.getByRole("button", { name: "Save profile" }));
  expect(
    (
      await screen.findByRole("link", {
        name: "Continue editing and view saved history",
      })
    ).getAttribute("href"),
  ).toBe(`/admin/profiles?profile=${id}`);
  expect(
    screen
      .getAllByRole("status")
      .map((node) => node.textContent)
      .join(" "),
  ).toContain("Profile saved");
  expect(
    screen
      .getByRole("button", { name: "Save profile" })
      .hasAttribute("disabled"),
  ).toBe(true);
  const form = fetcher.mock.calls.find(
    ([, options]) => options?.method === "POST",
  )?.[1]?.body as FormData;
  expect(form.get("profileId")).toBe(id);
  expect(form.get("expectedRevisionId")).toBe(head);
  expect(form.get("biography")).toBe("Current biography revised");
  expect(screen.getByText("Biography: Earlier biography")).toBeTruthy();
  expect(screen.getByText(/Saved by Editor One/)).toBeTruthy();
  expect(screen.getByText("Photo description: Earlier portrait")).toBeTruthy();
});

const profileId = "11111111-1111-4111-8111-111111111111";
const revision = (id: string, number: number) => ({
  id,
  number,
  displayName: `Pen name ${number}`,
  biography: "",
  photoUrl: "",
  photoAlt: "",
  affiliation: "",
  savedBy: "Writer",
  actorId: "actor",
  savedAt: "2026-12-01T10:00:00.000Z",
});
const history = (overrides: Partial<ProfileHistory>): ProfileHistory => ({
  id: profileId,
  latestRevisionId: "rev-2",
  approvedRevisionId: null,
  openSubmissionId: null,
  ownerActorId: "actor",
  revisions: [revision("rev-2", 2), revision("rev-1", 1)],
  submissions: [],
  ...overrides,
});
const stubFetch = (post: () => Response) => {
  const fetcher = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.method === "POST"
      ? post()
      : Response.json({ csrfToken: "a".repeat(43) }),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};

it("submits exactly the latest saved revision and confirms it", async () => {
  const fetcher = stubFetch(() => Response.json({ submitted: true }));
  const user = userEvent.setup();
  renderWithProviders(<ProfileEditor profile={history({})} />);
  const submit = await screen.findByRole("button", {
    name: "Submit revision 2 for review",
  });
  await vi.waitFor(() => expect(submit.hasAttribute("disabled")).toBe(false));
  await user.click(submit);
  expect(
    (await screen.findAllByRole("status")).some((node) =>
      node.textContent?.includes("Revision 2 submitted for review."),
    ),
  ).toBe(true);
  const form = fetcher.mock.calls.find(
    ([, options]) => options?.method === "POST",
  )?.[1]?.body as FormData;
  expect(Object.fromEntries(form)).toMatchObject({
    action: "submit",
    profileId,
    expectedRevisionId: "rev-2",
  });
});

it("requires saving edits before submitting", async () => {
  stubFetch(() => Response.json({ submitted: true }));
  const user = userEvent.setup();
  renderWithProviders(<ProfileEditor profile={history({})} />);
  await user.type(screen.getByRole("textbox", { name: "Affiliation" }), "x");
  expect(screen.getByText("Save your edits before submitting.")).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "Submit revision 2 for review" })
      .hasAttribute("disabled"),
  ).toBe(true);
});

it("shows reviewer feedback, keeps the returned revision inspectable and asks for a new save", () => {
  stubFetch(() => Response.json({}));
  renderWithProviders(
    <ProfileEditor
      profile={history({
        approvedRevisionId: "rev-1",
        submissions: [
          {
            id: "sub-2",
            revisionId: "rev-2",
            submittedBy: "Writer",
            submittedAt: "2026-12-01T11:00:00.000Z",
            decision: {
              outcome: "changes_requested",
              feedback: "Shorten the biography.",
              reviewedBy: "Approver One",
              decidedAt: "2026-12-01T12:00:00.000Z",
              selfReview: false,
            },
          },
        ],
      })}
    />,
  );
  expect(screen.getAllByText("Shorten the biography.").length).toBe(2);
  expect(screen.getByText("Save a new revision to resubmit.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Submit revision/ })).toBeNull();
  expect(screen.getByText("Public")).toBeTruthy();
  expect(screen.getByText("Changes requested")).toBeTruthy();
});

it("explains that a submission is awaiting review", () => {
  stubFetch(() => Response.json({}));
  renderWithProviders(
    <ProfileEditor
      profile={history({
        openSubmissionId: "sub-2",
        submissions: [
          {
            id: "sub-2",
            revisionId: "rev-2",
            submittedBy: "Writer",
            submittedAt: "2026-12-01T11:00:00.000Z",
            decision: null,
          },
        ],
      })}
    />,
  );
  expect(screen.getByText(/A revision is awaiting review/)).toBeTruthy();
  expect(screen.getByText("Awaiting review")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Submit revision/ })).toBeNull();
});
