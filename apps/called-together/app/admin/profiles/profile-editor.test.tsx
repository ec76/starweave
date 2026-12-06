// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { ProfileWorkspace } from "./profile-workspace";
import type {
  ApprovedVersion,
  ProfileDraft,
  ProfileHistory,
} from "../../../domain/profiles";
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockReset();
});

const profileId = "11111111-1111-4111-8111-111111111111";
const token = (n: number) =>
  `0x${n.toString(16).padStart(16, "0")}` as ProfileDraft["rowVersion"];
const content = {
  displayName: "Pen name",
  biography: "Draft biography",
  photoUrl: "",
  photoAlt: "",
  affiliation: "",
};
const approved: ApprovedVersion = {
  ...content,
  id: "rev-1",
  number: 1,
  biography: "Approved biography",
  savedBy: "Writer",
  savedAt: "2026-12-01T10:00:00.000Z",
  actorId: "actor",
  approvedBy: "Approver One",
  approvedAt: "2026-12-01T12:00:00.000Z",
};
const history = (
  draft: Partial<ProfileDraft> = {},
  overrides: Partial<ProfileHistory> = {},
): ProfileHistory => ({
  id: profileId,
  approvedRevisionId: approved.id,
  openSubmissionId: null,
  ownerActorId: "actor",
  draft: {
    ...content,
    status: "editing",
    rowVersion: token(1),
    updatedAt: "2026-12-02T10:00:00.000Z",
    ...draft,
  },
  approvedVersions: [approved],
  submissions: [],
  contributorActorIds: [],
  submittedRevisions: [],
  ...overrides,
});

/** Answers each profile action in turn; records what was posted. */
const stubServer = (answer: (form: FormData) => Response) => {
  const posts: FormData[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, options?: RequestInit) => {
      if (options?.method !== "POST")
        return Response.json({ csrfToken: "a".repeat(43) });
      posts.push(options.body as FormData);
      return answer(options.body as FormData);
    }),
  );
  return posts;
};
const saved = (n: number) =>
  Response.json({ saved: true, profileId, rowVersion: token(n) });
const field = (name: string) =>
  screen.getByRole("textbox", { name }) as HTMLInputElement;
const submitButton = () =>
  screen.getByRole("button", { name: "Submit for review" });

it("autosaves the draft with its token, with no Save button, and chains the next token", async () => {
  const posts = stubServer(() => saved(posts.length + 1));
  const user = userEvent.setup();
  renderWithProviders(<ProfileWorkspace profile={history()} />);
  expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
  await vi.waitFor(() => expect(field("Biography").disabled).toBe(false));
  await user.type(field("Biography"), " one");
  await user.tab(); // Leaving the field saves at once.
  await vi.waitFor(() => expect(posts).toHaveLength(1));
  expect(Object.fromEntries(posts[0]!)).toMatchObject({
    action: "autosave",
    profileId,
    expectedRowVersion: token(1),
    biography: "Draft biography one",
  });
  expect(await screen.findByText(/^Saved/)).toBeTruthy();
  await user.type(field("Biography"), " two");
  await user.tab();
  await vi.waitFor(() => expect(posts).toHaveLength(2));
  expect(posts[1]!.get("expectedRowVersion")).toBe(token(2));
});

it("reports a submitted draft as withdrawn only after the edit is saved", async () => {
  let release!: () => void;
  const answered = new Promise<void>((resolve) => (release = resolve));
  stubServer(() => answered.then(() => saved(2)) as unknown as Response);
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileWorkspace profile={history({ status: "submitted" })} />,
  );
  expect(screen.getByText("Submitted for review")).toBeTruthy();
  expect(submitButton().hasAttribute("disabled")).toBe(true);
  await vi.waitFor(() => expect(field("Biography").disabled).toBe(false));
  await user.type(field("Biography"), "!");
  await user.tab(); // The save is sent but not yet confirmed.
  expect(screen.getByText("Submitted for review")).toBeTruthy();
  expect(screen.getByText(/will withdraw the submission/)).toBeTruthy();
  release();
  expect(await screen.findByText("Editing")).toBeTruthy();
  expect(screen.getByText(/Your edit withdrew the submission/)).toBeTruthy();
  // Screen readers hear the Draft Status change in the live region.
  expect(screen.getByRole("status").textContent).toContain(
    "Draft status: Editing",
  );
});

it("asks for a reload when the server refuses a stale submit", async () => {
  stubServer((form) =>
    form.get("action") === "submit"
      ? Response.json(
          { error: "Profile changed. Reload before submitting." },
          { status: 409 },
        )
      : saved(2),
  );
  const user = userEvent.setup();
  renderWithProviders(<ProfileWorkspace profile={history()} />);
  await vi.waitFor(() => expect(field("Biography").disabled).toBe(false));
  await user.click(submitButton());
  const alert = await screen.findByRole("alert");
  expect(within(alert).getByRole("button", { name: "Reload" })).toBeTruthy();
  expect(field("Biography").disabled).toBe(true);
});

it("stops on a stale token, keeps the typed text and asks for a reload", async () => {
  stubServer(() =>
    Response.json(
      { error: "Profile changed in another tab. Reload before editing." },
      { status: 409 },
    ),
  );
  const user = userEvent.setup();
  renderWithProviders(<ProfileWorkspace profile={history()} />);
  await vi.waitFor(() => expect(field("Biography").disabled).toBe(false));
  await user.type(field("Biography"), " mine");
  await user.tab();
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("another tab");
  expect(within(alert).getByRole("button", { name: "Reload" })).toBeTruthy();
  expect(field("Biography").value).toBe("Draft biography mine");
  expect(field("Biography").disabled).toBe(true);
});

it("saves pending edits before submitting, then submits with the newest token", async () => {
  const posts = stubServer((form) =>
    form.get("action") === "submit"
      ? Response.json({
          submitted: true,
          submissionId: "sub",
          rowVersion: token(3),
        })
      : saved(2),
  );
  const user = userEvent.setup();
  renderWithProviders(<ProfileWorkspace profile={history()} />);
  await vi.waitFor(() => expect(field("Biography").disabled).toBe(false));
  await user.type(field("Biography"), " final");
  await user.click(submitButton());
  await vi.waitFor(() => expect(posts).toHaveLength(2));
  expect(posts.map((form) => form.get("action"))).toEqual([
    "autosave",
    "submit",
  ]);
  expect(posts[1]!.get("expectedRowVersion")).toBe(token(2));
  expect(
    await screen.findByText(/Submitted for review\. Editing/),
  ).toBeTruthy();
  expect(refresh).toHaveBeenCalledOnce();
});

it("explains why the draft cannot be submitted yet", async () => {
  stubServer(() => saved(2));
  renderWithProviders(
    <ProfileWorkspace profile={history({ biography: approved.biography })} />,
  );
  // Same content as the public version.
  expect(screen.getByText(/nothing to submit/)).toBeTruthy();
  expect(submitButton().hasAttribute("disabled")).toBe(true);
  cleanup();
  renderWithProviders(<ProfileWorkspace profile={null} />);
  expect(screen.getByText("Add a public display name.")).toBeTruthy();
});

it("shows the reviewer's feedback while changes are requested", () => {
  stubServer(() => saved(2));
  renderWithProviders(
    <ProfileWorkspace
      profile={history(
        { status: "changes_requested" },
        {
          submissions: [
            {
              id: "sub",
              revisionId: "rev-2",
              submittedByActorId: "actor",
              submittedBy: "Writer",
              submittedAt: "2026-12-02T11:00:00.000Z",
              decision: {
                outcome: "changes_requested",
                feedback: "Shorten the biography.",
                reviewedBy: "Approver One",
                decidedAt: "2026-12-02T12:00:00.000Z",
                selfReview: false,
              },
              withdrawnAt: null,
            },
          ],
        },
      )}
    />,
  );
  expect(screen.getByText("Changes requested")).toBeTruthy();
  expect(screen.getByText("Shorten the biography.")).toBeTruthy();
});

it("lists approved versions in a dialog and copies one into the draft", async () => {
  const posts = stubServer(() =>
    Response.json({ copied: true, rowVersion: token(2) }),
  );
  const user = userEvent.setup();
  renderWithProviders(<ProfileWorkspace profile={history()} />);
  const open = screen.getByRole("button", { name: "Approved versions (1)" });
  await vi.waitFor(() => expect(open.hasAttribute("disabled")).toBe(false));
  await user.click(open);
  const dialog = await screen.findByRole("dialog", {
    name: "Approved versions",
  });
  const copy = within(dialog).getByRole("button", { name: "Copy into draft" });
  expect(copy.hasAttribute("disabled")).toBe(true);
  await user.click(within(dialog).getByText(/Approved by Approver One/));
  expect(
    within(dialog).getByText("Biography: Approved biography"),
  ).toBeTruthy();
  await user.click(copy);
  await vi.waitFor(() => expect(posts).toHaveLength(1));
  expect(Object.fromEntries(posts[0]!)).toMatchObject({
    action: "copy_to_draft",
    profileId,
    revisionId: approved.id,
    expectedRowVersion: token(1),
  });
  expect(await screen.findByText(/copied into your draft/)).toBeTruthy();
  // The dialog closes; the page is queryable again after its transition.
  await vi.waitFor(() =>
    expect(field("Biography").value).toBe("Approved biography"),
  );
  expect(refresh).toHaveBeenCalledOnce();
});
