import "server-only";
import sql from "mssql";
import { database } from "../database";
import {
  authorNameTaken,
  emptyProfileContent,
  ProfileError,
  type ApprovedVersion,
  type AuthorSearchPage,
  type DraftStatus,
  type PendingProfile,
  type ProfileReviewQueue,
  reviewedPageSize,
  type ProfileContent,
  type ProfileHistory,
  type ProfileRevision,
  type ProfileReviewOutcome,
} from "../../domain/profiles";
import type { RowVersion } from "../../domain/editorial";
import type { DraftSave, DraftSubmit, ProfileRepository } from "./service";

interface OperationInput {
  id?: string | null;
  expected?: string | null;
  rowVersion?: RowVersion | null;
  revisionId?: string | null;
  content?: ProfileContent;
  submissionId?: string;
  feedback?: string | null;
  page?: number;
  query?: string;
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
      .input("Page", sql.Int, input.page ?? null)
      .input(
        "ExpectedRowVersion",
        sql.VarBinary(8),
        input.rowVersion ? Buffer.from(input.rowVersion.slice(2), "hex") : null,
      )
      .input("RevisionId", sql.UniqueIdentifier, input.revisionId ?? null);
    // Only search sends @Query, so other operations keep working on a
    // database migrated before 0015 while the app and migration roll out.
    if (input.query !== undefined)
      request.input("Query", sql.NVarChar(200), input.query);
    const content = input.content;
    if (content)
      request
        .input("DisplayName", sql.NVarChar(200), content.displayName || null)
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
      // A taken name (migration 0016) belongs on the Name field.
      if (error.number === 53310)
        throw new ProfileError(authorNameTaken, 400, "displayName");
      if (error.number === 53300)
        throw new ProfileError(
          error.message || "Check the profile fields.",
          400,
        );
      // Lock contention is temporary: the writer can retry the same edit.
      if (error.number === 53503)
        throw new ProfileError("Profiles are busy. Try again.", 503);
    }
    throw error;
  }
}
const text = (value: unknown) => (value == null ? null : String(value));
const iso = (value: Date) => value.toISOString();
const hex = (value: unknown): RowVersion =>
  `0x${Buffer.from(value as Uint8Array).toString("hex")}`;
const revision = (row: Record<string, unknown>): ProfileRevision => ({
  id: String(row.id),
  number: Number(row.number),
  displayName: String(row.displayName),
  biography: String(row.biography),
  photoUrl: String(row.photoUrl),
  photoAlt: String(row.photoAlt),
  affiliation: String(row.affiliation),
  savedBy: String(row.savedBy),
  savedAt: iso(row.savedAt as Date),
  actorId: text(row.actorId),
});
const draftSave = (row: Record<string, unknown>): DraftSave => ({
  profileId: String(row.id),
  rowVersion: hex(row.rowVersion),
});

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
    approvedRevisionId: text(header.approvedRevisionId),
    openSubmissionId: text(header.openSubmissionId),
    ownerActorId: text(header.ownerActorId),
    draft: header.status
      ? {
          status: header.status as DraftStatus,
          rowVersion: hex(header.rowVersion),
          updatedAt: iso(header.updatedAt as Date),
          displayName: String(header.displayName),
          biography: String(header.biography),
          photoUrl: String(header.photoUrl),
          photoAlt: String(header.photoAlt),
          affiliation: String(header.affiliation),
        }
      : null,
    approvedVersions: (sets[1] ?? []).map((row): ApprovedVersion => ({
      ...revision(row),
      approvedBy: String(row.approvedBy),
      approvedAt: iso(row.approvedAt as Date),
    })),
    submissions: (sets[2] ?? []).map((row) => ({
      id: String(row.id),
      revisionId: String(row.revisionId),
      submittedByActorId: String(row.submittedByActorId),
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
      withdrawnAt: row.withdrawnAt ? iso(row.withdrawnAt as Date) : null,
    })),
    contributorActorIds: (sets[3] ?? []).map((row) => String(row.actorId)),
    submittedRevisions: (sets[4] ?? []).map(revision),
  };
}
export const profiles: ProfileRepository = {
  async addAuthor(sessionId, displayName) {
    const content = { ...emptyProfileContent, displayName };
    const row = (await operation(sessionId, "add_author", { content }))
      .recordset[0];
    return String(row.id).toLowerCase();
  },
  async autosave(sessionId, id, rowVersion, content) {
    return draftSave(
      (await operation(sessionId, "autosave", { id, rowVersion, content }))
        .recordset[0],
    );
  },
  async copyToDraft(sessionId, id, revisionId, rowVersion) {
    return draftSave(
      (
        await operation(sessionId, "copy_to_draft", {
          id,
          revisionId,
          rowVersion,
        })
      ).recordset[0],
    );
  },
  async search(sessionId, query, page): Promise<AuthorSearchPage> {
    const rows = (await operation(sessionId, "search", { query, page }))
      .recordset as Record<string, unknown>[];
    return {
      authors: rows.map((row) => ({
        id: String(row.id),
        displayName: String(row.displayName),
        guest: Boolean(row.guest),
        own: Boolean(row.own),
        affiliation: text(row.affiliation) ?? "",
      })),
      // The procedure flags every row alike; an empty page has no more.
      hasMore: Boolean(rows[0]?.hasMore),
    };
  },
  read: (sessionId, id) => readHistory(sessionId, "read", id),
  async submit(sessionId, id, rowVersion): Promise<DraftSubmit> {
    const row = (await operation(sessionId, "submit", { id, rowVersion }))
      .recordset[0];
    return { submissionId: String(row.id), rowVersion: hex(row.rowVersion) };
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
