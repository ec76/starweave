import "server-only";
import type { AdminSession } from "../../domain/admin-auth";
import {
  accountId,
  requireIndependentApprover,
  requireRoles,
} from "../../domain/accounts";
import { isRowVersion, type RowVersion } from "../../domain/editorial";
import {
  profileSubmitProblem,
  ProfileError,
  type ProfileContent,
  type ProfileHistory,
  type ProfileReviewQueue,
  type ProfileReviewOutcome,
  type AuthorSearchPage,
} from "../../domain/profiles";

export interface ProfileReviewDecision {
  profileId: string;
  submissionId: string;
  /** The submitted snapshot the Approver inspected. */
  revisionId: string;
  outcome: ProfileReviewOutcome;
  feedback: string | null;
}
/** After autosave or Copy into draft: the profile and the draft's new token. */
export interface DraftSave {
  profileId: string;
  rowVersion: RowVersion;
}
/** After submit: the new submission and the draft's new token. */
export interface DraftSubmit {
  submissionId: string;
  rowVersion: RowVersion;
}
// The repository rechecks live identity, roles, ownership and self-approval in the
// same transaction as the operation. Client fields never supply an actor, owner,
// or permission.
export interface ProfileRepository {
  /** Creates a Guest Author whose Draft holds the name; resolves to its id. */
  addAuthor(sessionId: string, displayName: string): Promise<string>;
  autosave(
    sessionId: string,
    profileId: string | null,
    expectedRowVersion: RowVersion | null,
    content: ProfileContent,
  ): Promise<DraftSave>;
  copyToDraft(
    sessionId: string,
    profileId: string,
    revisionId: string,
    expectedRowVersion: RowVersion,
  ): Promise<DraftSave>;
  read(
    sessionId: string,
    profileId: string | null,
  ): Promise<ProfileHistory | null>;
  /** One page of Authors whose current name contains the text, in name order. */
  search(
    sessionId: string,
    query: string,
    page: number,
  ): Promise<AuthorSearchPage>;
  submit(
    sessionId: string,
    profileId: string,
    expectedRowVersion: RowVersion,
  ): Promise<DraftSubmit>;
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
const token = (value: unknown) => {
  if (typeof value === "string" && isRowVersion(value.toLowerCase()))
    return value.toLowerCase() as RowVersion;
  throw new ProfileError("Reload the page to keep editing.", 400);
};
/**
 * Draft fields as typed. Autosave keeps work in progress, so only lengths and
 * control characters are checked here; `profileSubmitProblem` decides whether
 * the draft is complete enough to submit.
 */
function draftContent(form: FormData): ProfileContent {
  const text = (key: string, max: number) => {
    const value = form.get(key) ?? "";
    if (
      typeof value !== "string" ||
      value.trim().length > max ||
      /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)
    )
      throw new ProfileError(`Invalid ${key}.`, 400);
    return value.trim();
  };
  return {
    displayName: text("displayName", 200),
    biography: text("biography", 4000),
    photoUrl: text("photoUrl", 2048),
    photoAlt: text("photoAlt", 500),
    affiliation: text("affiliation", 300),
  };
}
export function profileService(repository: ProfileRepository) {
  return {
    read(session: AdminSession | null, id: string | null = null) {
      const current = requireRoles(session, ["Writer"]);
      return repository.read(current.id, id === null ? null : reference(id));
    },
    /** The author picker: only an Administrator who is also a Writer may search. */
    search(session: AdminSession | null, query: unknown, page: unknown) {
      const current = requireRoles(requireRoles(session, ["Writer"]), [
        "Administrator",
      ]);
      if (
        typeof query !== "string" ||
        query.trim().length > 200 ||
        /[\x00-\x1f\x7f]/.test(query) ||
        typeof page !== "string" ||
        !/^[1-9][0-9]{0,4}$/.test(page) ||
        Number(page) > 10000
      )
        throw new ProfileError("Invalid author search.", 400);
      return repository.search(current.id, query.trim(), Number(page));
    },
    /**
     * Add author (#86): a Guest Author, with no owning Account, whose Draft
     * starts in Editing with the given name. Only an Administrator who is
     * also a Writer may add one; a taken name is a Name field error.
     */
    addAuthor(session: AdminSession | null, form: FormData) {
      const current = requireRoles(requireRoles(session, ["Writer"]), [
        "Administrator",
      ]);
      const value = form.get("displayName") ?? "";
      const name = typeof value === "string" ? value.trim() : "";
      if (!name)
        throw new ProfileError("Enter the author's name.", 400, "displayName");
      // One line: unlike draft fields, no tabs or line breaks either, including
      // C1 controls (NEL) and the Unicode line and paragraph separators.
      if (name.length > 200 || /[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(name))
        throw new ProfileError(
          "Use one line of up to 200 characters.",
          400,
          "displayName",
        );
      return repository.addAuthor(current.id, name);
    },
    /** Saves the draft as typed; any edit withdraws an open submission. */
    autosave(session: AdminSession | null, form: FormData) {
      const current = requireRoles(session, ["Writer"]);
      const id = form.get("profileId"),
        expected = form.get("expectedRowVersion");
      return repository.autosave(
        current.id,
        id ? reference(id) : null,
        expected ? token(expected) : null,
        draftContent(form),
      );
    },
    /** Replaces the draft's content with an approved version's content. */
    copyToDraft(session: AdminSession | null, form: FormData) {
      const current = requireRoles(session, ["Writer"]);
      return repository.copyToDraft(
        current.id,
        reference(form.get("profileId")),
        reference(form.get("revisionId")),
        token(form.get("expectedRowVersion")),
      );
    },
    /**
     * Submits exactly the draft the writer last saw (by its token). The stored
     * draft gets the editor's full rules here; SQL submits only if the token
     * still matches, so the validated content is the content snapshotted.
     */
    async submit(session: AdminSession | null, form: FormData) {
      const current = requireRoles(session, ["Writer"]);
      const id = reference(form.get("profileId")),
        expected = token(form.get("expectedRowVersion"));
      const draft = (await repository.read(current.id, id))?.draft;
      if (!draft || draft.rowVersion.toLowerCase() !== expected)
        throw new ProfileError(
          "Profile changed. Reload before submitting.",
          409,
        );
      const problem = profileSubmitProblem(draft);
      if (problem) throw new ProfileError(problem, 400);
      return repository.submit(current.id, id, expected);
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
      const submission = history?.submissions.find((value) =>
        same(value.id, decision.submissionId),
      );
      if (
        !history ||
        !submission ||
        !same(submission.revisionId, decision.revisionId) ||
        !same(history.openSubmissionId, decision.submissionId)
      )
        throw new ProfileError(
          "This submission is no longer awaiting review. Reload.",
          409,
        );
      requireIndependentApprover(current, {
        ownerActorId: history.ownerActorId,
        authorActorIds: [
          submission.submittedByActorId,
          ...history.contributorActorIds,
        ],
      });
      return repository.review(current.id, decision);
    },
  };
}
