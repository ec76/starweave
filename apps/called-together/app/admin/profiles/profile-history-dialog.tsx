"use client";
import { useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import type { ApprovedVersion } from "../../../domain/profiles";
import { ActivityTime } from "../activity-time";
import { ProfileContentView } from "./profile-revision";

/**
 * Approved versions only (app ADR 0002): pick one to read it, then optionally
 * copy it into the draft. The list scrolls, so a long history stays compact.
 */
export function ProfileHistoryDialog({
  open,
  versions,
  publicId,
  submitted,
  busy,
  error,
  onCopy,
  onClose,
}: {
  open: boolean;
  versions: ApprovedVersion[];
  publicId: string | null;
  /** Copying withdraws a submission that is awaiting review. */
  submitted: boolean;
  busy: boolean;
  error: string;
  onCopy: (version: ApprovedVersion) => void;
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = versions.find((version) => version.id === selectedId);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="md"
      aria-labelledby="profile-history-title"
    >
      <DialogTitle id="profile-history-title">Approved versions</DialogTitle>
      <DialogContent dividers>
        {versions.length === 0 ? (
          <Typography>No version has been approved yet.</Typography>
        ) : (
          <Stack direction={{ xs: "column", md: "row" }} spacing={3}>
            <List
              aria-label="Approved versions, newest first"
              sx={{
                maxHeight: { xs: 200, md: 360 },
                overflowY: "auto",
                minWidth: { md: 240 },
                flexShrink: 0,
              }}
            >
              {versions.map((version) => (
                <ListItemButton
                  key={version.id}
                  selected={version.id === selectedId}
                  aria-current={version.id === selectedId ? "true" : undefined}
                  onClick={() => setSelectedId(version.id)}
                  sx={{ minHeight: 44 }}
                >
                  <ListItemText
                    primary={<ActivityTime instant={version.approvedAt} />}
                    secondary={`${version.id === publicId ? "Public · " : ""}Approved by ${version.approvedBy}`}
                  />
                </ListItemButton>
              ))}
            </List>
            <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }}>
              {selected ? (
                <>
                  <ProfileContentView revision={selected} />
                  <Typography variant="body2" color="text.secondary">
                    Copying replaces your draft's content with this version
                    {submitted ? " and withdraws your submission" : ""}.
                  </Typography>
                </>
              ) : (
                <Typography>Select a version to read it.</Typography>
              )}
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button
          variant="contained"
          disabled={!selected || busy}
          onClick={() => selected && onCopy(selected)}
        >
          Copy into draft
        </Button>
      </DialogActions>
    </Dialog>
  );
}
