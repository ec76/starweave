import "server-only";
import sql from "mssql";
import { database } from "../database";
import {
  ProfileError,
  type PendingProfile,
  type ProfileReviewQueue,
  reviewedPageSize,
  type ProfileContent,
  type ProfileHistory,
  type ProfileRevision,
  type ProfileReviewOutcome,
} from "../../domain/profiles";
import type { ProfileRepository } from "./service";

interface OperationInput {
  id?: string | null;
  expected?: string | null;
  content?: ProfileContent;
  submissionId?: string;
  feedback?: string | null;
  page?: number;
}
async function operation(
  sessionId: string,
  action: string,
  input: OperationInput = {},
) {
  try {
    const request = (await database.getPool())
      .request()
      .input("SessionId", sql.NVarChar(36), sessionId)
      .input("Action", sql.VarChar(20), action)
      .input("ProfileId", sql.UniqueIdentifier, input.id ?? null)
      .input("ExpectedRevisionId", sql.UniqueIdentifier, input.expected ?? null)
      .input("SubmissionId", sql.UniqueIdentifier, input.submissionId ?? null)
      .input("Feedback", sql.NVarChar(sql.MAX), input.feedback || null)
      .input("Page", sql.Int, input.page ?? null);
    const content = input.content;
    if (content)
      request
        .input("DisplayName", sql.NVarChar(200), content.displayName)
        .input("Biography", sql.NVarChar(sql.MAX), content.biography || null)
        .input("PhotoUrl", sql.NVarChar(2048), content.photoUrl || null)
        .input("PhotoAlt", sql.NVarChar(500), content.photoAlt || null)
        .input("Affiliation", sql.NVarChar(300), content.affiliation || null);
    return await request.execute("dbo.AuthorProfileOperation");
  } catch (error) {
    if (error instanceof sql.RequestError) {
      if (error.number === 53303)
        throw new ProfileError("Profile access denied.", 403);
      if (error.number === 53309)
        throw new ProfileError(
          // The procedure's own messages name the conflict without private data.
          error.message || "Profile changed or is busy. Reload and try again.",
          409,
        );
      if (error.number === 53300)
        throw new ProfileError("Check the profile fields.", 400);
    }
    throw error;
  }
}
const text = (value: unknown) => (value == null ? null : String(value));
const iso = (value: Date) => value.toISOString();

async function readHistory(
  sessionId: string,
  action: "read" | "review_read",
  id: string | null,
): Promise<ProfileHistory | null> {
  const result = await operation(sessionId, action, { id });
  const sets = result.recordsets as sql.IRecordSet<Record<string, unknown>>[];
  const header = result.recordset[0];
  if (!header?.id) return null;
  return {
    id: String(header.id),
    latestRevisionId: text(header.latestRevisionId),
    approvedRevisionId: text(header.approvedRevisionId),
    openSubmissionId: text(header.openSubmissionId),
    ownerActorId: text(header.ownerActorId),
    revisions: (sets[1] ?? []).map((value) => {
      const row = value as unknown as Omit<ProfileRevision, "savedAt"> & {
        savedAt: Date;
      };
      return { ...row, savedAt: iso(row.savedAt) };
    }),
    submissions: (sets[2] ?? []).map((row) => ({
      id: String(row.id),
      revisionId: String(row.revisionId),
      submittedBy: String(row.submittedBy),
      submittedAt: iso(row.submittedAt as Date),
      decision: row.decision
        ? {
            outcome: row.decision as ProfileReviewOutcome,
            feedback: text(row.feedback) ?? "",
            reviewedBy: String(row.reviewedBy),
            decidedAt: iso(row.decidedAt as Date),
            selfReview: Boolean(row.selfReview),
          }
        : null,
    })),
  };
}
export const profiles: ProfileRepository = {
  async save(sessionId, id, expected, content) {
    return String(
      (await operation(sessionId, "save", { id, expected, content }))
        .recordset[0].id,
    );
  },
  async list(sessionId) {
    return (await operation(sessionId, "list")).recordset;
  },
  read: (sessionId, id) => readHistory(sessionId, "read", id),
  async submit(sessionId, id, expected) {
    return String(
      (await operation(sessionId, "submit", { id, expected })).recordset[0].id,
    );
  },
  async reviewQueue(sessionId, page): Promise<ProfileReviewQueue> {
    const result = await operation(sessionId, "review_list", { page });
    const sets = result.recordsets as sql.IRecordSet<Record<string, unknown>>[];
    return {
      pending: (sets[0] ?? []).map((row): PendingProfile => ({
        id: String(row.id),
        displayName: String(row.displayName),
        submissionId: String(row.submissionId),
        revisionId: String(row.revisionId),
        revisionNumber: Number(row.revisionNumber),
        submittedBy: String(row.submittedBy),
        submittedAt: iso(row.submittedAt as Date),
        hasApprovedRevision: Boolean(row.hasApprovedRevision),
      })),
      reviewed: (sets[1] ?? []).slice(0, reviewedPageSize).map((row) => ({
        decisionId: String(row.decisionId),
        id: String(row.id),
        displayName: String(row.displayName),
        revisionNumber: Number(row.revisionNumber),
        outcome: row.decision as ProfileReviewOutcome,
        reviewedBy: String(row.reviewedBy),
        decidedAt: iso(row.decidedAt as Date),
        selfReview: Boolean(row.selfReview),
      })),
      page,
      hasMore: page < 10000 && (sets[1]?.length ?? 0) > reviewedPageSize,
    };
  },
  readForReview: (sessionId, id) => readHistory(sessionId, "review_read", id),
  async review(sessionId, decision) {
    return String(
      (
        await operation(
          sessionId,
          decision.outcome === "approved" ? "approve" : "request_changes",
          {
            id: decision.profileId,
            expected: decision.revisionId,
            submissionId: decision.submissionId,
            feedback: decision.feedback,
          },
        )
      ).recordset[0].id,
    );
  },
};
