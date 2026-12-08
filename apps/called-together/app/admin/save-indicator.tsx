"use client";
import { Alert, Button, Typography } from "@mui/material";
import type { DraftStatus } from "../../domain/profiles";
import { ActivityTime } from "./activity-time";
import type { AutosaveState } from "./use-autosave";

/** Draft Status names and chip colours, shared by the draft editors. */
export const statusLabel: Record<DraftStatus, string> = {
  editing: "Editing",
  submitted: "Submitted for review",
  changes_requested: "Changes requested",
};
// Read by screen readers only; the chip shows the same status visually.
export const visuallyHiddenSx = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;
export const statusColor = {
  editing: "default",
  submitted: "info",
  changes_requested: "warning",
} as const;

/** Autosave progress for a draft editor, inside its polite status region. */
export function SaveIndicator({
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
