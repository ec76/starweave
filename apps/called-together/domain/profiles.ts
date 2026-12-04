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
/** A writer's request for review of one exact revision, with its decision once made. */
export interface ProfileSubmission {
  id: string;
  revisionId: string;
  submittedBy: string;
  submittedAt: string;
  decision: {
    outcome: ProfileReviewOutcome;
    feedback: string;
    reviewedBy: string;
    decidedAt: string;
    selfReview: boolean;
  } | null;
}
export interface ProfileHistory {
  id: string;
  latestRevisionId: string | null;
  /** The published revision visitors see; null until the first approval. */
  approvedRevisionId: string | null;
  /** The submission awaiting review, if any. */
  openSubmissionId: string | null;
  ownerActorId: string | null;
  revisions: ProfileRevision[];
  submissions: ProfileSubmission[];
}
export interface ProfileSummary {
  id: string;
  displayName: string;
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
export class ProfileError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409,
  ) {
    super(message);
  }
}
