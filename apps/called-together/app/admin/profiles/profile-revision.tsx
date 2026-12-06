"use client";
import { Alert, Chip, Paper, Stack, Typography } from "@mui/material";
import type {
  ProfileContent,
  ProfileHistory,
  ProfileSubmission,
} from "../../../domain/profiles";
import { ActivityTime } from "../activity-time";
import { tokens } from "../../design-tokens";

/** Outlined admin panel surface: 12px corners and card padding (design standard). */
export const panelSx = {
  p: tokens.layout.card,
  borderRadius: tokens.radius.surface,
  overflowWrap: "anywhere",
} as const;
/** Standalone links keep a 44px touch target. */
export const touchLinkSx = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 44,
} as const;

export function ProfileContentView({ revision }: { revision: ProfileContent }) {
  return (
    <>
      <Typography>Public display name: {revision.displayName}</Typography>
      <Typography sx={{ whiteSpace: "pre-wrap" }}>
        Biography: {revision.biography || "—"}
      </Typography>
      <Typography>Affiliation: {revision.affiliation || "—"}</Typography>
      <Typography>Photo URL: {revision.photoUrl || "—"}</Typography>
      <Typography>Photo description: {revision.photoAlt || "—"}</Typography>
    </>
  );
}

/**
 * One submission for review: the snapshot as submitted, who submitted it, and
 * its outcome (decision, withdrawal by an edit, or still awaiting review).
 */
export function SubmissionCard({
  profile,
  submission,
}: {
  profile: ProfileHistory;
  submission: ProfileSubmission;
}) {
  const snapshot = profile.submittedRevisions.find(
    (value) => value.id === submission.revisionId,
  );
  const decision = submission.decision;
  return (
    <Paper variant="outlined" sx={panelSx}>
      <Stack spacing={2}>
        <Stack
          direction="row"
          sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}
        >
          <Typography component="h3" variant="h3">
            Submitted <ActivityTime instant={submission.submittedAt} />
          </Typography>
          {submission.revisionId === profile.approvedRevisionId && (
            <Chip color="success" label="Public" />
          )}
          {submission.id === profile.openSubmissionId && (
            <Chip color="info" label="Awaiting review" />
          )}
          {submission.withdrawnAt && <Chip label="Withdrawn by an edit" />}
          {decision?.outcome === "changes_requested" && (
            <Chip color="warning" label="Changes requested" />
          )}
          {decision?.outcome === "approved" && <Chip label="Approved" />}
        </Stack>
        <Typography>Submitted by {submission.submittedBy}</Typography>
        {decision && (
          <Alert
            severity={decision.outcome === "approved" ? "success" : "warning"}
          >
            {decision.outcome === "approved" ? "Approved" : "Changes requested"}{" "}
            by {decision.reviewedBy}
            {decision.selfReview
              ? decision.outcome === "approved"
                ? " (self-approval)"
                : " (own profile)"
              : ""}{" "}
            · <ActivityTime instant={decision.decidedAt} />
            {decision.feedback && (
              <Typography sx={{ whiteSpace: "pre-wrap", mt: 1 }}>
                {decision.feedback}
              </Typography>
            )}
          </Alert>
        )}
        {snapshot && <ProfileContentView revision={snapshot} />}
      </Stack>
    </Paper>
  );
}
