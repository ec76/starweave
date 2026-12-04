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
import type { ProfileContent, ProfileHistory } from "../../../domain/profiles";
import { useCsrf } from "../auth-controls";
import {
  latestDecision,
  panelSx,
  postProfileAction,
  RevisionCard,
  submissionFor,
  touchLinkSx,
} from "./profile-revision";

/** What the writer can do next with their latest saved revision. */
function ReviewStatus({
  profile,
  dirty,
  csrfToken,
  csrfReady,
}: {
  profile: ProfileHistory | null;
  dirty: boolean;
  csrfToken: string;
  csrfReady: boolean;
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
  if (profile.openSubmissionId && !submitted)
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
        {submitted
          ? `Revision ${latest.number} submitted for review.`
          : dirty
            ? "Save your edits before submitting."
            : `Revision ${latest.number} is saved and ready for review.`}
      </Typography>
      <Button
        variant="outlined"
        disabled={busy || submitted || dirty || !csrfReady}
        sx={{ minHeight: 44, alignSelf: "flex-start" }}
        onClick={async () => {
          setBusy(true);
          setError("");
          const failure = await postProfileAction(
            {
              action: "submit",
              csrfToken,
              profileId: profile.id,
              expectedRevisionId: latest.id,
            },
            "Profile could not be submitted. Try again.",
          );
          setBusy(false);
          if (failure) setError(failure);
          else setSubmitted(true);
        }}
      >
        Submit revision {latest.number} for review
      </Button>
    </Stack>
  );
}

export function ProfileEditor({ profile }: { profile: ProfileHistory | null }) {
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
      {error && <Alert severity="error">{error}</Alert>}
      {csrf.error && (
        <Alert severity="error">
          Save is unavailable. Reload to try again.
        </Alert>
      )}
      <ReviewStatus
        profile={profile}
        dirty={dirty || saved}
        csrfToken={csrf.csrfToken}
        csrfReady={!csrf.pending && !csrf.error}
      />
      <Paper variant="outlined" sx={panelSx}>
        <Stack
          component="form"
          spacing={2}
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || saved) return;
            setBusy(true);
            setError("");
            const values: Record<string, string> = {
              ...content,
              action: "save",
              csrfToken: csrf.csrfToken,
            };
            if (profile) values.profileId = profile.id;
            if (profile?.latestRevisionId)
              values.expectedRevisionId = profile.latestRevisionId;
            const failure = await postProfileAction(
              values,
              "Profile could not be saved. Keep your edits and try again.",
            );
            setBusy(false);
            if (failure) setError(failure);
            else setSaved(true);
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
              disabled={busy || saved}
              slotProps={{ htmlInput: { maxLength } }}
              onChange={(event) =>
                setContent({ ...content, [key]: event.target.value })
              }
            />
          ))}
          <Typography role="status">
            {saved
              ? "Profile saved. Revision retained."
              : busy
                ? "Saving…"
                : dirty
                  ? "Unsaved changes"
                  : "No unsaved changes"}
          </Typography>
          <Button
            type="submit"
            variant="contained"
            disabled={busy || saved || csrf.pending || csrf.error || !dirty}
            sx={{ minHeight: 44 }}
          >
            Save profile
          </Button>
          {saved && (
            <Link
              sx={touchLinkSx}
              href={
                profile
                  ? `/admin/profiles?profile=${profile.id}`
                  : "/admin/profiles"
              }
            >
              Continue editing and view saved history
            </Link>
          )}
          <Link
            sx={touchLinkSx}
            href={
              profile
                ? `/admin/profiles?profile=${profile.id}`
                : "/admin/profiles"
            }
          >
            Reload saved profile (discards unsaved edits)
          </Link>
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
