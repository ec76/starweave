import "server-only";
import type { AdminSession } from "../../domain/admin-auth";
import {
  accountId,
  requireIndependentApprover,
  requireRoles,
} from "../../domain/accounts";
import {
  ProfileError,
  type ProfileContent,
  type ProfileHistory,
  type ProfileReviewQueue,
  type ProfileReviewOutcome,
  type ProfileSummary,
} from "../../domain/profiles";

export interface ProfileReviewDecision {
  profileId: string;
  submissionId: string;
  /** The exact submitted revision the Approver inspected. */
  revisionId: string;
  outcome: ProfileReviewOutcome;
  feedback: string | null;
}
// The repository rechecks live identity, roles, ownership and self-approval in the
// same transaction as the operation. Client fields never supply an actor, owner,
// or permission.
export interface ProfileRepository {
  save(
    sessionId: string,
    profileId: string | null,
    expectedRevisionId: string | null,
    content: ProfileContent,
  ): Promise<string>;
  read(
    sessionId: string,
    profileId: string | null,
  ): Promise<ProfileHistory | null>;
  list(sessionId: string): Promise<ProfileSummary[]>;
  submit(
    sessionId: string,
    profileId: string,
    expectedRevisionId: string,
  ): Promise<string>;
  reviewQueue(sessionId: string, page: number): Promise<ProfileReviewQueue>;
  readForReview(
    sessionId: string,
    profileId: string,
  ): Promise<ProfileHistory | null>;
  review(sessionId: string, decision: ProfileReviewDecision): Promise<string>;
}
const reference = (value: unknown) => {
  try {
    return accountId(value);
  } catch {
    throw new ProfileError("Invalid profile or revision reference.", 400);
  }
};
export function profileService(repository: ProfileRepository) {
  return {
    read(session: AdminSession | null, id: string | null = null) {
      const current = requireRoles(session, ["Writer"]);
      return repository.read(current.id, id === null ? null : reference(id));
    },
    list(session: AdminSession | null) {
      return repository.list(requireRoles(session, ["Writer"]).id);
    },
    save(session: AdminSession | null, form: FormData) {
      const current = requireRoles(session, ["Writer"]);
      const text = (key: string, max: number, required = false) => {
        const value = form.get(key) ?? "";
        if (
          typeof value !== "string" ||
          value.trim().length > max ||
          (required && !value.trim()) ||
          /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)
        )
          throw new ProfileError(`Invalid ${key}.`, 400);
        return value.trim();
      };
      const content: ProfileContent = {
        displayName: text("displayName", 200, true),
        biography: text("biography", 4000),
        photoUrl: text("photoUrl", 2048),
        photoAlt: text("photoAlt", 500),
        affiliation: text("affiliation", 300),
      };
      if (content.photoUrl) {
        try {
          const url = new URL(content.photoUrl);
          if (
            url.protocol !== "https:" ||
            url.username ||
            url.password ||
            !content.photoAlt
          )
            throw new Error();
        } catch {
          throw new ProfileError(
            "Use an HTTPS photo URL and describe the photo.",
            400,
          );
        }
      } else if (content.photoAlt)
        throw new ProfileError(
          "Add a photo URL or remove its description.",
          400,
        );
      const id = form.get("profileId"),
        expected = form.get("expectedRevisionId");
      return repository.save(
        current.id,
        id ? reference(id) : null,
        expected ? reference(expected) : null,
        content,
      );
    },
    /** Submits exactly the revision the writer last saw. */
    submit(session: AdminSession | null, form: FormData) {
      const current = requireRoles(session, ["Writer"]);
      return repository.submit(
        current.id,
        reference(form.get("profileId")),
        reference(form.get("expectedRevisionId")),
      );
    },
    /** Submissions awaiting review and one page of every reviewed profile. */
    reviewQueue(session: AdminSession | null, page: unknown = "1") {
      const current = requireRoles(session, ["Approver"]);
      const number = typeof page === "string" ? Number(page) : NaN;
      if (
        typeof page !== "string" ||
        !/^[1-9][0-9]{0,4}$/.test(page) ||
        number > 10000
      )
        throw new ProfileError("Invalid review page.", 400);
      return repository.reviewQueue(current.id, number);
    },
    readForReview(session: AdminSession | null, id: string) {
      const current = requireRoles(session, ["Approver"]);
      return repository.readForReview(current.id, reference(id));
    },
    async review(session: AdminSession | null, form: FormData) {
      const current = requireRoles(session, ["Approver"]);
      const action = form.get("action");
      if (action !== "approve" && action !== "request_changes")
        throw new ProfileError("Invalid review decision.", 400);
      const feedback = form.get("feedback") ?? "";
      if (
        typeof feedback !== "string" ||
        feedback.trim().length > 4000 ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(feedback) ||
        (action === "request_changes" && !feedback.trim())
      )
        throw new ProfileError(
          "Describe the changes needed (up to 4,000 characters).",
          400,
        );
      const decision: ProfileReviewDecision = {
        profileId: reference(form.get("profileId")),
        submissionId: reference(form.get("submissionId")),
        revisionId: reference(form.get("expectedRevisionId")),
        outcome: action === "approve" ? "approved" : "changes_requested",
        feedback: feedback.trim() || null,
      };
      // Refuse early with a clear message; the database repeats this check
      // atomically with the decision.
      const history = await repository.readForReview(
        current.id,
        decision.profileId,
      );
      const same = (a: string | null | undefined, b: string) =>
        a?.toLowerCase() === b.toLowerCase();
      const revision = history?.revisions.find((value) =>
        same(value.id, decision.revisionId),
      );
      if (
        !history ||
        !revision ||
        !same(history.openSubmissionId, decision.submissionId)
      )
        throw new ProfileError(
          "This submission is no longer awaiting review. Reload.",
          409,
        );
      requireIndependentApprover(current, {
        createdByActorId: revision.actorId,
        ownerActorId: history.ownerActorId,
      });
      return repository.review(current.id, decision);
    },
  };
}
