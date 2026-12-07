/**
 * What the admin navigation flags for the signed-in account (#70), read on
 * the server per request and passed to the client shell. No polling.
 */
export interface AdminAttention {
  /** The Writer's own draft has Changes requested. */
  changesRequested: boolean;
  /** Profiles with a submission awaiting review, for Approvers. */
  awaitingReview: number;
}
export const noAttention: AdminAttention = {
  changesRequested: false,
  awaitingReview: 0,
};
