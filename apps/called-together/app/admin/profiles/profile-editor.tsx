"use client";
import { useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import type { RowVersion } from "../../../domain/editorial";
import {
  authorName,
  emptyProfileContent,
  latestSubmission,
  profileContent,
  profileSubmitProblem,
  publicVersion,
  sameProfileContent,
  type ApprovedVersion,
  type DraftStatus,
  type ProfileContent,
  type ProfileHistory,
} from "../../../domain/profiles";
import { useCsrf } from "../auth-controls";
import { ActivityTime } from "../activity-time";
import { sendProfileAction } from "./profile-actions";
import { ProfileHistoryDialog } from "./profile-history-dialog";
import { panelSx } from "./profile-revision";
import { useAutosave, type AutosaveState } from "./use-autosave";

const statusLabel: Record<DraftStatus, string> = {
  editing: "Editing",
  submitted: "Submitted for review",
  changes_requested: "Changes requested",
};
// Read by screen readers only; the chip shows the same status visually.
const visuallyHiddenSx = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;
const statusColor = {
  editing: "default",
  submitted: "info",
  changes_requested: "warning",
} as const;

function SaveIndicator({
  state,
  error,
  savedAt,
  onRetry,
}: {
  state: AutosaveState;
  error: string;
  savedAt: string | null;
  onRetry: () => void;
}) {
  if (state === "conflict")
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" onClick={() => window.location.reload()}>
            Reload
          </Button>
        }
      >
        {error} Copy any text you want to keep before reloading.
      </Alert>
    );
  if (state === "error")
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" onClick={onRetry}>
            Retry
          </Button>
        }
      >
        {error}
      </Alert>
    );
  return (
    <Typography variant="body2" color="text.secondary">
      {state === "saving" ? (
        "Saving…"
      ) : state === "invalid" ? (
        // The field shows why; the edits are kept and save once it changes.
        "Not saved"
      ) : state === "saved" && savedAt ? (
        <>
          Saved <ActivityTime instant={savedAt} />
        </>
      ) : (
        "Changes save automatically."
      )}
    </Typography>
  );
}

/**
 * The author profile's one draft (app ADR 0002). Edits save automatically; the
 * only button submits the draft for review. Content, Draft Status and the
 * concurrency token live here, so a refresh of the surrounding history after
 * a submit or copy never resets what the writer typed.
 */
export function ProfileEditor({
  profile,
  onRefresh,
  picker,
}: {
  profile: ProfileHistory | null;
  /** Reload server data (history, feedback) after a submit or copy. */
  onRefresh: () => void;
  /** The author picker, for an Administrator who is also a Writer. */
  picker?: ReactNode;
}) {
  const draft = profile?.draft ?? null;
  const [content, setContent] = useState<ProfileContent>(
    draft ? profileContent(draft) : emptyProfileContent,
  );
  const [status, setStatus] = useState<DraftStatus>(draft?.status ?? "editing");
  const [withdrawn, setWithdrawn] = useState(false);
  // An edit to a submitted draft withdraws it only once the save is confirmed.
  const [withdrawPending, setWithdrawPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // A submit refused for a taken name; autosave keeps its own field errors.
  const [submitNameError, setSubmitNameError] = useState("");
  const [notice, setNotice] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copyError, setCopyError] = useState("");
  const csrf = useCsrf();
  const autosave = useAutosave({
    profileId: profile?.id ?? null,
    rowVersion: draft?.rowVersion ?? null,
    // The server withdrew any open submission and reset feedback with this save.
    onSaved: () => {
      if (status === "submitted") setWithdrawn(true);
      setWithdrawPending(false);
      setStatus("editing");
    },
  });
  const conflict = autosave.state === "conflict";
  const ready = !csrf.pending && !csrf.error && !conflict;
  const published = publicVersion(profile);
  const latest = latestSubmission(profile);
  const feedback =
    status !== "submitted" && latest?.decision?.outcome === "changes_requested"
      ? latest.decision
      : null;
  const unchanged = published ? sameProfileContent(content, published) : false;
  const problem = profileSubmitProblem(content);
  const nameError = autosave.fieldErrors.displayName || submitNameError;

  const edit = (key: keyof ProfileContent, value: string) => {
    const next = { ...content, [key]: value };
    setContent(next);
    setNotice("");
    setError("");
    setSubmitNameError("");
    if (status === "submitted") setWithdrawPending(true);
    autosave.schedule(next);
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    // Submit exactly what was last saved: wait for any pending autosave.
    if (!(await autosave.flush())) {
      setBusy(false);
      setError(
        "Your latest edits are not saved yet, so nothing was submitted.",
      );
      return;
    }
    const { profileId, rowVersion } = autosave.current();
    if (!profileId || !rowVersion) {
      setBusy(false);
      return;
    }
    const result = await sendProfileAction(
      { action: "submit", profileId, expectedRowVersion: rowVersion },
      "Profile could not be submitted. Try again.",
    );
    setBusy(false);
    if ("error" in result) {
      // A stale draft is handled like a stale autosave: reload to continue.
      if (result.status === 409) autosave.stop(result.error);
      else if (result.field === "displayName") setSubmitNameError(result.error);
      else setError(result.error);
      return;
    }
    autosave.adopt({
      profileId,
      rowVersion: result.body.rowVersion as RowVersion,
    });
    setStatus("submitted");
    setWithdrawn(false);
    setNotice(
      "Submitted for review. Editing again will withdraw the submission.",
    );
    onRefresh();
  };

  const copy = async (version: ApprovedVersion) => {
    setBusy(true);
    setCopyError("");
    // Edits refused for a taken name may be replaced by the copy; any other
    // unsaved edits must save first.
    if (!(await autosave.flush()) && !autosave.refused()) {
      setBusy(false);
      setCopyError("Your latest edits are not saved yet. Try again.");
      return;
    }
    const { profileId, rowVersion } = autosave.current();
    if (!profileId || !rowVersion) {
      setBusy(false);
      return;
    }
    const result = await sendProfileAction(
      {
        action: "copy_to_draft",
        profileId,
        revisionId: version.id,
        expectedRowVersion: rowVersion,
      },
      "That version could not be copied. Try again.",
    );
    setBusy(false);
    if ("error" in result) {
      if (result.status === 409) {
        setHistoryOpen(false);
        autosave.stop(result.error);
      } else setCopyError(result.error);
      return;
    }
    autosave.discardRefused();
    setSubmitNameError("");
    autosave.adopt({
      profileId,
      rowVersion: result.body.rowVersion as RowVersion,
    });
    setContent(profileContent(version));
    if (status === "submitted") setWithdrawn(true);
    setStatus("editing");
    setHistoryOpen(false);
    setNotice("Approved version copied into your draft.");
    onRefresh();
  };

  const fields = [
    ["displayName", "Public display name", 200],
    ["biography", "Biography", 4000],
    ["affiliation", "Affiliation", 300],
    ["photoUrl", "Photo URL (HTTPS)", 2048],
    ["photoAlt", "Photo description", 500],
  ] as const;
  return (
    <Stack spacing={3}>
      {/* Names the open Author as loaded; a Guest Author has no Account. */}
      <Typography
        component="h1"
        variant="h1"
        sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}
      >
        {profile && authorName(profile)
          ? `Author profile: ${authorName(profile)}`
          : "Author profile"}
        {profile && profile.ownerActorId === null && <Chip label="Guest" />}
      </Typography>
      {picker}
      <Paper variant="outlined" sx={panelSx}>
        <Stack spacing={1.5}>
          <Stack
            direction="row"
            sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}
          >
            <Typography component="h2" variant="h3">
              Draft
            </Typography>
            <Chip color={statusColor[status]} label={statusLabel[status]} />
          </Stack>
          {/* Status changes and autosave progress are announced politely. */}
          <Stack role="status" spacing={1}>
            <Box component="span" sx={visuallyHiddenSx}>
              Draft status: {statusLabel[status]}
            </Box>
            {notice && <Typography>{notice}</Typography>}
            {withdrawPending && (
              <Typography>
                Your edit will withdraw the submission from review once it is
                saved.
              </Typography>
            )}
            {withdrawn && status === "editing" && (
              <Typography>
                Your edit withdrew the submission from review. Submit again when
                ready.
              </Typography>
            )}
            <SaveIndicator
              state={autosave.state}
              error={autosave.error}
              savedAt={autosave.savedAt}
              onRetry={() => void autosave.retry()}
            />
          </Stack>
          {status === "submitted" && !notice && !withdrawPending && (
            <Typography>
              An Approver will review it. Editing withdraws it from review.
            </Typography>
          )}
          {feedback && (
            <Alert severity="warning">
              Changes requested by {feedback.reviewedBy}:{" "}
              <Typography component="span" sx={{ whiteSpace: "pre-wrap" }}>
                {feedback.feedback}
              </Typography>
            </Alert>
          )}
          <Typography variant="body2">
            {published
              ? "Visitors see the approved version until a new one is approved."
              : "Visitors see nothing until a version is approved."}
          </Typography>
        </Stack>
      </Paper>
      {csrf.error && (
        <Alert severity="error">
          Saving is unavailable. Reload to try again.
        </Alert>
      )}
      <Paper variant="outlined" sx={panelSx}>
        <Stack
          component="form"
          spacing={2}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) void submit();
          }}
        >
          {fields.map(([key, label, maxLength]) => (
            <TextField
              key={key}
              label={label}
              value={content[key]}
              required={key === "displayName"}
              error={key === "displayName" && !!nameError}
              helperText={key === "displayName" ? nameError : undefined}
              multiline={key === "biography"}
              minRows={key === "biography" ? 4 : undefined}
              disabled={!ready || busy}
              slotProps={{ htmlInput: { maxLength } }}
              onChange={(event) => edit(key, event.target.value)}
              onBlur={() => void autosave.flush()}
            />
          ))}
          {error && <Alert severity="error">{error}</Alert>}
          {status !== "submitted" && (problem || unchanged) && (
            <Typography id="profile-submit-help" variant="body2">
              {problem ?? "This matches the public version: nothing to submit."}
            </Typography>
          )}
          <Button
            type="submit"
            variant="contained"
            sx={{ alignSelf: "flex-start", minHeight: 44 }}
            aria-describedby={
              status !== "submitted" && (problem || unchanged)
                ? "profile-submit-help"
                : undefined
            }
            disabled={
              !ready || busy || status === "submitted" || !!problem || unchanged
            }
          >
            Submit for review
          </Button>
        </Stack>
      </Paper>
      {profile && (
        <>
          <Button
            variant="outlined"
            sx={{ alignSelf: "flex-start", minHeight: 44 }}
            disabled={!ready}
            onClick={() => {
              setCopyError("");
              setHistoryOpen(true);
            }}
          >
            Approved versions ({profile.approvedVersions.length})
          </Button>
          <ProfileHistoryDialog
            open={historyOpen}
            versions={profile.approvedVersions}
            publicId={profile.approvedRevisionId}
            submitted={status === "submitted"}
            busy={busy}
            error={copyError}
            onCopy={(version) => void copy(version)}
            onClose={() => setHistoryOpen(false)}
          />
        </>
      )}
    </Stack>
  );
}
