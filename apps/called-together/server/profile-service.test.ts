import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { profileService } from "./profiles/service";
import type { ProfileRepository } from "./profiles/service";
import type { AdminSession } from "../domain/admin-auth";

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
  save: vi.fn(),
  read: vi.fn(),
  list: vi.fn(),
  submit: vi.fn(),
  reviewQueue: vi.fn(),
  readForReview: vi.fn(),
  review: vi.fn(),
  ...overrides,
});
it("saves public profile content using the authenticated session, ignoring supplied ownership", async () => {
  const save = vi.fn(async () => "revision");
  const repository = fake({ save });
  const form = new FormData();
  form.set("displayName", " Public pen name ");
  form.set("biography", "A writer.");
  form.set("actorId", "someone-else");
  expect(await profileService(repository).save(session, form)).toBe("revision");
  expect(save).toHaveBeenCalledWith("session", null, null, {
    displayName: "Public pen name",
    biography: "A writer.",
    photoUrl: "",
    photoAlt: "",
    affiliation: "",
  });
});

it.each(
  [[], ["Administrator"], ["Approver"], ["Administrator", "Approver"]].map(
    (roles) => ({ roles: roles as AdminSession["roles"] }),
  ),
)(
  "denies profile reads and direct saves without Writer: $roles",
  async ({ roles }) => {
    const repository = fake();
    const service = profileService(repository);
    expect(() => service.save({ ...session, roles }, new FormData())).toThrow(
      "Access required",
    );
    expect(() => service.read({ ...session, roles })).toThrow(
      "Access required",
    );
    expect(repository.save).not.toHaveBeenCalled();
    expect(repository.read).not.toHaveBeenCalled();
  },
);
it("rejects anonymous operations and invalid profile content before persistence", () => {
  const repository = fake();
  const service = profileService(repository);
  expect(() => service.save(null, new FormData())).toThrow(
    "Authentication required",
  );
  const form = new FormData();
  expect(() => service.save(session, form)).toThrow("Invalid displayName");
  form.set("displayName", "Name");
  form.set("photoUrl", "javascript:alert(1)");
  expect(() => service.save(session, form)).toThrow("HTTPS");
  form.set("photoUrl", "https://example.invalid/photo.jpg");
  expect(() => service.save(session, form)).toThrow("describe");
  form.set("photoAlt", "Portrait");
  form.set("biography", "x".repeat(4001));
  expect(() => service.save(session, form)).toThrow("Invalid biography");
  expect(repository.save).not.toHaveBeenCalled();
});
it.each(
  [
    ["Writer"],
    ["Writer", "Approver"],
    ["Administrator", "Writer"],
    ["Administrator", "Writer", "Approver"],
  ].map((roles) => ({ roles: roles as AdminSession["roles"] })),
)(
  "passes exact profile and concurrency references to live authorization: $roles",
  async ({ roles }) => {
    const id = "11111111-1111-4111-8111-111111111111";
    const save = vi.fn(async () => {
      throw new Error("Profile changed");
    });
    const repository = fake({ save });
    const form = new FormData();
    form.set("displayName", "Name");
    form.set("profileId", id);
    form.set("expectedRevisionId", id);
    await expect(
      profileService(repository).save({ ...session, roles }, form),
    ).rejects.toThrow("Profile changed");
    expect(save.mock.calls[0]?.slice(0, 3)).toEqual(["session", id, id]);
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
const history = (owner: string, creator: string | null) => ({
  id: ids.profile,
  latestRevisionId: ids.revision,
  approvedRevisionId: null,
  openSubmissionId: ids.submission.toUpperCase(),
  ownerActorId: owner,
  revisions: [
    {
      id: ids.revision.toUpperCase(),
      number: 1,
      displayName: "Name",
      biography: "",
      photoUrl: "",
      photoAlt: "",
      affiliation: "",
      savedBy: "Writer",
      savedAt: "2026-12-01T10:00:00.000Z",
      actorId: creator,
    },
  ],
  submissions: [],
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

it("submits the exact profile and revision for the authenticated writer", async () => {
  const submit = vi.fn(async () => "submission");
  const form = new FormData();
  form.set("profileId", ids.profile);
  form.set("expectedRevisionId", ids.revision);
  expect(await profileService(fake({ submit })).submit(session, form)).toBe(
    "submission",
  );
  expect(submit).toHaveBeenCalledWith("session", ids.profile, ids.revision);
  form.delete("expectedRevisionId");
  expect(() => profileService(fake({ submit })).submit(session, form)).toThrow(
    "Invalid profile or revision reference",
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

it("records an independent approval for the exact submitted revision", async () => {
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
  ["created the revision", history("writer", "reviewer")],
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
