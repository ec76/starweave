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
  PendingProfile,
  ProfileHistory,
  ProfileReviewOutcome,
} from "../../../domain/profiles";
import { useCsrf } from "../auth-controls";
import { ActivityTime } from "../activity-time";
import {
  postProfileAction,
  ProfileContentView,
  RevisionCard,
} from "../profiles/profile-revision";

export function PendingProfiles({
  pending,
}: {
  pending: readonly PendingProfile[];
}) {
  return (
    <Stack spacing={3}>
      <Typography component="h1" variant="h3">
        Profile reviews
      </Typography>
      {pending.length === 0 && (
        <Typography>No author profiles are awaiting review.</Typography>
      )}
      {pending.map((profile) => (
        <Paper
          key={profile.submissionId}
          variant="outlined"
          sx={{ p: { xs: 2, sm: 3 } }}
        >
          <Stack spacing={1}>
            <Link
              href={`/admin/reviews?profile=${profile.id}`}
              variant="h5"
              component="a"
            >
              {profile.displayName}
            </Link>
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
    </Stack>
  );
}

/**
 * The submitted snapshot beside what visitors see now, with the decision form.
 * `selfReview` and `canDecide` mirror the server rule so the form can explain it;
 * the database enforces it again when the decision is recorded.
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
  if (!submission || !submitted)
    return (
      <Stack spacing={2}>
        <Alert severity="info">
          This profile has no submission awaiting review.
        </Alert>
        <Link href="/admin/reviews">Back to profile reviews</Link>
      </Stack>
    );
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
        csrfToken: csrf.csrfToken,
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
      <Typography component="h1" variant="h3">
        Review {submitted.displayName}
      </Typography>
      <Typography>
        Revision {submitted.number} submitted by {submission.submittedBy} ·{" "}
        <ActivityTime instant={submission.submittedAt} />. Approval publishes it
        immediately.
      </Typography>
      <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
        <Paper
          variant="outlined"
          sx={{ p: { xs: 2, sm: 3 }, flex: 1, overflowWrap: "anywhere" }}
        >
          <Stack spacing={2}>
            <Typography component="h2" variant="h5">
              Submitted revision {submitted.number}
            </Typography>
            <ProfileContentView revision={submitted} />
          </Stack>
        </Paper>
        <Paper
          variant="outlined"
          sx={{ p: { xs: 2, sm: 3 }, flex: 1, overflowWrap: "anywhere" }}
        >
          <Stack spacing={2}>
            <Typography component="h2" variant="h5">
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
          <Link href="/admin/reviews">Back to profile reviews</Link>
        </Stack>
      ) : (
        canDecide && (
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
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
      <Typography component="h2" variant="h4">
        Revision history
      </Typography>
      {profile.revisions.map((revision) => (
        <RevisionCard key={revision.id} profile={profile} revision={revision} />
      ))}
    </Stack>
  );
}
