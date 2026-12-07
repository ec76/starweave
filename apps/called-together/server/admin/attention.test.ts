import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { adminAttention } from "./attention";
import type { ProfileRepository } from "../profiles/service";
import type { AccountRole, AdminSession } from "../../domain/admin-auth";
import type { DraftStatus, ProfileHistory } from "../../domain/profiles";

const session = (roles: AccountRole[]): AdminSession => ({
  id: "session",
  userId: "user",
  actorId: "actor",
  email: "private@example.invalid",
  identity: { issuer: "fixture", subject: "user", displayName: "Account name" },
  roles,
  expiresAt: Date.now() / 1000 + 1000,
});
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
const own = (status: DraftStatus) =>
  ({ draft: { status } }) as unknown as ProfileHistory;

it("flags a Writer whose own draft has Changes requested", async () => {
  const read = vi.fn(async () => own("changes_requested"));
  expect(await adminAttention(session(["Writer"]), fake({ read }))).toEqual({
    changesRequested: true,
    awaitingReview: 0,
  });
  expect(read).toHaveBeenCalledWith("session", null);
});

it("counts profiles awaiting review for an Approver, without reading a profile", async () => {
  const read = vi.fn();
  const reviewQueue = vi.fn(async () => ({
    pending: [{}, {}, {}],
    reviewed: [],
    page: 1,
    hasMore: false,
  })) as unknown as ProfileRepository["reviewQueue"];
  expect(
    await adminAttention(session(["Approver"]), fake({ read, reviewQueue })),
  ).toEqual({ changesRequested: false, awaitingReview: 3 });
  expect(reviewQueue).toHaveBeenCalledWith("session", 1);
  expect(read).not.toHaveBeenCalled();
});

it("asks nothing of profiles for an Administrator alone", async () => {
  const repository = fake();
  expect(await adminAttention(session(["Administrator"]), repository)).toEqual({
    changesRequested: false,
    awaitingReview: 0,
  });
  expect(repository.read).not.toHaveBeenCalled();
  expect(repository.reviewQueue).not.toHaveBeenCalled();
});

it("shows no marker, but still the other one, when a lookup fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const read = vi.fn(async () => {
    throw new Error("database paused");
  });
  const reviewQueue = vi.fn(async () => ({
    pending: [{}],
    reviewed: [],
    page: 1,
    hasMore: false,
  })) as unknown as ProfileRepository["reviewQueue"];
  expect(
    await adminAttention(
      session(["Writer", "Approver"]),
      fake({ read, reviewQueue }),
    ),
  ).toEqual({ changesRequested: false, awaitingReview: 1 });
  expect(console.error).toHaveBeenCalledWith(
    expect.stringContaining("Admin navigation attention failed"),
  );
});
