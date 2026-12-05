"use client";
import { useState, type ReactNode } from "react";
import {
  Alert,
  Button,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import type { ProfileContent, ProfileHistory } from "../../../domain/profiles";
import { useCsrf } from "../auth-controls";
import { sendProfileAction } from "./profile-actions";
import {
  latestDecision,
  panelSx,
  RevisionCard,
  submissionFor,
} from "./profile-revision";

/** The submission just recorded, and the revision it covers. */
export type SubmittedRevision = {
  submissionId: string;
  revisionNumber: number;
};

/** What the writer can do next with their latest saved revision. */
function ReviewStatus({
  profile,
  dirty,
  csrfReady,
  locked,
  onSubmitted,
}: {
  profile: ProfileHistory | null;
  dirty: boolean;
  csrfReady: boolean;
  locked: boolean;
  onSubmitted: (submission: SubmittedRevision) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const latest = profile?.revisions[0];
  if (!profile || !latest) return null;
  const decision = latestDecision(profile);
  const feedback = decision?.outcome === "changes_requested" && (
    <Alert severity="warning">
      Changes requested by {decision.reviewedBy}:{" "}
      <Typography component="span" sx={{ whiteSpace: "pre-wrap" }}>
        {decision.feedback}
      </Typography>
    </Alert>
  );
  if (profile.openSubmissionId)
    return (
      <Alert severity="info">
        A revision is awaiting review. You can keep saving; submit again after
        an Approver decides.
      </Alert>
    );
  if (latest.id === profile.approvedRevisionId)
    return (
      <Alert severity="success">
        Revision {latest.number} is public. Save changes to start a new
        revision.
      </Alert>
    );
  if (submissionFor(profile, latest.id))
    return (
      <Stack spacing={2}>
        {feedback}
        <Typography>Save a new revision to resubmit.</Typography>
      </Stack>
    );
  return (
    <Stack spacing={2}>
      {feedback}
      {error && <Alert severity="error">{error}</Alert>}
      <Typography role="status">
        {dirty
          ? "Save your edits before submitting."
          : `Revision ${latest.number} is saved and ready for review.`}
      </Typography>
      <Button
        variant="outlined"
        disabled={busy || submitted || locked || dirty || !csrfReady}
        sx={{ alignSelf: "flex-start" }}
        onClick={async () => {
          setBusy(true);
          setError("");
          const result = await sendProfileAction(
            {
              action: "submit",
              profileId: profile.id,
              expectedRevisionId: latest.id,
            },
            "Profile could not be submitted. Try again.",
          );
          setBusy(false);
          if ("error" in result) setError(result.error);
          else {
            // Stays disabled until the refreshed profile shows the submission.
            setSubmitted(true);
            onSubmitted({
              submissionId: String(result.body.submissionId),
              revisionNumber: latest.number,
            });
          }
        }}
      >
        Submit revision {latest.number} for review
      </Button>
    </Stack>
  );
}

/**
 * Edits the latest revision. The parent keys it by revision and refreshes
 * server data after `onSaved` or `onSubmitted`; `notice` is the parent's
 * confirmation, so it survives the remount.
 */
export function ProfileEditor({
  profile,
  notice,
  onSaved,
  onSubmitted,
  onEdit,
  locked = false,
}: {
  profile: ProfileHistory | null;
  notice?: ReactNode;
  /** Receives the new revision's id. */
  onSaved: (revisionId: string) => void;
  onSubmitted: (submission: SubmittedRevision) => void;
  onEdit: () => void;
  /**
   * True while a save or submission awaits its refreshed data. Writes are
   * serialized so each gets its confirmation, and nothing typed can be lost
   * when the refreshed revision remounts the editor.
   */
  locked?: boolean;
}) {
  const latest = profile?.revisions[0];
  const initial: ProfileContent = {
    displayName: latest?.displayName ?? "",
    biography: latest?.biography ?? "",
    photoUrl: latest?.photoUrl ?? "",
    photoAlt: latest?.photoAlt ?? "",
    affiliation: latest?.affiliation ?? "",
  };
  const [content, setContent] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const csrf = useCsrf();
  const dirty = JSON.stringify(content) !== JSON.stringify(initial);
  const fields = [
    ["displayName", "Public display name", 200],
    ["biography", "Biography", 4000],
    ["affiliation", "Affiliation", 300],
    ["photoUrl", "Photo URL (HTTPS)", 2048],
    ["photoAlt", "Photo description", 500],
  ] as const;
  return (
    <Stack spacing={3}>
      <Typography component="h1" variant="h1">
        Author profile
      </Typography>
      <Typography>
        Save deliberately to retain a private revision. Public attribution
        changes only after approval.
      </Typography>
      {notice}
      {error && <Alert severity="error">{error}</Alert>}
      {csrf.error && (
        <Alert severity="error">
          Save is unavailable. Reload to try again.
        </Alert>
      )}
      <ReviewStatus
        profile={profile}
        dirty={dirty || saved}
        csrfReady={!csrf.pending && !csrf.error}
        locked={locked}
        onSubmitted={onSubmitted}
      />
      <Paper variant="outlined" sx={panelSx}>
        <Stack
          component="form"
          spacing={2}
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || saved || locked) return;
            setBusy(true);
            setError("");
            const values: Record<string, string> = {
              ...content,
              action: "save",
            };
            if (profile) values.profileId = profile.id;
            if (profile?.latestRevisionId)
              values.expectedRevisionId = profile.latestRevisionId;
            const result = await sendProfileAction(
              values,
              "Profile could not be saved. Keep your edits and try again.",
            );
            setBusy(false);
            if ("error" in result) setError(result.error);
            else {
              // Stays locked until the refreshed profile remounts the editor.
              setSaved(true);
              onSaved(String(result.body.revisionId));
            }
          }}
        >
          {fields.map(([key, label, maxLength]) => (
            <TextField
              key={key}
              label={label}
              value={content[key]}
              required={key === "displayName"}
              multiline={key === "biography"}
              minRows={key === "biography" ? 4 : undefined}
              disabled={busy || saved || locked}
              slotProps={{ htmlInput: { maxLength } }}
              onChange={(event) => {
                setContent({ ...content, [key]: event.target.value });
                onEdit();
              }}
            />
          ))}
          <Typography role="status">
            {saved
              ? "Saved"
              : busy
                ? "Saving…"
                : dirty
                  ? "Unsaved changes"
                  : "No unsaved changes"}
          </Typography>
          <Button
            type="submit"
            variant="contained"
            disabled={
              busy || saved || locked || csrf.pending || csrf.error || !dirty
            }
          >
            Save profile
          </Button>
          {dirty && !busy && !saved && !locked && (
            <Button
              variant="text"
              sx={{ alignSelf: "flex-start" }}
              onClick={() => setContent(initial)}
            >
              Discard unsaved edits
            </Button>
          )}
        </Stack>
      </Paper>
      <Typography component="h2" variant="h2">
        Revision history
      </Typography>
      {!profile?.revisions.length && (
        <Typography>No saved revisions.</Typography>
      )}
      {profile?.revisions.map((revision) => (
        <RevisionCard key={revision.id} profile={profile} revision={revision} />
      ))}
    </Stack>
  );
}
