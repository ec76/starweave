"use client";
import { useState, type FormEvent } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  TextField,
} from "@mui/material";
import { sendProfileAction } from "./profile-actions";

export type AddAuthorResult =
  { profileId: string } | { error: string; field?: "displayName" };
export type AddAuthorRequest = (
  displayName: string,
) => Promise<AddAuthorResult>;

const fallback = "Author could not be added. Try again.";

/** Posts the admin profiles API's add_author action. */
export const postAddAuthor: AddAuthorRequest = async (displayName) => {
  const result = await sendProfileAction(
    { action: "add_author", displayName },
    fallback,
  );
  if ("error" in result) return { error: result.error, field: result.field };
  return typeof result.body.profileId === "string"
    ? { profileId: result.body.profileId }
    : { error: fallback };
};

/**
 * Add author (#86), beside the author picker: asks for a name, then creates a
 * Guest Author, an Author with no Account, and hands its id to `onAdded`. A
 * taken name stays in the field with the error under it, and the dialog stays
 * open.
 */
export function AddAuthor({
  onAdded,
  add = postAddAuthor,
}: {
  onAdded: (profileId: string) => void;
  add?: AddAuthorRequest;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setName("");
    setNameError("");
    setFormError("");
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setNameError("Enter the author's name.");
      return;
    }
    setBusy(true);
    setFormError("");
    // A request that throws still unlocks the dialog, with the general error.
    const result: AddAuthorResult = await add(name.trim()).catch(() => ({
      error: fallback,
    }));
    setBusy(false);
    if ("profileId" in result) {
      setOpen(false);
      setName("");
      onAdded(result.profileId);
    } else if (result.field === "displayName") setNameError(result.error);
    else setFormError(result.error);
  };

  return (
    <>
      <Button
        variant="outlined"
        onClick={() => setOpen(true)}
        sx={{ minHeight: 44, flexShrink: 0 }}
      >
        Add author
      </Button>
      <Dialog
        open={open}
        onClose={close}
        fullWidth
        maxWidth="sm"
        aria-labelledby="add-author-title"
      >
        {/* The form keeps the dialog's layout; its own check replaces the
            browser's, so a blank name gets the same error under the field. */}
        <Box
          component="form"
          noValidate
          onSubmit={submit}
          sx={{ display: "contents" }}
        >
          <DialogTitle id="add-author-title">Add author</DialogTitle>
          <DialogContent>
            <Stack spacing={2}>
              <DialogContentText>
                Adds a Guest Author: someone without an account, who never signs
                in or receives email. You fill in and submit their profile, and
                it is reviewed like any other.
              </DialogContentText>
              {formError && <Alert severity="error">{formError}</Alert>}
              <TextField
                label="Name"
                required
                autoFocus
                fullWidth
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setNameError("");
                }}
                error={Boolean(nameError)}
                helperText={nameError || "The public name for their profile."}
                disabled={busy}
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" loading={busy}>
              Add author
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </>
  );
}
