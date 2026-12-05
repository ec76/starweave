"use client";
import { useState } from "react";
import {
  Alert,
  Button,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import type {
  ProfileHistory,
  ProfileReviewOutcome,
  ProfileReviewQueue,
} from "../../../domain/profiles";
import { useCsrf } from "../auth-controls";
import { postProfileAction } from "../profiles/profile-actions";
import { ActivityTime } from "../activity-time";
import { AdminPageHeader } from "../admin-shell";
import {
  panelSx,
  ProfileContentView,
  RevisionCard,
  touchLinkSx,
} from "../profiles/profile-revision";

const backLink = (
  <Link href="/admin/reviews" sx={touchLinkSx}>
    Back to profile reviews
  </Link>
);

/** A page-level state that still has one H1: restricted, unavailable or empty. */
export function ReviewNotice({
  title,
  severity,
  children,
  back = true,
}: {
  title: string;
  severity: "error" | "info";
  children: React.ReactNode;
  back?: boolean;
}) {
  return (
    <Stack spacing={2}>
      <AdminPageHeader title={title} />
      <Alert severity={severity}>{children}</Alert>
      {back && backLink}
    </Stack>
  );
}

export function PendingProfiles({ queue }: { queue: ProfileReviewQueue }) {
  return (
    <Stack spacing={3}>
      <AdminPageHeader
        title="Profile reviews"
        description="Approving a submitted revision publishes it immediately."
      />
      <Typography component="h2" variant="h2">
        Awaiting review
      </Typography>
      {queue.pending.length === 0 && (
        <Typography>No author profiles are awaiting review.</Typography>
      )}
      {queue.pending.map((profile) => (
        <Paper key={profile.submissionId} variant="outlined" sx={panelSx}>
          <Stack spacing={1}>
            <Typography component="h3" variant="h3">
              <Link
                href={`/admin/reviews?profile=${profile.id}`}
                sx={touchLinkSx}
              >
                {profile.displayName}
              </Link>
            </Typography>
            <Typography>
              Revision {profile.revisionNumber} · submitted by{" "}
              {profile.submittedBy} ·{" "}
              <ActivityTime instant={profile.submittedAt} />
            </Typography>
            <Typography variant="body2">
              {profile.hasApprovedRevision
                ? "Replaces the current public profile."
                : "First public profile."}
            </Typography>
          </Stack>
        </Paper>
      ))}
      <Typography component="h2" variant="h2">
        Reviewed profiles
      </Typography>
      <Typography color="text.secondary">
        Every reviewed profile with its latest decision, newest first. Open one
        to see all of its revisions, decisions and feedback.
      </Typography>
      {queue.reviewed.length === 0 && (
        <Typography>
          {queue.page === 1
            ? "No completed reviews yet."
            : "No reviewed profiles on this page."}
        </Typography>
      )}
      {queue.reviewed.map((review) => (
        <Paper key={review.decisionId} variant="outlined" sx={panelSx}>
          <Stack spacing={1}>
            <Typography component="h3" variant="h3">
              <Link
                href={`/admin/reviews?profile=${review.id}`}
                sx={touchLinkSx}
              >
                {review.displayName}
              </Link>
            </Typography>
            <Typography>
              Latest decision: revision {review.revisionNumber}{" "}
              {review.outcome === "approved" ? "approved" : "changes requested"}{" "}
              by {review.reviewedBy}
              {review.selfReview && review.outcome === "approved"
                ? " (self-approval)"
                : ""}{" "}
              · <ActivityTime instant={review.decidedAt} />
            </Typography>
          </Stack>
        </Paper>
      ))}
      {(queue.page > 1 || queue.hasMore) && (
        <Stack
          component="nav"
          aria-label="Reviewed profile pages"
          direction="row"
          sx={{ flexWrap: "wrap", gap: 2 }}
        >
          {queue.page > 1 && (
            <Link
              href={`/admin/reviews?page=${queue.page - 1}`}
              sx={touchLinkSx}
            >
              Newer reviews
            </Link>
          )}
          {queue.hasMore && (
            <Link
              href={`/admin/reviews?page=${queue.page + 1}`}
              sx={touchLinkSx}
            >
              Older reviews
            </Link>
          )}
        </Stack>
      )}
    </Stack>
  );
}

/**
 * The submitted snapshot beside what visitors see now, with the decision form.
 * Without an open submission it shows the profile's review history read-only.
 * `selfReview` and `canDecide` come from `reviewIndependence`, the same rule the
 * service and database enforce.
 */
export function ProfileReview({
  profile,
  selfReview,
  canDecide,
}: {
  profile: ProfileHistory;
  selfReview: boolean;
  canDecide: boolean;
}) {
  const submission = profile.submissions.find(
    (value) => value.id === profile.openSubmissionId,
  );
  const submitted = profile.revisions.find(
    (value) => value.id === submission?.revisionId,
  );
  const approved = profile.revisions.find(
    (value) => value.id === profile.approvedRevisionId,
  );
  const csrf = useCsrf();
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ProfileReviewOutcome | null>(null);
  const [error, setError] = useState("");
  const history = (
    <>
      <Typography component="h2" variant="h2">
        Revision history
      </Typography>
      {profile.revisions.map((revision) => (
        <RevisionCard key={revision.id} profile={profile} revision={revision} />
      ))}
    </>
  );
  if (!submission || !submitted) {
    const name = (approved ?? profile.revisions[0])?.displayName ?? "Profile";
    return (
      <Stack spacing={3}>
        <AdminPageHeader title={`Review history: ${name}`} />
        <Alert severity="info">
          No submission is awaiting review. Earlier revisions and decisions are
          listed below.
        </Alert>
        {backLink}
        {history}
      </Stack>
    );
  }
  const decide = async (outcome: ProfileReviewOutcome) => {
    if (outcome === "changes_requested" && !feedback.trim()) {
      setError("Describe the changes needed before requesting them.");
      return;
    }
    setBusy(true);
    setError("");
    const failure = await postProfileAction(
      {
        action: outcome === "approved" ? "approve" : "request_changes",
        profileId: profile.id,
        submissionId: submission.id,
        expectedRevisionId: submitted.id,
        feedback,
      },
      "Review could not be recorded. Try again.",
    );
    setBusy(false);
    if (failure) setError(failure);
    else setDone(outcome);
  };
  return (
    <Stack spacing={3}>
      <AdminPageHeader
        title={`Review ${submitted.displayName}`}
        description="Approval publishes the submitted revision immediately."
      />
      <Typography>
        Revision {submitted.number} submitted by {submission.submittedBy} ·{" "}
        <ActivityTime instant={submission.submittedAt} />
      </Typography>
      <Stack direction={{ xs: "column", md: "row" }} spacing={3}>
        <Paper variant="outlined" sx={{ ...panelSx, flex: 1, minWidth: 0 }}>
          <Stack spacing={2}>
            <Typography component="h2" variant="h3">
              Submitted revision {submitted.number}
            </Typography>
            <ProfileContentView revision={submitted} />
          </Stack>
        </Paper>
        <Paper variant="outlined" sx={{ ...panelSx, flex: 1, minWidth: 0 }}>
          <Stack spacing={2}>
            <Typography component="h2" variant="h3">
              {approved
                ? `Currently public: revision ${approved.number}`
                : "Currently public"}
            </Typography>
            {approved ? (
              <ProfileContentView revision={approved} />
            ) : (
              <Typography>No public profile yet.</Typography>
            )}
          </Stack>
        </Paper>
      </Stack>
      {selfReview && (
        <Alert severity={canDecide ? "warning" : "error"}>
          {canDecide
            ? "This is your own profile or your own revision. An approval will be recorded as self-approval."
            : "This is your own profile or your own revision. Another Approver must review it."}
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {done ? (
        <Stack spacing={2}>
          <Typography role="status">
            {done === "approved"
              ? `Revision ${submitted.number} approved and published.`
              : "Changes requested. The writer can now see your feedback."}
          </Typography>
          {backLink}
        </Stack>
      ) : (
        canDecide && (
          <Paper variant="outlined" sx={panelSx}>
            <Stack spacing={2}>
              <TextField
                label="Feedback for the writer"
                helperText="Required when requesting changes; optional when approving."
                value={feedback}
                multiline
                minRows={3}
                disabled={busy}
                slotProps={{ htmlInput: { maxLength: 4000 } }}
                onChange={(event) => setFeedback(event.target.value)}
              />
              <Stack direction="row" sx={{ flexWrap: "wrap", gap: 2 }}>
                <Button
                  variant="contained"
                  disabled={busy || csrf.pending || csrf.error}
                  sx={{ minHeight: 44 }}
                  onClick={() => decide("approved")}
                >
                  Approve and publish
                </Button>
                <Button
                  variant="outlined"
                  disabled={busy || csrf.pending || csrf.error}
                  sx={{ minHeight: 44 }}
                  onClick={() => decide("changes_requested")}
                >
                  Request changes
                </Button>
              </Stack>
            </Stack>
          </Paper>
        )
      )}
      {history}
    </Stack>
  );
}
