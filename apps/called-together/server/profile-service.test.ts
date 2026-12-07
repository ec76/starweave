import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { profileService } from "./profiles/service";
import type { DraftSave, ProfileRepository } from "./profiles/service";
import type { AdminSession } from "../domain/admin-auth";
import type { ProfileHistory } from "../domain/profiles";

const session: AdminSession = {
  id: "session",
  userId: "user",
  actorId: "actor",
  email: "private@example.invalid",
  identity: { issuer: "fixture", subject: "user", displayName: "Account name" },
  roles: ["Writer"],
  expiresAt: Date.now() / 1000 + 1000,
};
const fake = (
  overrides: Partial<ProfileRepository> = {},
): ProfileRepository => ({
  addAuthor: vi.fn(),
  autosave: vi.fn(),
  copyToDraft: vi.fn(),
  read: vi.fn(),
  search: vi.fn(),
  submit: vi.fn(),
  reviewQueue: vi.fn(),
  readForReview: vi.fn(),
  review: vi.fn(),
  ...overrides,
});
const token = "0x00000000000007d1" as const;
const write: DraftSave = {
  profileId: "11111111-1111-4111-8111-111111111111",
  rowVersion: token,
};
it("autosaves draft content using the authenticated session, ignoring supplied ownership", async () => {
  const autosave = vi.fn(async () => write);
  const form = new FormData();
  form.set("displayName", " Public pen name ");
  form.set("biography", "A writer.");
  form.set("actorId", "someone-else");
  expect(await profileService(fake({ autosave })).autosave(session, form)).toBe(
    write,
  );
  expect(autosave).toHaveBeenCalledWith("session", null, null, {
    displayName: "Public pen name",
    biography: "A writer.",
    photoUrl: "",
    photoAlt: "",
    affiliation: "",
  });
});

it("keeps incomplete drafts but refuses oversized or control-character content", async () => {
  const autosave = vi.fn(async () => write);
  const service = profileService(fake({ autosave }));
  const form = new FormData();
  // Work in progress: no name yet, a half-typed photo URL without a description.
  form.set("photoUrl", "https://exa");
  await service.autosave(session, form);
  expect(autosave).toHaveBeenCalledOnce();
  form.set("biography", "x".repeat(4001));
  expect(() => service.autosave(session, form)).toThrow("Invalid biography");
  form.set("biography", "bell\u0007");
  expect(() => service.autosave(session, form)).toThrow("Invalid biography");
  expect(autosave).toHaveBeenCalledOnce();
});

it.each(
  [[], ["Administrator"], ["Approver"], ["Administrator", "Approver"]].map(
    (roles) => ({ roles: roles as AdminSession["roles"] }),
  ),
)(
  "denies profile reads and draft writes without Writer: $roles",
  async ({ roles }) => {
    const repository = fake();
    const service = profileService(repository);
    const current = { ...session, roles };
    for (const call of [
      () => service.autosave(current, new FormData()),
      () => service.submit(current, new FormData()),
      () => service.copyToDraft(current, new FormData()),
      () => service.read(current),
    ])
      // submit is async (it reads the draft first), so accept a rejection too.
      await expect(Promise.resolve().then<unknown>(call)).rejects.toThrow(
        "Access required",
      );
    expect(repository.autosave).not.toHaveBeenCalled();
    expect(repository.read).not.toHaveBeenCalled();
  },
);

it("rejects anonymous operations and malformed tokens before persistence", () => {
  const repository = fake();
  const service = profileService(repository);
  expect(() => service.autosave(null, new FormData())).toThrow(
    "Authentication required",
  );
  const form = new FormData();
  form.set("expectedRowVersion", "not-a-token");
  expect(() => service.autosave(session, form)).toThrow("Reload the page");
  expect(repository.autosave).not.toHaveBeenCalled();
});

it.each(
  [
    ["Writer"],
    ["Writer", "Approver"],
    ["Administrator", "Writer"],
    ["Administrator", "Writer", "Approver"],
  ].map((roles) => ({ roles: roles as AdminSession["roles"] })),
)(
  "passes the exact profile and draft token to live authorization: $roles",
  async ({ roles }) => {
    const id = "11111111-1111-4111-8111-111111111111";
    const autosave = vi.fn(async () => {
      throw new Error("Profile changed");
    });
    const form = new FormData();
    form.set("profileId", id);
    form.set("expectedRowVersion", token.toUpperCase().replace("0X", "0x"));
    await expect(
      profileService(fake({ autosave })).autosave({ ...session, roles }, form),
    ).rejects.toThrow("Profile changed");
    expect(autosave.mock.calls[0]?.slice(0, 3)).toEqual(["session", id, token]);
  },
);

const ids = {
  profile: "11111111-1111-4111-8111-111111111111",
  submission: "22222222-2222-4222-8222-222222222222",
  revision: "33333333-3333-4333-8333-333333333333",
};
const approver: AdminSession = {
  ...session,
  actorId: "reviewer",
  roles: ["Approver"],
};
const history = (
  owner: string,
  submitter: string,
  contributors: string[] = [],
): ProfileHistory => ({
  id: ids.profile,
  approvedRevisionId: null,
  openSubmissionId: ids.submission.toUpperCase(),
  ownerActorId: owner,
  draft: null,
  approvedVersions: [],
  submissions: [
    {
      id: ids.submission.toUpperCase(),
      revisionId: ids.revision.toUpperCase(),
      submittedByActorId: submitter,
      submittedBy: "Writer",
      submittedAt: "2026-12-01T10:00:00.000Z",
      decision: null,
      withdrawnAt: null,
    },
  ],
  contributorActorIds: contributors,
  submittedRevisions: [],
});
const reviewForm = (action: string, feedback = "") => {
  const form = new FormData();
  form.set("action", action);
  form.set("profileId", ids.profile);
  form.set("submissionId", ids.submission);
  form.set("expectedRevisionId", ids.revision);
  form.set("feedback", feedback);
  return form;
};

const withDraft = (photoUrl: string, rowVersion: string = token) => ({
  ...history("actor", "actor"),
  draft: {
    displayName: "Pen name",
    biography: "",
    affiliation: "",
    photoUrl,
    photoAlt: photoUrl ? "Portrait" : "",
    status: "editing" as const,
    rowVersion: rowVersion as typeof token,
    updatedAt: "2026-12-01T10:00:00.000Z",
  },
});
const submitForm = () => {
  const form = new FormData();
  form.set("profileId", ids.profile);
  form.set("expectedRowVersion", token);
  return form;
};

it("submits the draft the writer last saw, by its token", async () => {
  const result = { submissionId: ids.submission, rowVersion: token };
  const submit = vi.fn(async () => result);
  const read = vi.fn(async () => withDraft("https://example.org/me.jpg"));
  expect(
    await profileService(fake({ read, submit })).submit(session, submitForm()),
  ).toBe(result);
  expect(submit).toHaveBeenCalledWith("session", ids.profile, token);
  const form = submitForm();
  form.delete("expectedRowVersion");
  await expect(
    profileService(fake({ read, submit })).submit(session, form),
  ).rejects.toThrow("Reload the page");
});

it.each([
  ["https://user:secret@example.org/me.jpg", "Use an HTTPS photo URL."],
  ["https://exa mple.org/me.jpg", "Use an HTTPS photo URL."],
  // The URL parser resolves this to HTTPS, but SQL requires "https://".
  ["https:example.org/me.jpg", "Use an HTTPS photo URL."],
])(
  "applies the editor's submit rules to the stored draft (%s)",
  async (photoUrl, message) => {
    const submit = vi.fn();
    const read = vi.fn(async () => withDraft(photoUrl));
    await expect(
      profileService(fake({ read, submit })).submit(session, submitForm()),
    ).rejects.toMatchObject({ message, status: 400 });
    expect(submit).not.toHaveBeenCalled();
  },
);

it("refuses to submit when the draft changed since the writer saw it", async () => {
  const submit = vi.fn();
  const read = vi.fn(async () => withDraft("", "0x00000000000007d2"));
  await expect(
    profileService(fake({ read, submit })).submit(session, submitForm()),
  ).rejects.toMatchObject({ status: 409 });
  expect(submit).not.toHaveBeenCalled();
});

it("copies an approved version into the draft by reference and token", async () => {
  const copyToDraft = vi.fn(async () => write);
  const form = new FormData();
  form.set("profileId", ids.profile);
  form.set("revisionId", ids.revision);
  form.set("expectedRowVersion", token);
  await profileService(fake({ copyToDraft })).copyToDraft(session, form);
  expect(copyToDraft).toHaveBeenCalledWith(
    "session",
    ids.profile,
    ids.revision,
    token,
  );
});

it.each(
  (
    [[], ["Writer"], ["Administrator"], ["Administrator", "Writer"]] as const
  ).map((roles) => [roles] as const),
)("requires Approver for every review operation: %j", async (roles) => {
  const repository = fake();
  const service = profileService(repository);
  const current = { ...session, roles };
  expect(() => service.reviewQueue(current)).toThrow("Access required");
  expect(() => service.readForReview(current, ids.profile)).toThrow(
    "Access required",
  );
  await expect(service.review(current, reviewForm("approve"))).rejects.toThrow(
    "Access required",
  );
  expect(repository.readForReview).not.toHaveBeenCalled();
  expect(repository.review).not.toHaveBeenCalled();
});

it("records an independent approval for the exact submitted snapshot", async () => {
  const review = vi.fn(async () => "decision");
  const repository = fake({
    review,
    readForReview: vi.fn(async () => history("writer", "writer")),
  });
  await profileService(repository).review(
    approver,
    reviewForm("approve", "  "),
  );
  expect(review).toHaveBeenCalledWith("session", {
    profileId: ids.profile,
    submissionId: ids.submission,
    revisionId: ids.revision,
    outcome: "approved",
    feedback: null,
  });
});

it("requires feedback when requesting changes", async () => {
  const repository = fake({
    readForReview: vi.fn(async () => history("writer", "writer")),
  });
  const service = profileService(repository);
  await expect(
    service.review(approver, reviewForm("request_changes", " ")),
  ).rejects.toThrow("Describe the changes");
  await expect(
    service.review(approver, reviewForm("request_changes", "x".repeat(4001))),
  ).rejects.toThrow("Describe the changes");
  await expect(service.review(approver, reviewForm("publish"))).rejects.toThrow(
    "Invalid review decision",
  );
  expect(repository.review).not.toHaveBeenCalled();
});

it.each([
  ["owns the profile", history("reviewer", "writer")],
  ["submitted the draft", history("writer", "reviewer")],
  ["contributed to the draft", history("writer", "writer", ["reviewer"])],
])(
  "refuses a non-Administrator Approver who %s before recording a decision",
  async (_label, value) => {
    const repository = fake({ readForReview: vi.fn(async () => value) });
    for (const roles of [["Approver"], ["Writer", "Approver"]] as const)
      await expect(
        profileService(repository).review(
          { ...approver, roles },
          reviewForm("approve"),
        ),
      ).rejects.toThrow("Access required");
    expect(repository.review).not.toHaveBeenCalled();
    await profileService(repository).review(
      { ...approver, roles: ["Administrator", "Writer", "Approver"] },
      reviewForm("approve"),
    );
    expect(repository.review).toHaveBeenCalledOnce();
  },
);

it("refuses a decision on a submission that is no longer open", async () => {
  const repository = fake({
    readForReview: vi.fn(async () => ({
      ...history("writer", "writer"),
      openSubmissionId: null,
    })),
  });
  await expect(
    profileService(repository).review(approver, reviewForm("approve")),
  ).rejects.toThrow("no longer awaiting review");
  expect(repository.review).not.toHaveBeenCalled();
});

it("validates the reviewed-profile page before querying", async () => {
  const reviewQueue = vi.fn(async () => ({
    pending: [],
    reviewed: [],
    page: 2,
    hasMore: false,
  }));
  const service = profileService(fake({ reviewQueue }));
  await service.reviewQueue(approver, "2");
  expect(reviewQueue).toHaveBeenCalledWith("session", 2);
  for (const page of ["0", "01", "1.5", "-1", "10001", "", "x", ["1"]])
    expect(() => service.reviewQueue(approver, page)).toThrow(
      "Invalid review page",
    );
  expect(reviewQueue).toHaveBeenCalledOnce();
});

it.each(
  [[], ["Writer"], ["Administrator"], ["Writer", "Approver"]].map((roles) => ({
    roles: roles as AdminSession["roles"],
  })),
)(
  "refuses author search without both Administrator and Writer: $roles",
  ({ roles }) => {
    const repository = fake();
    expect(() =>
      profileService(repository).search({ ...session, roles }, "", "1"),
    ).toThrow("Access required");
    expect(repository.search).not.toHaveBeenCalled();
  },
);

it("searches authors for an Administrator+Writer with trimmed text and a validated page", async () => {
  const page = { authors: [], hasMore: false };
  const search = vi.fn(async () => page);
  const service = profileService(fake({ search }));
  const admin = { ...session, roles: ["Administrator", "Writer"] } as const;
  expect(
    await service.search({ ...admin, roles: [...admin.roles] }, "  doe ", "2"),
  ).toBe(page);
  expect(search).toHaveBeenCalledWith("session", "doe", 2);
  for (const [q, p] of [
    ["x".repeat(201), "1"],
    ["bell\u0007", "1"],
    [["a", "b"], "1"],
    ["", "0"],
    ["", "10001"],
    ["", "1.5"],
    ["", ["1"]],
  ] as const)
    expect(() =>
      service.search({ ...admin, roles: [...admin.roles] }, q, p),
    ).toThrow("Invalid author search");
  expect(search).toHaveBeenCalledOnce();
});

// #86 Add author: a Guest Author, for an Administrator who is also a Writer.
const addForm = (fields: Record<string, string>) => {
  const form = new FormData();
  form.set("action", "add_author");
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
};
const admin = (): AdminSession => ({
  ...session,
  roles: ["Administrator", "Writer"],
});

it.each(
  [[], ["Writer"], ["Administrator"], ["Writer", "Approver"]].map((roles) => ({
    roles: roles as AdminSession["roles"],
  })),
)(
  "refuses Add author without both Administrator and Writer: $roles",
  async ({ roles }) => {
    const repository = fake();
    await expect(
      Promise.resolve().then(() =>
        profileService(repository).addAuthor(
          { ...session, roles },
          addForm({ displayName: "Guest name" }),
        ),
      ),
    ).rejects.toThrow("Access required");
    expect(repository.addAuthor).not.toHaveBeenCalled();
  },
);

it("adds a Guest Author with the trimmed name, using the session and ignoring supplied ownership", async () => {
  const addAuthor = vi.fn(async () => write.profileId);
  const form = addForm({ displayName: "  Grace Okafor ", actorId: "someone" });
  expect(
    await profileService(fake({ addAuthor })).addAuthor(admin(), form),
  ).toBe(write.profileId);
  expect(addAuthor).toHaveBeenCalledWith("session", "Grace Okafor");
});

it("refuses blank and malformed Add author names on the Name field", async () => {
  const addAuthor = vi.fn(async () => write.profileId);
  const service = profileService(fake({ addAuthor }));
  for (const displayName of ["", "  \t "]) {
    const refusal = await Promise.resolve()
      .then(() => service.addAuthor(admin(), addForm({ displayName })))
      .catch((error: unknown) => error);
    expect(refusal).toMatchObject({
      message: "Enter the author's name.",
      status: 400,
      field: "displayName",
    });
  }
  for (const displayName of [
    "x".repeat(201),
    "bell\u0007",
    "two\nlines",
    // Other line breaks and C1 controls (NEL) are not one line either.
    "Grace\u2028Okafor",
    "Grace\u2029Okafor",
    "Grace\u0085Okafor",
  ])
    await expect(
      Promise.resolve().then(() =>
        service.addAuthor(admin(), addForm({ displayName })),
      ),
    ).rejects.toMatchObject({
      message: "Use one line of up to 200 characters.",
      field: "displayName",
    });
  await expect(
    Promise.resolve().then(() => service.addAuthor(admin(), new FormData())),
  ).rejects.toThrow("Enter the author's name.");
  expect(addAuthor).not.toHaveBeenCalled();
});
