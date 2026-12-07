import type { RowVersion } from "./editorial";

export interface ProfileContent {
  displayName: string;
  biography: string;
  photoUrl: string;
  photoAlt: string;
  affiliation: string;
}
export interface ProfileRevision extends ProfileContent {
  id: string;
  number: number;
  savedAt: string;
  savedBy: string;
  actorId: string | null;
}
export type ProfileReviewOutcome = "approved" | "changes_requested";
/** Where the draft stands (app ADR 0002). */
export type DraftStatus = "editing" | "submitted" | "changes_requested";
/** The one editable working copy of a profile; autosave keeps it current. */
export interface ProfileDraft extends ProfileContent {
  status: DraftStatus;
  /** Concurrency token: autosave and submit send the one they last saw. */
  rowVersion: RowVersion;
  updatedAt: string;
}
/** An unchangeable copy of the draft that an Approver approved. */
export interface ApprovedVersion extends ProfileRevision {
  approvedBy: string;
  approvedAt: string;
}
/** A request for review of the draft as submitted, with its outcome once known. */
export interface ProfileSubmission {
  id: string;
  /** The immutable snapshot of the draft taken at submit. */
  revisionId: string;
  submittedByActorId: string;
  submittedBy: string;
  submittedAt: string;
  decision: {
    outcome: ProfileReviewOutcome;
    feedback: string;
    reviewedBy: string;
    decidedAt: string;
    selfReview: boolean;
  } | null;
  /** Set when an edit (or Copy into draft) withdrew it before a decision. */
  withdrawnAt: string | null;
}
export interface ProfileHistory {
  id: string;
  /** The published version visitors see; null until the first approval. */
  approvedRevisionId: string | null;
  /** The submission awaiting review, if any. */
  openSubmissionId: string | null;
  ownerActorId: string | null;
  draft: ProfileDraft | null;
  /** Approved versions only, newest first. */
  approvedVersions: ApprovedVersion[];
  /** Every submission, newest first. */
  submissions: ProfileSubmission[];
  /** Who shaped the open submission's draft (self-approval rule). */
  contributorActorIds: string[];
  /** Review pages only: the submitted snapshots, newest first. */
  submittedRevisions: ProfileRevision[];
}
const contentKeys = [
  "displayName",
  "biography",
  "photoUrl",
  "photoAlt",
  "affiliation",
] as const satisfies readonly (keyof ProfileContent)[];
export const emptyProfileContent: ProfileContent = {
  displayName: "",
  biography: "",
  photoUrl: "",
  photoAlt: "",
  affiliation: "",
};
/** Just the content fields, for comparing and sending. */
export function profileContent(value: ProfileContent): ProfileContent {
  return Object.fromEntries(
    contentKeys.map((key) => [key, value[key]]),
  ) as unknown as ProfileContent;
}
export function sameProfileContent(a: ProfileContent, b: ProfileContent) {
  return contentKeys.every((key) => a[key].trim() === b[key].trim());
}
/**
 * Why the draft cannot be submitted yet, or null when it can. The database
 * repeats these rules at submit; autosave accepts incomplete drafts.
 */
export function profileSubmitProblem(content: ProfileContent): string | null {
  if (!content.displayName.trim()) return "Add a public display name.";
  const url = content.photoUrl.trim();
  if (!url)
    return content.photoAlt.trim()
      ? "Add a photo URL or remove its description."
      : null;
  try {
    const parsed = new URL(url);
    // The literal prefix matches the database rule (`LIKE 'https://%'`); the
    // URL parser alone would also accept forms such as "https:example.org".
    if (
      !/^https:\/\//i.test(url) ||
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password
    )
      throw new Error();
  } catch {
    return "Use an HTTPS photo URL.";
  }
  return content.photoAlt.trim() ? null : "Describe the photo.";
}
/** The most recent submission, which carries any changes-requested feedback. */
export function latestSubmission(history: ProfileHistory | null) {
  return history?.submissions[0] ?? null;
}
/** The version visitors currently see, if any. */
export function publicVersion(history: ProfileHistory | null) {
  return (
    history?.approvedVersions.find(
      (version) => version.id === history.approvedRevisionId,
    ) ?? null
  );
}
/** An Author as the picker shows it (#84). */
export interface AuthorOption {
  id: string;
  displayName: string;
  /** An Author with no owning Account (app ADR 0003). */
  guest: boolean;
  /** The caller's own profile. */
  own: boolean;
  affiliation: string;
}
export interface AuthorSearchPage {
  authors: AuthorOption[];
  hasMore: boolean;
}
/**
 * An Author's name as search finds it: the Draft name, or the Published name
 * when the Draft name is blank.
 */
export function authorName(history: ProfileHistory) {
  return (
    history.draft?.displayName || publicVersion(history)?.displayName || ""
  );
}
/** The picker's option for an open profile, from its history. */
export function authorOption(
  history: ProfileHistory,
  actorId: string,
): AuthorOption {
  return {
    id: history.id,
    displayName: authorName(history),
    guest: history.ownerActorId === null,
    own: history.ownerActorId?.toLowerCase() === actorId.toLowerCase(),
    affiliation: history.draft?.affiliation ?? "",
  };
}
export interface PendingProfile {
  id: string;
  displayName: string;
  submissionId: string;
  revisionId: string;
  revisionNumber: number;
  submittedBy: string;
  submittedAt: string;
  hasApprovedRevision: boolean;
}
/** A reviewed profile with its latest decision, listed so Approvers can reopen its history. */
export interface ReviewedProfile {
  decisionId: string;
  id: string;
  displayName: string;
  revisionNumber: number;
  outcome: ProfileReviewOutcome;
  reviewedBy: string;
  decidedAt: string;
  selfReview: boolean;
}
export const reviewedPageSize = 25;
export interface ProfileReviewQueue {
  pending: PendingProfile[];
  /** Every reviewed profile, newest decision first, one page at a time. */
  reviewed: ReviewedProfile[];
  page: number;
  hasMore: boolean;
}
/**
 * ADR 0003: no two Authors share a name. The same words for every role, so
 * the refusal reveals nothing else about the other Author.
 */
export const authorNameTaken = "Another author already uses this name.";
export class ProfileError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 | 503,
    /** The form field the error belongs to, rather than the whole action. */
    readonly field?: "displayName",
  ) {
    super(message);
  }
}
