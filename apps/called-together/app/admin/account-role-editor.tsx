"use client";

import { useId, useState, type FormEvent } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { accountRoles, type AccountSummary } from "../../domain/accounts";
import type { AccountRole } from "../../domain/admin-auth";

export function AccountRoleEditor({
  account,
  csrfToken,
  ownAccount,
}: {
  account: AccountSummary;
  csrfToken: string;
  ownAccount: boolean;
}) {
  const titleId = useId();
  const noteId = useId();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<readonly AccountRole[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const changed = accountRoles.some(
    (role) => selected.includes(role) !== account.roles.includes(role),
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!csrfToken || saving || !changed) return;
    setSaving(true);
    setError(undefined);
    const fields = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/admin/accounts", {
        method: "POST",
        body: fields,
      });
      const result = await response.json();
      if (!response.ok || result.updated !== true) {
        setError(result.error ?? "Roles could not be saved. Try again.");
        return;
      }
      const next = new URL(window.location.href);
      next.searchParams.set("updated", "1");
      window.location.assign(next);
    } catch {
      setError(
        "The save could not be confirmed. Refresh the page before trying again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "flex-start", sm: "center" } }}
      >
        <TextField
          label="Assigned roles"
          value={account.roles.join(", ") || "No roles"}
          slotProps={{ input: { readOnly: true } }}
          fullWidth
          multiline
        />
        <Button
          variant="outlined"
          sx={{ flexShrink: 0 }}
          onClick={() => {
            setSelected(account.roles);
            setError(undefined);
            setOpen(true);
          }}
        >
          Edit roles
        </Button>
      </Stack>
      <Dialog
        open={open}
        onClose={() => {
          if (!saving) setOpen(false);
        }}
        aria-labelledby={titleId}
        aria-describedby={noteId}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle id={titleId}>Edit roles for {account.name}</DialogTitle>
        <Box
          component="form"
          onSubmit={save}
          sx={{ display: "flex", flexDirection: "column", minHeight: 0 }}
        >
          <DialogContent dividers>
            <input type="hidden" name="csrfToken" value={csrfToken} />
            <input type="hidden" name="action" value="set_roles" />
            <input type="hidden" name="targetId" value={account.id} />
            {account.roles.map((role) => (
              <input
                key={role}
                type="hidden"
                name="expectedRoles"
                value={role}
              />
            ))}
            <Stack spacing={2}>
              <FormGroup>
                {accountRoles.map((role) => (
                  <FormControlLabel
                    key={role}
                    label={role}
                    sx={{ minHeight: "2.75rem" }}
                    control={
                      <Checkbox
                        name="roles"
                        value={role}
                        checked={selected.includes(role)}
                        disabled={saving}
                        onChange={(_, checked) =>
                          setSelected((current) =>
                            checked
                              ? [...current, role]
                              : current.filter((value) => value !== role),
                          )
                        }
                      />
                    }
                  />
                ))}
              </FormGroup>
              <Typography id={noteId} variant="body2" color="text.secondary">
                {ownAccount
                  ? "Saving changes will sign you out on every device. You can sign in again right away."
                  : "Saving changes will sign this person out on every device. If their account is active, they can sign in again right away."}
              </Typography>
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button disabled={saving} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={!csrfToken || !changed || saving}
            >
              {saving ? "Saving roles..." : "Save roles"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </>
  );
}
