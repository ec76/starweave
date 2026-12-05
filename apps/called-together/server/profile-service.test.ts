import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { profileService } from "./profiles/service";
import type { DraftWrite, ProfileRepository } from "./profiles/service";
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
  autosave: vi.fn(),
  copyToDraft: vi.fn(),
  read: vi.fn(),
  list: vi.fn(),
  submit: vi.fn(),
  reviewQueue: vi.fn(),
  readForReview: vi.fn(),
  review: vi.fn(),
  ...overrides,
});
const token = "0x00000000000007d1" as const;
const write: DraftWrite = {
  id: "11111111-1111-4111-8111-111111111111",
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
      expect(call).toThrow("Access required");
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

it("submits the draft the writer last saw, by its token", async () => {
  const submit = vi.fn(async () => write);
  const form = new FormData();
  form.set("profileId", ids.profile);
  form.set("expectedRowVersion", token);
  expect(await profileService(fake({ submit })).submit(session, form)).toBe(
    write,
  );
  expect(submit).toHaveBeenCalledWith("session", ids.profile, token);
  form.delete("expectedRowVersion");
  expect(() => profileService(fake({ submit })).submit(session, form)).toThrow(
    "Reload the page",
  );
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
