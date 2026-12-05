"use client";
import { Alert, Chip, Paper, Stack, Typography } from "@mui/material";
import type {
  ProfileHistory,
  ProfileRevision,
  ProfileSubmission,
} from "../../../domain/profiles";
import { ActivityTime } from "../activity-time";
import { csrfToken } from "../csrf-token";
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

/**
 * Posts one profile action with a freshly issued CSRF token; resolves to an
 * error message, or null on success.
 */
export async function postProfileAction(
  fields: Record<string, string>,
  fallback: string,
): Promise<string | null> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  try {
    // A fresh token, so another form or tab cannot have replaced the cookie.
    form.set("csrfToken", await csrfToken({ fresh: true }));
    const response = await fetch("/api/admin/profiles", {
      method: "POST",
      body: form,
      credentials: "same-origin",
    });
    if (response.ok) return null;
    const result = await response.json().catch(() => ({}));
    return typeof result.error === "string" ? result.error : fallback;
  } catch {
    return fallback;
  }
}

export function submissionFor(
  profile: ProfileHistory,
  revisionId: string,
): ProfileSubmission | undefined {
  return profile.submissions.find((value) => value.revisionId === revisionId);
}

/** The most recent review decision, used to show a writer their feedback. */
export function latestDecision(profile: ProfileHistory | null) {
  return profile?.submissions.find((value) => value.decision)?.decision ?? null;
}

export function ProfileContentView({
  revision,
}: {
  revision: ProfileRevision;
}) {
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

/** One saved revision with who saved it and every review step it went through. */
export function RevisionCard({
  profile,
  revision,
}: {
  profile: ProfileHistory;
  revision: ProfileRevision;
}) {
  const submission = submissionFor(profile, revision.id);
  const decision = submission?.decision;
  const pending = submission && submission.id === profile.openSubmissionId;
  return (
    <Paper variant="outlined" sx={panelSx}>
      <Stack spacing={2}>
        <Stack
          direction="row"
          sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}
        >
          <Typography component="h3" variant="h3">
            Revision {revision.number}
          </Typography>
          {revision.id === profile.approvedRevisionId && (
            <Chip color="success" label="Public" />
          )}
          {pending && <Chip color="info" label="Awaiting review" />}
          {decision?.outcome === "changes_requested" && (
            <Chip color="warning" label="Changes requested" />
          )}
          {decision?.outcome === "approved" && <Chip label="Approved" />}
        </Stack>
        <Typography>
          Saved by {revision.savedBy} ·{" "}
          <ActivityTime instant={revision.savedAt} />
        </Typography>
        <Typography variant="body2">
          {revision.actorId
            ? `Actor: ${revision.actorId}`
            : "Retained legacy profile; original saver unknown"}
        </Typography>
        {submission && (
          <Typography>
            Submitted by {submission.submittedBy} ·{" "}
            <ActivityTime instant={submission.submittedAt} />
          </Typography>
        )}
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
        <ProfileContentView revision={revision} />
      </Stack>
    </Paper>
  );
}
