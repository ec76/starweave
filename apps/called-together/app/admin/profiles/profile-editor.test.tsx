// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@repo/ui/test/render-with-providers";
import { ProfileWorkspace } from "./profile-workspace";
import type {
  ApprovedVersion,
  ProfileDraft,
  ProfileHistory,
} from "../../../domain/profiles";
const refresh = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
const url = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push }),
  useSearchParams: () => new URLSearchParams(url.search),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockReset();
  push.mockReset();
  url.search = "";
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

// #84: the author picker, for an Administrator who is also a Writer.
const guestId = "22222222-2222-4222-8222-222222222222";
const searchPage = {
  authors: [
    {
      id: guestId,
      displayName: "Guest Zeta",
      guest: true,
      own: false,
      affiliation: "Fictional college",
    },
    {
      id: profileId,
      displayName: "Pen name",
      guest: false,
      own: true,
      affiliation: "",
    },
  ],
  hasMore: false,
};
/** Answers author searches; records each search's query string. */
const stubSearch = (
  answer: (params: URLSearchParams) => unknown = () => searchPage,
) => {
  const searches: URLSearchParams[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const parsed = new URL(url, "https://example.invalid");
      if (parsed.pathname !== "/api/admin/profiles")
        return Response.json({ csrfToken: "a".repeat(43) });
      searches.push(parsed.searchParams);
      return Response.json(answer(parsed.searchParams));
    }),
  );
  return searches;
};
const picker = () => screen.getByRole("combobox", { name: "Find an author" });

it("shows the open profile in the picker with (me), and lists Guest and own options", async () => {
  const searches = stubSearch();
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileWorkspace profile={history()} actorId="actor" canPickAuthor />,
  );
  expect(
    screen.getByRole("heading", { level: 1, name: "Author profile: Pen name" }),
  ).toBeTruthy();
  expect((picker() as HTMLInputElement).value).toBe("Pen name (me)");
  await user.click(picker());
  const listbox = await screen.findByRole("listbox");
  const guest = await within(listbox).findByRole("option", {
    name: /Guest Zeta/,
  });
  expect(within(guest).getByText("Guest")).toBeTruthy();
  expect(within(guest).getByText("Fictional college")).toBeTruthy();
  expect(
    within(listbox).getByRole("option", { name: /Pen name \(me\)/ }),
  ).toBeTruthy();
  // Opening with no typed text lists the first page of every Author.
  expect(searches[0]?.get("q")).toBe("");
  expect(searches[0]?.get("page")).toBe("1");
});

it("searches as the administrator types and opens the chosen profile by ?profile", async () => {
  const searches = stubSearch();
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileWorkspace profile={history()} actorId="actor" canPickAuthor />,
  );
  await user.clear(picker());
  await user.type(picker(), "zeta");
  await vi.waitFor(() => expect(searches.at(-1)?.get("q")).toBe("zeta"));
  await user.click(await screen.findByRole("option", { name: /Guest Zeta/ }));
  expect(push).toHaveBeenCalledWith(`/admin/profiles?profile=${guestId}`);
});

it("marks a Guest Author's heading with the Guest chip", () => {
  stubSearch();
  renderWithProviders(
    <ProfileWorkspace
      profile={history({}, { ownerActorId: null })}
      actorId="actor"
      canPickAuthor
    />,
  );
  const heading = screen.getByRole("heading", { level: 1 });
  expect(heading.textContent).toContain("Author profile: Pen name");
  expect(within(heading).getByText("Guest")).toBeTruthy();
});

it("shows a Writer alone their heading and editor with no picker", () => {
  stubSearch();
  renderWithProviders(<ProfileWorkspace profile={history()} actorId="actor" />);
  expect(
    screen.getByRole("heading", { level: 1, name: "Author profile: Pen name" }),
  ).toBeTruthy();
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(screen.queryByRole("button", { name: "Add author" })).toBeNull();
});

it("loads the next page at the end of the list, keeping the first page", async () => {
  const searches = stubSearch((params) =>
    params.get("page") === "1"
      ? { authors: searchPage.authors.slice(0, 1), hasMore: true }
      : { authors: searchPage.authors.slice(1), hasMore: false },
  );
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileWorkspace profile={history()} actorId="actor" canPickAuthor />,
  );
  await user.click(picker());
  const listbox = await screen.findByRole("listbox");
  await within(listbox).findByRole("option", { name: /Guest Zeta/ });
  fireEvent.scroll(listbox);
  await within(listbox).findByRole("option", { name: /Pen name \(me\)/ });
  expect(
    within(listbox).getByRole("option", { name: /Guest Zeta/ }),
  ).toBeTruthy();
  expect(searches.map((params) => params.get("page"))).toEqual(["1", "2"]);
});

it("starts a fresh search from no text each time the picker opens", async () => {
  const searches = stubSearch();
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileWorkspace profile={history()} actorId="actor" canPickAuthor />,
  );
  await user.click(picker());
  await user.keyboard("zeta");
  await vi.waitFor(() => expect(searches.at(-1)?.get("q")).toBe("zeta"));
  await user.keyboard("{Escape}");
  await user.click(document.body);
  // Closed, the box names the open profile again.
  expect((picker() as HTMLInputElement).value).toBe("Pen name (me)");
  await user.click(picker());
  await vi.waitFor(() => expect(searches.at(-1)?.get("q")).toBe(""));
});

it("hides the previous text's matches while a new search runs, and shows its failure", async () => {
  let fail = false;
  stubSearch((params) => {
    if (params.get("q") === "zeta" && fail) throw new Error("offline");
    return searchPage;
  });
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileWorkspace profile={history()} actorId="actor" canPickAuthor />,
  );
  await user.click(picker());
  await screen.findByRole("option", { name: /Guest Zeta/ });
  fail = true;
  await user.keyboard("zeta");
  expect(screen.queryByRole("option")).toBeNull();
  expect(
    await screen.findByText("Search unavailable. Try again."),
  ).toBeTruthy();
  expect(screen.queryByRole("option")).toBeNull();
});

it("writes ?profile when choosing your own profile from the default page", async () => {
  stubSearch();
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileWorkspace profile={history()} actorId="actor" canPickAuthor />,
  );
  await user.click(picker());
  await user.click(
    await screen.findByRole("option", { name: /Pen name \(me\)/ }),
  );
  expect(push).toHaveBeenCalledWith(`/admin/profiles?profile=${profileId}`);
  // Already at that URL: choosing it again does not add a history entry.
  push.mockReset();
  cleanup();
  url.search = `?profile=${profileId}`;
  renderWithProviders(
    <ProfileWorkspace profile={history()} actorId="actor" canPickAuthor />,
  );
  await user.click(picker());
  await user.click(
    await screen.findByRole("option", { name: /Pen name \(me\)/ }),
  );
  expect(push).not.toHaveBeenCalled();
});

it("names an Author whose Draft name is blank by their Published name", () => {
  stubSearch();
  renderWithProviders(
    <ProfileWorkspace
      profile={history({ displayName: "" })}
      actorId="actor"
      canPickAuthor
    />,
  );
  expect(
    screen.getByRole("heading", { level: 1, name: "Author profile: Pen name" }),
  ).toBeTruthy();
  expect((picker() as HTMLInputElement).value).toBe("Pen name (me)");
});

const nameTaken = () =>
  Response.json(
    { error: "Another author already uses this name.", field: "displayName" },
    { status: 400 },
  );

it("shows a taken name on the Name field and 'Not saved', keeps the edits and saves them once the name changes", async () => {
  const posts = stubServer((form) =>
    form.get("displayName") === "Jane Doe" ? nameTaken() : saved(2),
  );
  const user = userEvent.setup();
  renderWithProviders(<ProfileWorkspace profile={history()} />);
  await vi.waitFor(() => expect(field("Biography").disabled).toBe(false));
  await user.clear(field("Public display name"));
  await user.type(field("Public display name"), "Jane Doe");
  await user.type(field("Biography"), " kept");
  await user.tab();
  expect(await screen.findByText("Not saved")).toBeTruthy();
  expect(field("Public display name").getAttribute("aria-invalid")).toBe(
    "true",
  );
  expect(
    screen.getByText("Another author already uses this name."),
  ).toBeTruthy();
  expect(field("Biography").value).toBe("Draft biography kept");
  await user.type(field("Public display name"), " Smith");
  await user.tab();
  expect(await screen.findByText(/^Saved/)).toBeTruthy();
  expect(Object.fromEntries(posts.at(-1)!)).toMatchObject({
    displayName: "Jane Doe Smith",
    biography: "Draft biography kept",
    expectedRowVersion: token(1),
  });
  expect(
    screen.queryByText("Another author already uses this name."),
  ).toBeNull();
});

it("puts a submit refused for a taken name on the Name field", async () => {
  stubServer((form) =>
    form.get("action") === "submit" ? nameTaken() : saved(2),
  );
  const user = userEvent.setup();
  renderWithProviders(<ProfileWorkspace profile={history()} />);
  await vi.waitFor(() =>
    expect(submitButton()).toHaveProperty("disabled", false),
  );
  await user.click(submitButton());
  expect(
    await screen.findByText("Another author already uses this name."),
  ).toBeTruthy();
  expect(field("Public display name").getAttribute("aria-invalid")).toBe(
    "true",
  );
  expect(screen.queryByRole("alert")).toBeNull();
});

it("copies an approved version over a refused name, clearing the name error", async () => {
  const posts = stubServer((form) =>
    form.get("action") === "copy_to_draft"
      ? Response.json({ copied: true, rowVersion: token(2) })
      : nameTaken(),
  );
  const user = userEvent.setup();
  renderWithProviders(<ProfileWorkspace profile={history()} />);
  await vi.waitFor(() => expect(field("Biography").disabled).toBe(false));
  await user.clear(field("Public display name"));
  await user.type(field("Public display name"), "Jane Doe");
  await user.tab();
  expect(await screen.findByText("Not saved")).toBeTruthy();
  await user.click(
    screen.getByRole("button", { name: "Approved versions (1)" }),
  );
  const dialog = await screen.findByRole("dialog", {
    name: "Approved versions",
  });
  await user.click(within(dialog).getByText(/Approved by Approver One/));
  await user.click(
    within(dialog).getByRole("button", { name: "Copy into draft" }),
  );
  expect(await screen.findByText(/copied into your draft/)).toBeTruthy();
  expect(posts.at(-1)!.get("expectedRowVersion")).toBe(token(1));
  await vi.waitFor(() =>
    expect(field("Public display name").value).toBe("Pen name"),
  );
  expect(field("Public display name").getAttribute("aria-invalid")).toBe(
    "false",
  );
  expect(screen.queryByText("Not saved")).toBeNull();
});

// #86 Add author: a Guest Author, beside the picker.
const addButton = () => screen.getByRole("button", { name: "Add author" });
const addDialog = () => screen.getByRole("dialog", { name: "Add author" });
const dialogName = () =>
  within(addDialog()).getByRole("textbox", {
    name: /^Name/,
  }) as HTMLInputElement;

it("adds a Guest Author from the dialog and opens their profile by ?profile", async () => {
  const posts = stubServer(() =>
    Response.json({ added: true, profileId: guestId }),
  );
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileWorkspace profile={history()} actorId="actor" canPickAuthor />,
  );
  await user.click(addButton());
  await user.type(dialogName(), "Grace Okafor");
  await user.click(
    within(addDialog()).getByRole("button", { name: "Add author" }),
  );
  await vi.waitFor(() =>
    expect(push).toHaveBeenCalledWith(`/admin/profiles?profile=${guestId}`),
  );
  expect(Object.fromEntries(posts.at(-1)!)).toMatchObject({
    action: "add_author",
    displayName: "Grace Okafor",
  });
  await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("keeps the typed name and shows a taken name on the dialog's Name field", async () => {
  const posts = stubServer(nameTaken);
  const user = userEvent.setup();
  renderWithProviders(
    <ProfileWorkspace profile={history()} actorId="actor" canPickAuthor />,
  );
  await user.click(addButton());
  // A blank name is refused on the field before anything is sent.
  await user.click(
    within(addDialog()).getByRole("button", { name: "Add author" }),
  );
  expect(
    within(addDialog()).getByText("Enter the author's name."),
  ).toBeTruthy();
  expect(posts).toHaveLength(0);
  await user.type(dialogName(), "Jane Doe");
  await user.keyboard("{Enter}");
  expect(
    await within(addDialog()).findByText(
      "Another author already uses this name.",
    ),
  ).toBeTruthy();
  expect(dialogName().value).toBe("Jane Doe");
  expect(dialogName().getAttribute("aria-invalid")).toBe("true");
  expect(push).not.toHaveBeenCalled();
  // Editing the name clears its error.
  await user.type(dialogName(), " Smith");
  expect(
    within(addDialog()).queryByText("Another author already uses this name."),
  ).toBeNull();
});
